import crypto from 'node:crypto';

export function hashSecret(secret, cost = 16384) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(secret), salt, 32, { N: cost });
  return `${cost}:${salt.toString('hex')}:${key.toString('hex')}`;
}

export function verifySecret(secret, stored) {
  if (!stored) return false;
  const parts = stored.split(':');
  const [cost, saltHex, keyHex] = parts.length === 3 ? [Number(parts[0]), parts[1], parts[2]] : [16384, ...parts];
  const key = crypto.scryptSync(String(secret), Buffer.from(saltHex, 'hex'), 32, { N: cost });
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}
