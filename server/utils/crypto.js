import crypto from 'node:crypto';
import { env } from '../config/env.js';

function getEncryptionKey() {
  return crypto.createHash('sha256').update(String(env.jwtSecret)).digest();
}

export function generatePickupCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashPickupCode(code, salt) {
  return crypto
    .createHmac('sha256', getEncryptionKey())
    .update(`${String(salt)}:${String(code)}`)
    .digest('hex');
}

export function verifyPickupCodeHash(code, salt, expectedHash) {
  const computed = hashPickupCode(code, salt);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(String(expectedHash || ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function encryptPickupCode(code) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(code), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPickupCode(payload) {
  if (!payload || !String(payload).includes(':')) return null;
  const [ivHex, tagHex, encHex] = String(payload).split(':');
  if (!ivHex || !tagHex || !encHex) return null;
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
