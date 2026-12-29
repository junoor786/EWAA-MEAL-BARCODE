export const PASSWORD_ALGO = 'pbkdf2_sha256' as const;
export const PBKDF2_ITERATIONS = 100000;
export const PBKDF2_KEY_LEN_BYTES = 32;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) {
    throw new Error('Invalid hex salt length.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    const parsed = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(parsed)) {
      throw new Error('Invalid hex character in salt.');
    }
    out[i] = parsed;
  }
  return out;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashPasswordPbkdf2(
  password: string,
  providedSaltHex?: string
): Promise<{ algo: typeof PASSWORD_ALGO; salt: string; hash: string }> {
  const salt = providedSaltHex ? providedSaltHex.toLowerCase() : generateSaltHex(16);
  const enc = new TextEncoder();
  const saltBytes = hexToBytes(salt);
  const saltBuffer = saltBytes.buffer.slice(saltBytes.byteOffset, saltBytes.byteOffset + saltBytes.byteLength) as ArrayBuffer;
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    PBKDF2_KEY_LEN_BYTES * 8
  );
  return {
    algo: PASSWORD_ALGO,
    salt,
    hash: bytesToHex(new Uint8Array(derivedBits)),
  };
}
