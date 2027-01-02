import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  REGULAR_SHIFTS,
  AUDIT_RETENTION_DAYS,
  getGmt3DateKey,
  getGmt3TimeString,
  getHotelRoomNumbers,
  getSpecialCategoryLabel,
  isProtectedAdminUsername,
  isStayExpiredAfter1500,
  pruneAuditLogsByRetention,
} from '../src/lib/hotel';
import {
  AuditAction,
  AuditLogRecord,
  BuffetType,
  HotelId,
  PrintRecord,
  RoomRecord,
  RoomStatus,
  ScanLogRecord,
  SpecialBarcodeRecord,
  UserPublic,
  UserRole,
} from '../src/lib/types';
import { hashPassword, safeCompareStrings, verifyPassword } from './users';
import {
  fetchPostgresVersion,
  isPostgresConfigured,
  loadSnapshotFromPostgres,
  writeSnapshotToPostgres,
} from './postgres';

export { hashPassword, safeCompareStrings, verifyPassword };

export interface StoredUser extends UserPublic {
  passwordAlgo?: string;
  passwordSalt: string;
  passwordHash: string;
}

export interface EwaaDatabase {
  version: number;
  users: StoredUser[];
  rooms: RoomRecord[];
  specialBarcodes: SpecialBarcodeRecord[];
  printRecords: PrintRecord[];
  auditLogs: AuditLogRecord[];
  scans: ScanLogRecord[];
  specialSeq: number;
}

export interface ActiveSession {
  tokenHash: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

const IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const DATA_DIR = IS_SERVERLESS
  ? path.resolve('/tmp', 'ewaa-data')
  : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'ewaa-store.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const ENV_SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : '';
let dynamicSessionSecret = ENV_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const revokedTokenHashes = new Map<string, number>();
const userRevokedBefore = new Map<string, number>();

let loadedPgVersion: number | null = null;
let dbDirty = false;
let metaDirty = false;

export function getStorageMode(): 'postgres' | 'file' {
  return isPostgresConfigured() ? 'postgres' : 'file';
}

export function isStoreDirty(): boolean {
  return dbDirty || metaDirty;
}

function getSessionSigningKey(): string {
  return ENV_SESSION_SECRET || dynamicSessionSecret;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function pruneRevocations(now = Date.now()): void {
  for (const [key, exp] of revokedTokenHashes.entries()) {
    if (now > exp) revokedTokenHashes.delete(key);
  }
}

function signSessionPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', getSessionSigningKey()).update(payloadB64).digest('base64url');
}

export function listPublicUsers(): UserPublic[] {
  const db = loadDb();
  return db.users.map(toPublicUser);
}

export function listAllowedPublicUsers(): UserPublic[] {
  return listPublicUsers();
}

export function toPublicUser(user: StoredUser): UserPublic {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    hotelIds: [...user.hotelIds],
    isActive: user.isActive,
    isSystemProtected: user.isSystemProtected || isProtectedAdminUsername(user.username),
    createdAt: user.createdAt,
  };
}

export function appendAuditLog(
  db: EwaaDatabase,
  entry: {
    action: AuditAction;
    hotelId: HotelId | null;
    roomId?: string | null;
    roomNumber?: number | null;
    actor: Pick<StoredUser, 'username' | 'fullName' | 'role'>;
    target: string;
    details: string;
    snapshot?: Record<string, string | number | string[]>;
  }
): void {
  const nowMs = Date.now();
  db.auditLogs.push({
    id: `aud-${nowMs}-${Math.floor(Math.random() * 10000)}`,
    action: entry.action,
    hotelId: entry.hotelId,
    roomId: entry.roomId ?? null,
    roomNumber: entry.roomNumber ?? null,
    actorUsername: entry.actor.username,
    actorName: entry.actor.fullName,
    actorRole: entry.actor.role,
    target: entry.target,
    details: entry.details,
    snapshot: entry.snapshot,
    gmt3Date: getGmt3DateKey(nowMs),
    gmt3Time: getGmt3TimeString(nowMs),
    createdAtIso: new Date(nowMs).toISOString(),
  });
  // Retain at least 20 days of audit logs; prune entries strictly older than 20 days.
  db.auditLogs = pruneAuditLogsByRetention(db.auditLogs, nowMs, AUDIT_RETENTION_DAYS);
  if (db.auditLogs.length > 50000) {
    db.auditLogs = db.auditLogs.slice(-50000);
  }
}

