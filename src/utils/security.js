import crypto from 'node:crypto';

/**
 * Hashes a plaintext password using per-user random salt and Node's scrypt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Constant-time password verification against a stored salt:hash string.
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

/**
 * Generates an opaque session token and its SHA-256 HMAC digest for storage.
 */
export function createSessionToken(secret) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken, secret);
  return { rawToken, tokenHash };
}

export function hashSessionToken(rawToken, secret) {
  return crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
}
