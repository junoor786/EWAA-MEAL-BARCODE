import crypto from 'node:crypto';
import pg from 'pg';
import type {
  AuditLogRecord,
  PrintRecord,
  RoomRecord,
  ScanLogRecord,
  SpecialBarcodeRecord,
} from '../src/lib/types';
import type { EwaaDatabase, StoredUser } from './store';

const { Pool } = pg;

export interface PostgresMetaSnapshot {
  version: number;
  sessionSecret: string;
  specialSeq: number;
  revokedUsers: Record<string, number>;
  revokedTokens: Record<string, number>;
}

export interface PostgresLoadedSnapshot {
  meta: PostgresMetaSnapshot;
  db: EwaaDatabase;
}

const DB_SECTIONS = ['rooms', 'specialBarcodes', 'printRecords', 'auditLogs', 'scans'] as const;

let pool: pg.Pool | null = null;
let poolConnectionString: string | null = null;
let schemaInitialized = false;

let warnedInvalidConnectionString = false;

function normalizePostgresConnectionString(raw: string): string {
  let s = raw.trim();
  if (!s) return '';

  // Strip accidental "DATABASE_URL=..." / "POSTGRES_URL=..." prefix
  s = s.replace(/^(?:DATABASE_URL|POSTGRES_URL|POSTGRES_PRISMA_URL|POSTGRES_URL_NON_POOLING)\s*=\s*/i, '').trim();
  // Strip accidental "psql " prefix (common when copying from Neon)
  s = s.replace(/^psql\s+/i, '').trim();
  // Strip matching surrounding single or double quotes
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  if (!s) return '';

  // Reject non-PostgreSQL values (placeholders, empty quotes, etc.) so pg-connection-string
  // never falls back to its internal dummy host "base".
  if (!/^postgres(?:ql)?:\/\//i.test(s)) {
    return '';
  }

  try {
    const parsed = new URL(s);
    const host = parsed.hostname.trim().toLowerCase();
    if (!host || host === 'base' || host === 'host' || host.startsWith('[') || host.includes('your-')) {
      return '';
    }
    return s;
  } catch {
    return '';
  }
}

export function getPostgresConnectionString(): string {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
  ];
  for (const val of candidates) {
    if (typeof val !== 'string' || val.trim().length === 0) continue;
    const normalized = normalizePostgresConnectionString(val);
    if (normalized) {
      return normalized;
    }
    if (!warnedInvalidConnectionString) {
      warnedInvalidConnectionString = true;
      console.warn(
        'Ignoring invalid PostgreSQL connection string (expected a valid postgres:// or postgresql:// URL). Falling back to local store.'
      );
    }
  }
  return '';
}

export function isPostgresConfigured(): boolean {
  return getPostgresConnectionString().length > 0;
}

function resolveSslConfig(connectionString: string): boolean | { rejectUnauthorized: boolean } {
  const lower = connectionString.toLowerCase();
  if (
    lower.includes('sslmode=disable') ||
    lower.includes('@localhost') ||
    lower.includes('@127.0.0.1') ||
    lower.includes('@[::1]')
  ) {
    return false;
  }
  if (lower.includes('sslmode=no-verify')) {
    return { rejectUnauthorized: false };
  }
  return { rejectUnauthorized: true };
}

function getPool(): pg.Pool {
  const connectionString = getPostgresConnectionString();
  if (!connectionString) {
    throw new Error('PostgreSQL connection string is not configured.');
  }
  if (!pool || poolConnectionString !== connectionString) {
    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
      ssl: resolveSslConfig(connectionString),
    });
    pool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err);
    });
    poolConnectionString = connectionString;
    schemaInitialized = false;
  }
  return pool;
}

