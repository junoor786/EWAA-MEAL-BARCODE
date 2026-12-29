import crypto from 'node:crypto';
import { PASSWORD_ALGO, PBKDF2_ITERATIONS, PBKDF2_KEY_LEN_BYTES } from '../src/lib/passwordHash';

/**
 * Server-side password hashing and timing-safe verification utilities.
 * Uses PBKDF2-SHA256 (100,000 iterations, 32-byte key) to match Web Crypto
 * hashes persisted in Firestore, and verifies legacy scrypt hashes transparently.
 */
export function hashPassword(
  password: string,
  providedSaltHex?: string
): { algo: typeof PASSWORD_ALGO; salt: string; hash: string } {
  const salt =
    providedSaltHex && /^[a-fA-F0-9]{16,128}$/.test(providedSaltHex)
      ? providedSaltHex.toLowerCase()
      : crypto.randomBytes(16).toString('hex');
  const saltBuf = Buffer.from(salt, 'hex');
  const hash = crypto
    .pbkdf2Sync(password, saltBuf, PBKDF2_ITERATIONS, PBKDF2_KEY_LEN_BYTES, 'sha256')
    .toString('hex');
  return { algo: PASSWORD_ALGO, salt, hash };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHashHex: string,
  algo?: string
): boolean {
  if (!password || !salt || !expectedHashHex) return false;
  try {
    const expected = Buffer.from(expectedHashHex, 'hex');
    const usePbkdf2 = algo === PASSWORD_ALGO || expected.length === PBKDF2_KEY_LEN_BYTES;
    const derived = usePbkdf2
      ? crypto.pbkdf2Sync(password, Buffer.from(salt, 'hex'), PBKDF2_ITERATIONS, expected.length, 'sha256')
      : crypto.scryptSync(password, salt, expected.length);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function safeCompareStrings(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}
