import crypto from 'node:crypto';
import type { MediaBucket, MediaMimeType } from '../domain/types.js';

export const MAX_MEDIA_SIZE_BYTES = 5 * 1024 * 1024; // 5 Mo strict (RM-06)

export interface StoredObject {
  bucket: MediaBucket;
  objectKey: string;
  contentType: MediaMimeType;
  data: Buffer;
}

export interface IMediaStorage {
  putObject(bucket: MediaBucket, objectKey: string, data: Buffer, contentType: MediaMimeType): Promise<void>;
  getObject(bucket: MediaBucket, objectKey: string): Promise<Buffer | null>;
  deleteObject(bucket: MediaBucket, objectKey: string): Promise<void>;
}

const MIME_EXTENSIONS: Record<MediaMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function extensionForMime(mimeType: MediaMimeType): string {
  return MIME_EXTENSIONS[mimeType];
}

export function isAllowedMimeForBucket(bucket: MediaBucket, mimeType: string): mimeType is MediaMimeType {
  if (mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/webp') {
    return true;
  }
  if (mimeType === 'application/pdf' && bucket === 'certificats') {
    return true;
  }
  return false;
}

/**
 * Vérification stricte des magic bytes réels du fichier (RM-06).
 * Rejette tout SVG/HTML/JS/ELF/EXE déguisé en image ou PDF.
 */
export function validateMagicBytes(buffer: Buffer, mimeType: MediaMimeType): boolean {
  if (buffer.length < 4) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

export interface ParsedMultipartResult {
  fields: Record<string, string>;
  file?: {
    fieldName: string;
    filename: string;
    contentType: string;
    content: Buffer;
  };
}

/**
 * Parser multipart/form-data minimaliste sans dépendance externe.
 */
export function parseMultipartFormData(
  contentTypeHeader: string,
  body: Buffer,
): ParsedMultipartResult | null {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentTypeHeader);
  if (!match) return null;
  const boundary = match[1] ?? match[2];
  if (!boundary) return null;

  const delimiter = Buffer.from(`--${boundary}`, 'utf8');
  const headerSep = Buffer.from('\r\n\r\n', 'utf8');
  const fields: Record<string, string> = {};
  let file: ParsedMultipartResult['file'] | undefined;

  let offset = body.indexOf(delimiter);
  while (offset !== -1) {
    offset += delimiter.length;
    if (body[offset] === 0x2d && body[offset + 1] === 0x2d) {
      // closing boundary "--"
      break;
    }
    if (body[offset] === 0x0d && body[offset + 1] === 0x0a) {
      offset += 2;
    }
    const nextDelimiter = body.indexOf(delimiter, offset);
    if (nextDelimiter === -1) break;

    let partEnd = nextDelimiter;
    if (body[partEnd - 2] === 0x0d && body[partEnd - 1] === 0x0a) {
      partEnd -= 2;
    }
    const part = body.subarray(offset, partEnd);
    const sepIdx = part.indexOf(headerSep);
    if (sepIdx !== -1) {
      const rawHeaders = part.subarray(0, sepIdx).toString('utf8');
      const content = part.subarray(sepIdx + headerSep.length);
      const dispMatch = /content-disposition:\s*form-data;\s*([^\r\n]+)/i.exec(rawHeaders);
      if (dispMatch) {
        const disp = dispMatch[1] ?? '';
        const nameMatch = /name="([^"]+)"/i.exec(disp);
        const filenameMatch = /filename="([^"]*)"/i.exec(disp);
        const partName = nameMatch?.[1] ?? '';
        if (filenameMatch) {
          const ctMatch = /content-type:\s*([^\r\n;]+)/i.exec(rawHeaders);
          file = {
            fieldName: partName,
            filename: filenameMatch[1] ?? '',
            contentType: (ctMatch?.[1] ?? 'application/octet-stream').trim().toLowerCase(),
            content: Buffer.from(content),
          };
        } else if (partName) {
          fields[partName] = content.toString('utf8').trim();
        }
      }
    }
    offset = nextDelimiter;
  }

  return { fields, file };
}

/**
 * Stockage objet mémoire pour les tests CI rapides (mode dual-mode).
 */
export class MemoryMediaStorage implements IMediaStorage {
  private readonly store = new Map<string, Buffer>();