export async function ensurePostgresSchema(): Promise<void> {
  if (schemaInitialized) return;
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS ewaa_meta (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS ewaa_users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS ewaa_state (
        section TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query('COMMIT');
    schemaInitialized = true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw new Error('Failed to initialize database schema.', { cause: err });
  } finally {
    client.release();
  }
}

export async function fetchPostgresVersion(): Promise<number | null> {
  await ensurePostgresSchema();
  const p = getPool();
  try {
    const res = await p.query<{ value: { n?: unknown } }>(
      `SELECT value FROM ewaa_meta WHERE key = $1 LIMIT 1`,
      ['version']
    );
    if (res.rowCount === 0) return null;
    const n = res.rows[0]?.value?.n;
    return typeof n === 'number' && Number.isFinite(n) ? n : 0;
  } catch (err) {
    throw new Error('Failed to check database version.', { cause: err });
  }
}

export async function loadSnapshotFromPostgres(
  buildSeedDb: () => EwaaDatabase
): Promise<PostgresLoadedSnapshot> {
  await ensurePostgresSchema();
  const p = getPool();
  try {
    const [metaRes, usersRes, stateRes] = await Promise.all([
      p.query<{ key: string; value: Record<string, unknown> }>(`SELECT key, value FROM ewaa_meta`),
      p.query<{ id: string; data: StoredUser }>(`SELECT id, data FROM ewaa_users ORDER BY id ASC`),
      p.query<{ section: string; data: unknown }>(`SELECT section, data FROM ewaa_state`),
    ]);

    const metaMap = new Map<string, Record<string, unknown>>();
    for (const row of metaRes.rows) {
      metaMap.set(row.key, row.value || {});
    }

    if (!metaMap.has('version')) {
      const seededDb = buildSeedDb();
      const sessionSecret =
        process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
          ? process.env.SESSION_SECRET
          : crypto.randomBytes(32).toString('hex');
      const initialMeta: PostgresMetaSnapshot = {
        version: 1,
        sessionSecret,
        specialSeq: seededDb.specialSeq,
        revokedUsers: {},
        revokedTokens: {},
      };
      const persistedVersion = await writeSnapshotToPostgres(seededDb, initialMeta, {
        seedOnlyIfMissing: true,
      });
      if (persistedVersion !== initialMeta.version) {
        return loadSnapshotFromPostgres(buildSeedDb);
      }
      return { meta: initialMeta, db: seededDb };
    }

    const versionObj = metaMap.get('version') || {};
    const version = typeof versionObj.n === 'number' && Number.isFinite(versionObj.n) ? versionObj.n : 1;

    const secretObj = metaMap.get('session_secret') || {};
    const storedSecret =
      typeof secretObj.secret === 'string' && secretObj.secret.length >= 16
        ? secretObj.secret
        : crypto.randomBytes(32).toString('hex');

    const seqObj = metaMap.get('special_seq') || {};
    const specialSeq = typeof seqObj.n === 'number' && Number.isFinite(seqObj.n) ? seqObj.n : 1;

    const rawRevokedUsers = (metaMap.get('revoked_users') || {}) as Record<string, unknown>;
    const revokedUsers: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawRevokedUsers)) {
      if (typeof v === 'number' && Number.isFinite(v)) revokedUsers[k] = v;
    }

    const rawRevokedTokens = (metaMap.get('revoked_tokens') || {}) as Record<string, unknown>;
    const now = Date.now();
    const revokedTokens: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawRevokedTokens)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > now) revokedTokens[k] = v;
    }

    const stateMap = new Map<string, unknown>();
    for (const row of stateRes.rows) {
      stateMap.set(row.section, row.data);
    }

    const seedFallback = buildSeedDb();
    const rooms = Array.isArray(stateMap.get('rooms'))
      ? (stateMap.get('rooms') as RoomRecord[])
      : seedFallback.rooms;
    const specialBarcodes = Array.isArray(stateMap.get('specialBarcodes'))
      ? (stateMap.get('specialBarcodes') as SpecialBarcodeRecord[])
      : [];
    const printRecords = Array.isArray(stateMap.get('printRecords'))
      ? (stateMap.get('printRecords') as PrintRecord[])
      : [];
    const auditLogs = Array.isArray(stateMap.get('auditLogs'))
      ? (stateMap.get('auditLogs') as AuditLogRecord[])
      : [];
    const scans = Array.isArray(stateMap.get('scans'))
      ? (stateMap.get('scans') as ScanLogRecord[])
      : [];

    const users: StoredUser[] = usersRes.rows
      .map((row) => row.data)
      .filter((u): u is StoredUser => Boolean(u && typeof u.id === 'string' && typeof u.username === 'string'));

    return {
      meta: {
        version,
        sessionSecret: storedSecret,
        specialSeq,
        revokedUsers,
        revokedTokens,
      },
      db: {
        version: 4,
        users,
        rooms,
        specialBarcodes,
        printRecords,
        auditLogs,
        scans,
        specialSeq,
      },
    };
  } catch (err) {
    throw new Error('Failed to load application data from database.', { cause: err });
  }
}

