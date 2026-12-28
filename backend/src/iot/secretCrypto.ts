import crypto from 'node:crypto';

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
  secretHash: string;
}

export function generateDeviceSecret(): string {
  return crypto.randomBytes(32).toString('hex'); // 256 bits -> 64 hex chars
}

export function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function encryptDeviceSecret(plaintextSecret: string, masterKey: Buffer): EncryptedSecret {
  if (masterKey.length !== 32) {
    throw new Error('IOT_MASTER_KEY doit faire exactement 32 octets pour AES-256-GCM.');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextSecret, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    secretHash: sha256Hex(plaintextSecret),
  };
}

export function decryptDeviceSecret(
  encrypted: { ciphertext: string; iv: string; authTag: string },
  masterKey: Buffer,
): string {
  if (masterKey.length !== 32) {
    throw new Error('IOT_MASTER_KEY doit faire exactement 32 octets pour AES-256-GCM.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    masterKey,
    Buffer.from(encrypted.iv, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(encrypted.authTag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