  private key(bucket: MediaBucket, objectKey: string): string {
    return `${bucket}/${objectKey}`;
  }

  async putObject(
    bucket: MediaBucket,
    objectKey: string,
    data: Buffer,
    _contentType: MediaMimeType,
  ): Promise<void> {
    this.store.set(this.key(bucket, objectKey), Buffer.from(data));
  }

  async getObject(bucket: MediaBucket, objectKey: string): Promise<Buffer | null> {
    const found = this.store.get(this.key(bucket, objectKey));
    return found ? Buffer.from(found) : null;
  }

  async deleteObject(bucket: MediaBucket, objectKey: string): Promise<void> {
    this.store.delete(this.key(bucket, objectKey));
  }
}

export interface MinioConfig {
  endpoint: string;
  port: number;
  useSsl: boolean;
  accessKey: string;
  secretKey: string;
  region?: string;
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Client MinIO compatible S3 (AWS SigV4) sans dépendance externe.
 * Configuré exclusivement via process.env.MINIO_*.
 */
export class MinioMediaStorage implements IMediaStorage {
  private readonly baseUrl: string;
  private readonly hostHeader: string;
  private readonly region: string;
  private readonly accessKey: string;
  private readonly secretKey: string;

  constructor(config: MinioConfig) {
    const proto = config.useSsl ? 'https' : 'http';
    const defaultPort = config.useSsl ? 443 : 80;
    this.hostHeader =
      config.port === defaultPort ? config.endpoint : `${config.endpoint}:${config.port}`;
    this.baseUrl = `${proto}://${this.hostHeader}`;
    this.region = config.region ?? 'us-east-1';
    this.accessKey = config.accessKey;
    this.secretKey = config.secretKey;
  }

  private signHeaders(
    method: 'PUT' | 'GET' | 'DELETE',
    path: string,
    payload: Buffer,
    contentType?: string,
  ): Record<string, string> {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(payload);

    const headers: Record<string, string> = {
      host: this.hostHeader,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    if (contentType) {
      headers['content-type'] = contentType;
    }

    const sortedKeys = Object.keys(headers).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
    const signedHeaders = sortedKeys.join(';');
    const canonicalRequest = [method, path, '', canonicalHeaders, signedHeaders, payloadHash].join(
      '\n',
    );
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${this.secretKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign, 'utf8')
      .digest('hex');

    headers.authorization =
      `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return headers;
  }

  async putObject(
    bucket: MediaBucket,
    objectKey: string,
    data: Buffer,
    contentType: MediaMimeType,
  ): Promise<void> {
    const path = `/${bucket}/${objectKey}`;
    const headers = this.signHeaders('PUT', path, data, contentType);
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'PUT',
      headers,
      body: new Uint8Array(data),
    });
    if (!res.ok) {
      throw new Error(`MinIO PUT failed (${res.status}) for ${path}`);
    }
  }

  async getObject(bucket: MediaBucket, objectKey: string): Promise<Buffer | null> {
    const path = `/${bucket}/${objectKey}`;
    const headers = this.signHeaders('GET', path, Buffer.alloc(0));
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'GET',
      headers,
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`MinIO GET failed (${res.status}) for ${path}`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async deleteObject(bucket: MediaBucket, objectKey: string): Promise<void> {
    const path = `/${bucket}/${objectKey}`;
    const headers = this.signHeaders('DELETE', path, Buffer.alloc(0));
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`MinIO DELETE failed (${res.status}) for ${path}`);
    }
  }
}

export function createMediaStorageFromEnv(env: NodeJS.ProcessEnv = process.env): IMediaStorage {
  const endpoint = env.MINIO_ENDPOINT;
  const accessKey = env.MINIO_ACCESS_KEY;
  const secretKey = env.MINIO_SECRET_KEY;
  if (endpoint && accessKey && secretKey) {
    const port = Number(env.MINIO_PORT ?? '9000');
    const useSsl = env.MINIO_USE_SSL === 'true';
    return new MinioMediaStorage({
      endpoint,
      port: Number.isFinite(port) && port > 0 ? port : 9000,
      useSsl,
      accessKey,
      secretKey,
      region: env.MINIO_REGION,
    });
  }
  return new MemoryMediaStorage();
}
