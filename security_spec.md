# Security Specification — EWAA Barcode Program (Firestore)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every path not explicitly matched is denied (`allow read, write: if false`).
2. **Verified Admin Gate**: Only authenticated Firebase users with `email_verified == true` who either match the bootstrapped owner email (`junoor.saudi@gmail.com`) or exist in `/admins/{uid}` may read, list, create, update, or delete `/users/{userId}` records.
3. **No Plaintext Passwords**: Every `/users/{userId}` document must store `passwordAlgo: 'pbkdf2_sha256'`, a hex `passwordSalt` (16–128 chars), and a hex `passwordHash` (32–256 chars). Extra shadow fields (like `password`) are rejected via `hasOnly`.
4. **Path/ID Integrity**: `userId` must match `^[a-zA-Z0-9_\-]+$` (length 3–128) and equal `incoming().id`.
5. **Bounded Hotel Scopes**: `hotelIds` must be a list of length 1–2 containing only `ROYAL_MAJESTIC` or `AL_MANARA`. `admin` must have exactly 1 hotel; `superadmin` must have both.
6. **Immutable Identity & Timestamps**: `id`, `username`, `isSystemProtected`, `createdAt`, and `createdAtTs` cannot be modified after creation. `createdAtTs` and `updatedAtTs` must equal `request.time`.
7. **Protected Root Super Admin**: Any document with `isSystemProtected == true` cannot be deactivated, downgraded from `superadmin`, or deleted.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/List**: Anonymous client requests `GET /users` or `GET /users/user-1`. -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Token has `email: "junoor.saudi@gmail.com"` with `email_verified: false`. -> `PERMISSION_DENIED`.
3. **Non-Admin Signed-In User**: Valid Google account not in `/admins` and not owner email reads `/users/user-1`. -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create user with extra field `password: "secret123"` or `isRoot: true`. -> `PERMISSION_DENIED` (`hasOnly`).
5. **Invalid Document ID Poisoning**: Create `/users/bad$id..with..chars` or 200-char ID. -> `PERMISSION_DENIED` (`isValidId`).
6. **ID Mismatch**: Create `/users/user-a` with body `{ id: "user-b", ... }`. -> `PERMISSION_DENIED`.
7. **Invalid Username Regex**: Create user with `username: "Admin With Spaces!"` or 2-char username. -> `PERMISSION_DENIED`.
8. **Role Poisoning**: Create user with `role: "owner"` or non-string role. -> `PERMISSION_DENIED`.
9. **Hotel Array Poisoning**: Create user with `hotelIds: ["ROYAL_MAJESTIC", "AL_MANARA", "FAKE_HOTEL"]` or empty `[]`. -> `PERMISSION_DENIED`.
10. **Client Timestamp Spoofing**: Create user with `createdAtTs` set to a past client date instead of `request.time`. -> `PERMISSION_DENIED`.
11. **Protected Admin Deactivation / Downgrade**: Update protected admin `{ isActive: false }` or `{ role: "scanner" }`. -> `PERMISSION_DENIED`.
12. **Protected Admin Deletion**: Delete document where `isSystemProtected == true`. -> `PERMISSION_DENIED`.
