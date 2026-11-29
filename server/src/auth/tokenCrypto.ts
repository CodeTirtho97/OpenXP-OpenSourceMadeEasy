import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Stored GitHub tokens are encrypted with AES-256-GCM. Format: v1:<iv>:<tag>:<ciphertext> (base64).
// The version prefix lets us rotate keys later without breaking existing rows.
const VERSION = 'v1';

/** Encrypts a GitHub token with AES-256-GCM before it is stored (random IV, tamper-proof). */
export function encryptToken(plain: string, key: Buffer): string {
  if (key.length !== 32) throw new Error('Token encryption key must be 32 bytes');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join(':');
}

/** Throws if the value was tampered with or encrypted with a different key. */
export function decryptToken(stored: string, key: Buffer): string {
  const [version, iv, tag, ciphertext] = stored.split(':');
  if (version !== VERSION || !iv || !tag || ciphertext === undefined) throw new Error('Unrecognised encrypted token format');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8');
}
