import crypto from 'node:crypto';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { IMediaStorage } from '../adapters/mediaStorage.js';
import {
  extensionForMime,
  isAllowedMimeForBucket,
  MAX_MEDIA_SIZE_BYTES,
  validateMagicBytes,
} from '../adapters/mediaStorage.js';
import { AppError, Errors } from '../domain/errors.js';
import {
  MEDIA_BUCKETS,
  toMediaAssetDto,
  type AuthenticatedUser,
  type MediaAssetDto,
  type MediaAssetEntity,
  type MediaBucket,
} from '../domain/types.js';
import type { AuditService } from './auditService.js';

const LOT_CODE_REGEX = /^SNF-[0-9]{8}-[A-Z0-9]{4}$/;

export interface UploadMediaInput {
  bucket: string;
  mimeType: string;
  data: Buffer;
}

export class MediaService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly storage: IMediaStorage,
    private readonly auditService: AuditService,
  ) {}

  public async uploadMedia(
    actor: AuthenticatedUser,
    input: UploadMediaInput,
    ipAddress: string | null,
  ): Promise<MediaAssetDto> {
    // 1. RBAC avant validation détaillée (403 avant 400)
    if (actor.role === 'AUTORITE_MARITIME') {
      throw Errors.forbidden(
        'FORBIDDEN_MEDIA_UPLOAD',
        "L'autorité maritime ne peut pas téléverser de médias.",
      );
    }

    const bucketRaw = input.bucket.trim().toLowerCase();
    const isKnownBucket = (MEDIA_BUCKETS as readonly string[]).includes(bucketRaw);
    if (isKnownBucket) {
      const targetBucket = bucketRaw as MediaBucket;
      if (actor.role === 'PECHEUR' && targetBucket !== 'captures') {
        throw Errors.forbidden(
          'FORBIDDEN_MEDIA_BUCKET',
          'Un pêcheur ne peut téléverser que dans le bucket "captures".',
        );
      }
      if (actor.role === 'INSPECTEUR_HALIEUTIQUE' && targetBucket === 'satellites') {
        throw Errors.forbidden(
          'FORBIDDEN_MEDIA_BUCKET',
          'Seul un administrateur peut téléverser dans le bucket "satellites".',
        );
      }
    }

    // 2. Validation stricte bucket, taille (<= 5 Mo -> 413), MIME whitelist & magic bytes (400)
    if (!isKnownBucket) {
      throw Errors.badRequest(
        'INVALID_MEDIA_BUCKET',
        `Bucket invalide. Valeurs autorisées : ${MEDIA_BUCKETS.join(', ')}.`,
      );
    }
    const bucket = bucketRaw as MediaBucket;

    if (input.data.length === 0) {
      throw Errors.badRequest('EMPTY_FILE', 'Le fichier envoyé est vide.');
    }
    if (input.data.length > MAX_MEDIA_SIZE_BYTES) {
      throw new AppError(
        413,
        'PAYLOAD_TOO_LARGE',
        'La taille maximale autorisée par fichier est de 5 Mo.',
        { max_bytes: MAX_MEDIA_SIZE_BYTES, received_bytes: input.data.length },
      );
    }

    const normalizedMime = input.mimeType.trim().toLowerCase();
    if (!isAllowedMimeForBucket(bucket, normalizedMime)) {
      throw Errors.badRequest(
        'INVALID_MEDIA_MIME_TYPE',
        `Type MIME "${normalizedMime}" non autorisé pour le bucket "${bucket}".`,
      );
    }

    if (!validateMagicBytes(input.data, normalizedMime)) {
      throw Errors.badRequest(
        'INVALID_MEDIA_MAGIC_BYTES',
        'Le contenu binaire du fichier ne correspond pas au type MIME déclaré.',
      );
    }

    // 3. Nommage exclusivement UUIDv4 côté serveur (jamais le nom client)
    const ext = extensionForMime(normalizedMime);
    const objectKey = `${crypto.randomUUID()}.${ext}`;
    const sha256Hex = crypto.createHash('sha256').update(input.data).digest('hex');

    await this.storage.putObject(bucket, objectKey, input.data, normalizedMime);

    const entity = await this.repos.createMediaAsset({
      bucket,
      objectKey,
      mimeType: normalizedMime,
      sizeBytes: input.data.length,
      sha256Hex,
      uploadedBy: actor.id,
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'MEDIA_UPLOADED',
      entityType: 'media_asset',
      entityId: entity.id,
      httpMethod: 'POST',
      httpPath: '/api/media/upload',
      statusCode: 201,
      ipAddress,
      metadata: {
        bucket: entity.bucket,
        mime_type: entity.mimeType,
        size_bytes: entity.sizeBytes,
        sha256_hex: entity.sha256Hex,
      },
    });

    return toMediaAssetDto(entity);
  }

  public async getMediaContent(
    actor: AuthenticatedUser,
    mediaId: string,
  ): Promise<{ asset: MediaAssetEntity; data: Buffer }> {
    const asset = await this.repos.findMediaAssetById(mediaId);
    if (!asset) {
      throw Errors.notFound('MEDIA_NOT_FOUND', 'Média introuvable.');
    }

    if (actor.role === 'PECHEUR' && asset.uploadedBy !== actor.id) {
      throw Errors.forbidden(
        'FORBIDDEN_ABAC_VIOLATION',
        'Accès refusé : ce média appartient à un autre utilisateur.',
      );
    }

    const data = await this.storage.getObject(asset.bucket, asset.objectKey);
    if (!data) {
      throw Errors.notFound('MEDIA_CONTENT_MISSING', 'Contenu binaire introuvable.');
    }

    return { asset, data };
  }

  public async getPublicLotPhoto(
    lotCode: string,
  ): Promise<{ asset: MediaAssetEntity; data: Buffer }> {
    if (!LOT_CODE_REGEX.test(lotCode)) {
      throw Errors.badRequest(
        'INVALID_LOT_CODE',
        'Format de code lot invalide (attendu : SNF-YYYYMMDD-XXXX).',
      );
    }
    const lot = await this.repos.findFishLotByCode(lotCode);
    if (!lot || !lot.photoMediaId) {
      throw Errors.notFound('LOT_PHOTO_NOT_FOUND', 'Aucune photo publique disponible pour ce lot.');
    }
    const asset = await this.repos.findMediaAssetById(lot.photoMediaId);
    if (!asset || asset.bucket !== 'captures') {
      throw Errors.notFound('LOT_PHOTO_NOT_FOUND', 'Aucune photo publique disponible pour ce lot.');
    }
    const data = await this.storage.getObject(asset.bucket, asset.objectKey);
    if (!data) {
      throw Errors.notFound('LOT_PHOTO_NOT_FOUND', 'Contenu de la photo introuvable.');
    }
    return { asset, data };
  }
}
