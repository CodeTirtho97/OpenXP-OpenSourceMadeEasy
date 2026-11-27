import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { decryptToken, encryptToken } from '../../src/auth/tokenCrypto.js';

const key = randomBytes(32);

describe('token encryption (AES-256-GCM)', () => {
  it('round-trips', () => {
    expect(decryptToken(encryptToken('gho_secret123', key), key)).toBe('gho_secret123');
  });
  it('never contains the plaintext and uses a fresh IV each time', () => {
    const a = encryptToken('gho_secret123', key);
    const b = encryptToken('gho_secret123', key);
    expect(a).not.toContain('gho_secret123');
    expect(a).not.toBe(b);
    expect(a.startsWith('v1:')).toBe(true);
  });
  it('rejects tampered ciphertext', () => {
    const [v, iv, tag, ct] = encryptToken('gho_secret123', key).split(':');
    const flipped = Buffer.from(ct, 'base64');
    flipped[0] ^= 1;
    expect(() => decryptToken([v, iv, tag, flipped.toString('base64')].join(':'), key)).toThrow();
  });
  it('rejects the wrong key', () => {
    expect(() => decryptToken(encryptToken('gho_secret123', key), randomBytes(32))).toThrow();
  });
  it('rejects unknown formats and bad key sizes', () => {
    expect(() => decryptToken('plain-token', key)).toThrow(/format/);
    expect(() => encryptToken('x', randomBytes(16))).toThrow(/32 bytes/);
  });
});
