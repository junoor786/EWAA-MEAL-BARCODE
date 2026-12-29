import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPasswordPbkdf2 } from '../src/lib/passwordHash';
import { hashPassword, safeCompareStrings, verifyPassword } from './users';

test('PBKDF2-SHA256 password hashing and verification round-trip', () => {
  const { algo, salt, hash } = hashPassword('SampleStrongPass!1');
  assert.equal(algo, 'pbkdf2_sha256');
  assert.ok(salt.length >= 16);
  assert.equal(hash.length, 64);
  assert.equal(verifyPassword('SampleStrongPass!1', salt, hash, algo), true);
  assert.equal(verifyPassword('WrongPassword', salt, hash, algo), false);
  assert.equal(verifyPassword('', salt, hash, algo), false);
  assert.equal(verifyPassword('SampleStrongPass!1', '', hash, algo), false);
  assert.equal(verifyPassword('SampleStrongPass!1', salt, 'not-a-valid-hex-hash', algo), false);
});

test('Web Crypto hashPasswordPbkdf2 matches Node server hashPassword and verifyPassword', async () => {
  const clientHash = await hashPasswordPbkdf2('HotelPass2026!');
  const serverHash = hashPassword('HotelPass2026!', clientHash.salt);
  assert.equal(serverHash.algo, clientHash.algo);
  assert.equal(serverHash.salt, clientHash.salt);
  assert.equal(serverHash.hash, clientHash.hash);
  assert.equal(verifyPassword('HotelPass2026!', clientHash.salt, clientHash.hash, clientHash.algo), true);
  assert.equal(verifyPassword('WrongHotelPass!', clientHash.salt, clientHash.hash, clientHash.algo), false);
});

test('hashPassword uses unique random salt per invocation', () => {
  const first = hashPassword('SamePassword123');
  const second = hashPassword('SamePassword123');
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(verifyPassword('SamePassword123', first.salt, first.hash), true);
  assert.equal(verifyPassword('SamePassword123', second.salt, second.hash), true);
});

test('safeCompareStrings compares exact UTF-8 equality without length leaks', () => {
  assert.equal(safeCompareStrings('abc123', 'abc123'), true);
  assert.equal(safeCompareStrings('abc123', 'abc124'), false);
  assert.equal(safeCompareStrings('abc', 'abcd'), false);
  assert.equal(safeCompareStrings('', ''), true);
});
