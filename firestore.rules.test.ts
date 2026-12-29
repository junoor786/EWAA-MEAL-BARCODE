/**
 * Dirty Dozen Security Rule Verification Spec for EWAA Barcode Program.
 * Run with @firebase/rules-unit-testing against the Firestore Emulator when testing rules locally.
 */
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated read/list on /users', auth: null, op: 'list', path: '/users', expect: 'PERMISSION_DENIED' },
  { name: 'Unverified owner email spoof', auth: { uid: 'u1', email: 'junoor.saudi@gmail.com', email_verified: false }, op: 'list', path: '/users', expect: 'PERMISSION_DENIED' },
  { name: 'Non-admin signed-in user get /users/user-1', auth: { uid: 'stranger', email: 'other@example.com', email_verified: true }, op: 'get', path: '/users/user-1', expect: 'PERMISSION_DENIED' },
  { name: 'Shadow field password injection on create', auth: 'owner', op: 'create', path: '/users/user-bad-shadow', extra: { password: 'plaintext' }, expect: 'PERMISSION_DENIED' },
  { name: 'Invalid document ID poisoning', auth: 'owner', op: 'create', path: '/users/bad$id..chars', expect: 'PERMISSION_DENIED' },
  { name: 'ID path/body mismatch', auth: 'owner', op: 'create', path: '/users/user-a', bodyId: 'user-b', expect: 'PERMISSION_DENIED' },
  { name: 'Invalid username regex', auth: 'owner', op: 'create', path: '/users/user-bad-name', username: 'Admin With Spaces!', expect: 'PERMISSION_DENIED' },
  { name: 'Role poisoning (owner)', auth: 'owner', op: 'create', path: '/users/user-bad-role', role: 'owner', expect: 'PERMISSION_DENIED' },
  { name: 'Hotel array poisoning', auth: 'owner', op: 'create', path: '/users/user-bad-hotel', hotelIds: ['ROYAL_MAJESTIC', 'FAKE_HOTEL'], expect: 'PERMISSION_DENIED' },
  { name: 'Client timestamp spoofing on createdAtTs', auth: 'owner', op: 'create', path: '/users/user-bad-ts', createdAtTs: '2020-01-01T00:00:00Z', expect: 'PERMISSION_DENIED' },
  { name: 'Protected admin deactivation', auth: 'owner', op: 'update', path: '/users/user-root-1', patch: { isActive: false }, expect: 'PERMISSION_DENIED' },
  { name: 'Protected admin deletion', auth: 'owner', op: 'delete', path: '/users/user-root-1', expect: 'PERMISSION_DENIED' },
] as const;
