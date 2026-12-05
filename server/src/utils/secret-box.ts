import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';

const PREFIX = 'sb1:';
const ALGO = 'aes-256-gcm';

function deriveKey(): Buffer {
  const secret = process.env.JWT_SECRET || 'dev-insecure-secret';
  return scryptSync(secret, 'zigma-alpha-ims-integration', 32);
}

/** Encrypt a string. Returns `sb1:<iv_b64>:<tag_b64>:<cipher_b64>`. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, deriveKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

/** Decrypt a value produced by encryptSecret. Plaintext passthrough if INTEGRATION_ALLOW_PLAIN and not prefixed. */
export function decryptSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) {
    if (process.env.INTEGRATION_ALLOW_PLAIN === 'true' || process.env.INTEGRATION_ALLOW_PLAIN === '1') {
      return stored;
    }
    throw new Error('Stored secret is not encrypted and INTEGRATION_ALLOW_PLAIN is not enabled');
  }
  const parts = stored.slice(PREFIX.length).split(':');
  if (parts.length !== 3) throw new Error('Invalid encrypted secret format');
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = createDecipheriv(ALGO, deriveKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function isEncryptedSecret(stored: string | null | undefined): boolean {
  return Boolean(stored && stored.startsWith(PREFIX));
}
