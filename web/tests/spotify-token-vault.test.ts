import assert from 'node:assert/strict';
import test from 'node:test';

import { decryptSpotifyToken, encryptSpotifyToken } from '../lib/spotify-token-vault.ts';

const key = Buffer.alloc(32, 7).toString('base64');

void test('SPOTIFY-CONNECTION-003: refresh tokens encrypt at rest and decrypt with the configured key', () => {
  const encrypted = encryptSpotifyToken('spotify-refresh-secret', key);
  assert.notEqual(encrypted, 'spotify-refresh-secret');
  assert.equal(decryptSpotifyToken(encrypted, key), 'spotify-refresh-secret');
});

void test('SPOTIFY-CONNECTION-003: ciphertext cannot be read with another key or after tampering', () => {
  const encrypted = encryptSpotifyToken('spotify-refresh-secret', key);
  assert.throws(() => decryptSpotifyToken(encrypted, Buffer.alloc(32, 8).toString('base64')));
  assert.throws(() => decryptSpotifyToken(`${encrypted.slice(0, -1)}A`, key));
});

void test('SPOTIFY-CONNECTION-003: rejects malformed encryption keys and ciphertext', () => {
  assert.throws(() => encryptSpotifyToken('secret', 'not-a-key'));
  assert.throws(() => decryptSpotifyToken('v1.invalid', key));
});