function buildInitialSeed(): {
  rooms: RoomRecord[];
  specialBarcodes: SpecialBarcodeRecord[];
  printRecords: PrintRecord[];
  auditLogs: AuditLogRecord[];
  scans: ScanLogRecord[];
} {
  const nowIso = new Date().toISOString();
  const rooms: RoomRecord[] = [];

  for (const hotelId of [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]) {
    for (const slot of getHotelRoomNumbers(hotelId)) {
      rooms.push({
        id: slot.id,
        hotelId,
        roomNumber: slot.roomNumber,
        floor: slot.floor,
        status: RoomStatus.VACANT,
        nationality: '',
        buffetType: BuffetType.ARABIC,
        paxCount: 0,
        checkInDate: '',
        checkOutDate: '',
        reservationCode: '',
        barcodeSerial: null,
        guestBarcodes: [],
        printRecordId: null,
        serialVersion: 0,
        allowedShifts: [...REGULAR_SHIFTS],
        notes: '',
        updatedAt: nowIso,
        updatedBy: 'system',
      });
    }
  }

  return {
    rooms,
    specialBarcodes: [],
    printRecords: [],
    auditLogs: [],
    scans: [],
  };
}

let cachedDb: EwaaDatabase | null = null;

function ensureDataDir(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch (err) {
    console.error('Unable to ensure data directory (continuing in memory):', err);
  }
}

function buildSeedDatabase(existingUsers: StoredUser[] = []): EwaaDatabase {
  const seed = buildInitialSeed();
  return {
    version: 4,
    users: existingUsers,
    rooms: seed.rooms,
    specialBarcodes: [],
    printRecords: [],
    auditLogs: [],
    scans: [],
    specialSeq: 1,
  };
}

export async function ensureStoreReady(): Promise<void> {
  if (!isPostgresConfigured()) {
    loadDb();
    return;
  }

  // Always check remote version so concurrent serverless instances stay in sync.
  const remoteVersion = await fetchPostgresVersion();
  if (cachedDb && remoteVersion !== null && loadedPgVersion === remoteVersion && !dbDirty && !metaDirty) {
    return;
  }

  const snapshot = await loadSnapshotFromPostgres(() => buildSeedDatabase());
  const prunedLogs = pruneAuditLogsByRetention(
    snapshot.db.auditLogs,
    Date.now(),
    AUDIT_RETENTION_DAYS
  );
  const logPruned = prunedLogs.length !== snapshot.db.auditLogs.length;

  cachedDb = {
    ...snapshot.db,
    auditLogs: prunedLogs,
    users: snapshot.db.users.map((u) =>
      u.isSystemProtected
        ? { ...u, isSystemProtected: true, role: UserRole.SUPERADMIN, isActive: true }
        : u
    ),
  };

  if (!ENV_SESSION_SECRET && snapshot.meta.sessionSecret) {
    dynamicSessionSecret = snapshot.meta.sessionSecret;
  }

  userRevokedBefore.clear();
  for (const [userId, ts] of Object.entries(snapshot.meta.revokedUsers)) {
    userRevokedBefore.set(userId, ts);
  }

  revokedTokenHashes.clear();
  const now = Date.now();
  for (const [tokenHash, exp] of Object.entries(snapshot.meta.revokedTokens)) {
    if (exp > now) revokedTokenHashes.set(tokenHash, exp);
  }

  loadedPgVersion = snapshot.meta.version;
  dbDirty = logPruned;
  metaDirty = false;
}

export async function flushStoreIfDirty(): Promise<void> {
  if (!isPostgresConfigured() || (!dbDirty && !metaDirty) || !cachedDb) {
    return;
  }
  pruneRevocations();
  const revokedUsersObj: Record<string, number> = {};
  for (const [k, v] of userRevokedBefore.entries()) {
    revokedUsersObj[k] = v;
  }
  const revokedTokensObj: Record<string, number> = {};
  for (const [k, v] of revokedTokenHashes.entries()) {
    revokedTokensObj[k] = v;
  }

  const nextVersion = await writeSnapshotToPostgres(cachedDb, {
    sessionSecret: getSessionSigningKey(),
    specialSeq: cachedDb.specialSeq,
    revokedUsers: revokedUsersObj,
    revokedTokens: revokedTokensObj,
  });
  loadedPgVersion = nextVersion;
  dbDirty = false;
  metaDirty = false;
}