export async function writeSnapshotToPostgres(
  db: EwaaDatabase,
  meta: Omit<PostgresMetaSnapshot, 'version'> & { version?: number },
  options?: { seedOnlyIfMissing?: boolean }
): Promise<number> {
  await ensurePostgresSchema();
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');

    const lockRes = await client.query<{ value: { n?: unknown } }>(
      `SELECT value FROM ewaa_meta WHERE key = $1 FOR UPDATE`,
      ['version']
    );

    if (options?.seedOnlyIfMissing && lockRes.rowCount && lockRes.rowCount > 0) {
      const existingVersion = lockRes.rows[0]?.value?.n;
      await client.query('COMMIT');
      return typeof existingVersion === 'number' && Number.isFinite(existingVersion)
        ? existingVersion
        : 1;
    }

    const currentVersion =
      lockRes.rowCount && lockRes.rowCount > 0 && typeof lockRes.rows[0]?.value?.n === 'number'
        ? lockRes.rows[0].value.n
        : 0;
    const nextVersion = currentVersion + 1;

    // Sync users table
    const keepIds = db.users.map((u) => u.id);
    if (keepIds.length === 0) {
      await client.query(`DELETE FROM ewaa_users`);
    } else {
      await client.query(`DELETE FROM ewaa_users WHERE NOT (id = ANY($1::text[]))`, [keepIds]);
      for (const user of db.users) {
        await client.query(
          `
            INSERT INTO ewaa_users (id, username, data, updated_at)
            VALUES ($1, $2, $3::jsonb, NOW())
            ON CONFLICT (id)
            DO UPDATE SET username = EXCLUDED.username, data = EXCLUDED.data, updated_at = NOW();
          `,
          [user.id, user.username.toLowerCase(), JSON.stringify(user)]
        );
      }
    }

    // Sync state sections
    const sectionPayloads: Record<(typeof DB_SECTIONS)[number], unknown> = {
      rooms: db.rooms,
      specialBarcodes: db.specialBarcodes,
      printRecords: db.printRecords,
      auditLogs: db.auditLogs,
      scans: db.scans,
    };

    for (const section of DB_SECTIONS) {
      await client.query(
        `
          INSERT INTO ewaa_state (section, data, updated_at)
          VALUES ($1, $2::jsonb, NOW())
          ON CONFLICT (section)
          DO UPDATE SET data = EXCLUDED.data, updated_at = NOW();
        `,
        [section, JSON.stringify(sectionPayloads[section])]
      );
    }

    // Sync meta entries
    const metaEntries: Array<[string, unknown]> = [
      ['session_secret', { secret: meta.sessionSecret }],
      ['special_seq', { n: db.specialSeq }],
      ['revoked_users', meta.revokedUsers],
      ['revoked_tokens', meta.revokedTokens],
      ['version', { n: nextVersion }],
    ];

    for (const [key, value] of metaEntries) {
      await client.query(
        `
          INSERT INTO ewaa_meta (key, value, updated_at)
          VALUES ($1, $2::jsonb, NOW())
          ON CONFLICT (key)
          DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
        `,
        [key, JSON.stringify(value)]
      );
    }

    await client.query('COMMIT');
    return nextVersion;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw new Error('Failed to save application data to database.', { cause: err });
  } finally {
    client.release();
  }
}
