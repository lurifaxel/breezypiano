import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const encryptionKey = (key: string) => {
  const decoded = Buffer.from(key, 'base64');
  if (decoded.length !== 32) throw new Error('Spotify token encryption key must be 32 bytes of base64.');
  return decoded;
};

const base64Url = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export const encryptSpotifyToken = (token: string, key: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(key), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return ['v1', base64Url(iv), base64Url(cipher.getAuthTag()), base64Url(ciphertext)].join('.');
};

export const decryptSpotifyToken = (value: string, key: string) => {
  const [version, ivText, tagText, ciphertextText, ...extra] = value.split('.');
  if (version !== 'v1' || !ivText || !tagText || !ciphertextText || extra.length) throw new Error('Invalid encrypted Spotify token.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(key), Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
};