export function loadDb(): EwaaDatabase {
  if (cachedDb) return cachedDb;

  if (isPostgresConfigured()) {
    // In Postgres mode, ensureStoreReady() hydrates cachedDb before any route runs.
    // Return a temporary clean structure only if called at module boot before first request.
    cachedDb = buildSeedDatabase();
    return cachedDb;
  }

  ensureDataDir();

  let existingUsers: StoredUser[] = [];

  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<EwaaDatabase>;
      if (parsed && Array.isArray(parsed.users)) {
        existingUsers = parsed.users.map((u) =>
          u.isSystemProtected
            ? { ...u, isSystemProtected: true, role: UserRole.SUPERADMIN, isActive: true }
            : u
        );
      }

      if (
        parsed &&
        parsed.version === 4 &&
        Array.isArray(parsed.rooms) &&
        Array.isArray(parsed.printRecords) &&
        Array.isArray(parsed.auditLogs)
      ) {
        const prunedLogs = pruneAuditLogsByRetention(parsed.auditLogs, Date.now(), AUDIT_RETENTION_DAYS);
        cachedDb = {
          version: 4,
          users: existingUsers,
          rooms: parsed.rooms,
          specialBarcodes: parsed.specialBarcodes ?? [],
          printRecords: parsed.printRecords,
          auditLogs: prunedLogs,
          scans: parsed.scans ?? [],
          specialSeq: parsed.specialSeq ?? 1,
        };
        if (prunedLogs.length !== parsed.auditLogs.length) {
          saveDb(cachedDb);
        }
        return cachedDb;
      }
    }
  } catch (err) {
    console.error('Failed to read store, re-initializing:', err);
  }

  // Upgrade to v4 clean slate (no room check-ins, passes, print records, scans, or audit logs)
  // while preserving ALL existing user accounts & salted password hashes!
  cachedDb = buildSeedDatabase(existingUsers);

  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: EwaaDatabase): void {
  cachedDb = db;
  if (isPostgresConfigured()) {
    dbDirty = true;
    return;
  }
  try {
    ensureDataDir();
    const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.${Math.floor(Math.random() * 10000)}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Unable to persist store to disk (kept in memory):', err);
  }
}

export function isAdminInitialized(): boolean {
  const db = loadDb();
  return db.users.some(
    (u) =>
      u.role === UserRole.SUPERADMIN &&
      u.isActive &&
      Boolean(u.passwordSalt) &&
      Boolean(u.passwordHash)
  );
}

export function bootstrapAdminAccount(
  usernameInput: string,
  password: string,
  fullName?: string
): StoredUser {
  if (isAdminInitialized()) {
    throw new Error('Admin account is already created. Please sign in.');
  }
  const username = usernameInput.trim().toLowerCase();
  if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw new Error('Username must be 3–40 characters (letters, numbers, ., _, -).');
  }
  const db = loadDb();
  const { algo, salt, hash } = hashPassword(password);
  const adminUser: StoredUser = {
    id: `user-root-${Date.now()}`,
    username,
    fullName: (fullName && fullName.trim()) || username,
    role: UserRole.SUPERADMIN,
    hotelIds: [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA],
    isActive: true,
    isSystemProtected: true,
    createdAt: new Date().toISOString(),
    passwordAlgo: algo,
    passwordSalt: salt,
    passwordHash: hash,
  };
  db.users = [adminUser];
  saveDb(db);
  return adminUser;
}

export function authenticateUser(usernameInput: string, passwordInput: string): StoredUser | null {
  const username = usernameInput.trim().toLowerCase();
  if (!username || !passwordInput) return null;

  const db = loadDb();
  const user = db.users.find((u) => u.username.toLowerCase() === username);
  if (!user || !user.isActive) return null;
  if (!verifyPassword(passwordInput, user.passwordSalt, user.passwordHash, user.passwordAlgo)) return null;
  return user;
}

export function replaceSyncedUsers(syncedUsers: StoredUser[]): void {
  const db = loadDb();
  const nextById = new Map(syncedUsers.map((u) => [u.id, u]));

  for (const existing of db.users) {
    const next = nextById.get(existing.id);
    if (!next || !next.isActive || next.passwordHash !== existing.passwordHash) {
      revokeUserSessions(existing.id);
    }
  }

  db.users = syncedUsers.map((u) => ({
    ...u,
    isSystemProtected: Boolean(u.isSystemProtected),
    role: u.isSystemProtected ? UserRole.SUPERADMIN : u.role,
    isActive: u.isSystemProtected ? true : Boolean(u.isActive),
  }));
  saveDb(db);
}

