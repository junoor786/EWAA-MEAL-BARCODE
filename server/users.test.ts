import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, safeCompareStrings, verifyPassword } from './users';

test('scrypt password hashing and verification round-trip', () => {
  const { salt, hash } = hashPassword('SampleStrongPass!1');
  assert.ok(salt.length >= 16);
  assert.ok(hash.length >= 64);
  assert.equal(verifyPassword('SampleStrongPass!1', salt, hash), true);
  assert.equal(verifyPassword('WrongPassword', salt, hash), false);
  assert.equal(verifyPassword('', salt, hash), false);
  assert.equal(verifyPassword('SampleStrongPass!1', '', hash), false);
  assert.equal(verifyPassword('SampleStrongPass!1', salt, 'not-a-valid-hex-hash'), false);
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