export function createSession(userId: string): string {
  const now = Date.now();
  const payload = {
    uid: userId,
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomBytes(16).toString('base64url'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signSessionPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

export function getSessionUser(token: string | undefined): StoredUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signSessionPayload(payloadB64);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  let payload: { uid?: unknown; iat?: unknown; exp?: unknown };
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const now = Date.now();
  if (typeof payload.uid !== 'string' || typeof payload.exp !== 'number' || typeof payload.iat !== 'number') {
    return null;
  }
  if (now > payload.exp) return null;

  pruneRevocations(now);
  if (revokedTokenHashes.has(hashToken(token))) return null;

  const revokedBefore = userRevokedBefore.get(payload.uid);
  if (revokedBefore && payload.iat <= revokedBefore) return null;

  const db = loadDb();
  const user = db.users.find((u) => u.id === payload.uid);
  if (!user || !user.isActive) return null;
  return user;
}

export function revokeSession(token: string | undefined): void {
  if (!token) return;
  pruneRevocations();
  revokedTokenHashes.set(hashToken(token), Date.now() + SESSION_TTL_MS);
  if (isPostgresConfigured()) {
    metaDirty = true;
  }
}

export function revokeUserSessions(userId: string): void {
  userRevokedBefore.set(userId, Date.now());
  if (isPostgresConfigured()) {
    metaDirty = true;
  }
}

const SYSTEM_AUTO_ACTOR: Pick<StoredUser, 'username' | 'fullName' | 'role'> = {
  username: 'system',
  fullName: 'Auto Checkout (15:00 GMT+3)',
  role: UserRole.SUPERADMIN,
};

/**
 * Automatically checks out rooms and deletes expired special barcodes whose
 * checkout/end date is before today or today at/after 15:00 GMT+3.
 */
export function runAutoCheckoutExpired(db: EwaaDatabase, nowMs: number = Date.now()): number {
  let expiredCount = 0;
  const nowIso = new Date(nowMs).toISOString();

  for (const room of db.rooms) {
    if (
      room.status === RoomStatus.CHECKED_IN &&
      isStayExpiredAfter1500(room.checkOutDate, nowMs)
    ) {
      const removedBarcodes = (room.guestBarcodes ?? []).map((g) => g.serial);
      const oldCheckOut = room.checkOutDate;
      const oldPax = room.paxCount;
      const oldNationality = room.nationality;

      if (room.printRecordId) {
        db.printRecords = db.printRecords.filter((p) => p.id !== room.printRecordId);
      }

      room.status = RoomStatus.VACANT;
      room.nationality = '';
      room.buffetType = BuffetType.ARABIC;
      room.paxCount = 0;
      room.checkInDate = '';
      room.checkOutDate = '';
      room.reservationCode = '';
      room.barcodeSerial = null;
      room.guestBarcodes = [];
      room.printRecordId = null;
      room.serialVersion += 1;
      room.allowedShifts = [...REGULAR_SHIFTS];
      room.notes = '';
      room.updatedAt = nowIso;
      room.updatedBy = 'system';

      appendAuditLog(db, {
        action: AuditAction.CHECK_OUT,
        hotelId: room.hotelId,
        roomId: room.id,
        roomNumber: room.roomNumber,
        actor: SYSTEM_AUTO_ACTOR,
        target: `Room ${room.roomNumber}`,
        details: `Auto checkout after 15:00 GMT+3 (checkout date ${oldCheckOut}, ${oldPax} pax, ${oldNationality || 'Guest'}). Room released to empty.`,
        snapshot: {
          paxCount: oldPax,
          nationality: oldNationality || 'Guest',
          checkOutDate: oldCheckOut,
          deletedBarcodes: removedBarcodes,
        },
      });
      expiredCount += 1;
    }
  }

  const remainingSpecials: SpecialBarcodeRecord[] = [];
  for (const sp of db.specialBarcodes) {
    if (isStayExpiredAfter1500(sp.validUntil, nowMs)) {
      if (sp.printRecordId) {
        db.printRecords = db.printRecords.filter((p) => p.id !== sp.printRecordId);
      }
      appendAuditLog(db, {
        action: AuditAction.DELETE_SPECIAL,
        hotelId: sp.hotelId,
        actor: SYSTEM_AUTO_ACTOR,
        target: `${getSpecialCategoryLabel(sp.category)}`,
        details: `Auto-expired special pass after 15:00 GMT+3 (end date ${sp.validUntil}, ${sp.paxCount} pax).`,
      });
      expiredCount += 1;
    } else {
      remainingSpecials.push(sp);
    }
  }
  db.specialBarcodes = remainingSpecials;

  if (expiredCount > 0) {
    saveDb(db);
  }
  return expiredCount;
}

export function getServerClockPayload() {
  const nowMs = Date.now();
  return {
    utcNowMs: nowMs,
    gmt3Date: getGmt3DateKey(nowMs),
    gmt3Time: getGmt3TimeString(nowMs),
    gmt3NowIso: new Date(nowMs).toISOString(),
  };
}
