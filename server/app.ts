import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  buildPrintableStickersHtml,
  escapeHtml,
  PrintableStickerData,
} from '../src/lib/printJob';
import {
  REGULAR_SHIFTS,
  AUDIT_RETENTION_DAYS,
  addDaysToDateKey,
  canAccessHotel,
  canDeleteUser,
  canManagePrintRecords,
  canManageRooms,
  canManageSpecialBarcodes,
  canManageUsers,
  canViewAuditLogs,
  computeDailyGuestSummary,
  computeEligibleGuestsReport,
  computeShiftReportBreakdown,
  evaluateBarcodeScan,
  formatDdMmYy,
  formatHybridMealSummary,
  generateRoomGuestBarcodes,
  generateSpecialGuestBarcodes,
  getActiveShift,
  getGmt3DateKey,
  getGmt3TimeString,
  getGuestAllowedShifts,
  getSpecialCategoryLabel,
  getUniqueShiftUnion,
  HOTEL_CONFIGS,
  isProtectedAdminUsername,
  MAX_GUESTS_PER_ROOM,
  pruneAuditLogsByRetention,
} from '../src/lib/hotel';
import {
  AuditAction,
  BuffetType,
  DashboardSummary,
  HotelId,
  MealSelectionFilter,
  PrintRecord,
  RoomStatus,
  ScanLogRecord,
  ScanResultStatus,
  ShiftId,
  SpecialBarcodeRecord,
  SpecialCategory,
  UserRole,
} from '../src/lib/types';
import {
  appendAuditLog,
  authenticateUser,
  bootstrapAdminAccount,
  createSession,
  ensureStoreReady,
  flushStoreIfDirty,
  getServerClockPayload,
  getSessionUser,
  getStorageMode,
  hashPassword,
  isAdminInitialized,
  isStoreDirty,
  listAllowedPublicUsers,
  loadDb,
  replaceSyncedUsers,
  revokeSession,
  revokeUserSessions,
  runAutoCheckoutExpired,
  saveDb,
  StoredUser,
  toPublicUser,
} from './store';
import { verifyFirebaseOwnerToken } from './firebaseToken';

interface AuthedRequest extends Request {
  user?: StoredUser;
  authToken?: string;
}

const VALID_HOTELS = new Set<string>(Object.values(HotelId));
const VALID_ROLES = new Set<string>(Object.values(UserRole));
const VALID_BUFFETS = new Set<string>(Object.values(BuffetType));
const VALID_SHIFTS = new Set<string>(Object.values(ShiftId));
const VALID_CATEGORIES = new Set<string>(Object.values(SpecialCategory));

function isDateKey(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function sanitizeText(v: unknown, maxLen: number): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, maxLen);
}

function parseShifts(input: unknown): ShiftId[] {
  if (!Array.isArray(input)) return [...REGULAR_SHIFTS];
  const valid = input.filter((s): s is ShiftId => typeof s === 'string' && VALID_SHIFTS.has(s));
  return valid.length > 0 ? Array.from(new Set(valid)) : [...REGULAR_SHIFTS];
}

function parseGuestMeals(input: unknown, fallbackShifts: ShiftId[]): ShiftId[][] | undefined {
  if (!Array.isArray(input) || input.length === 0) return undefined;
  return input.map((entry) => {
    if (!Array.isArray(entry)) return [...fallbackShifts];
    const valid = entry.filter((s): s is ShiftId => typeof s === 'string' && VALID_SHIFTS.has(s));
    return valid.length > 0 ? Array.from(new Set(valid)) : [...fallbackShifts];
  });
}

const SETUP_MODE_USER: StoredUser = {
  id: '__setup__',
  username: 'setup',
  fullName: 'Initial Setup',
  role: UserRole.SUPERADMIN,
  hotelIds: [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA],
  isActive: true,
  isSystemProtected: false,
  createdAt: new Date(0).toISOString(),
  passwordSalt: '',
  passwordHash: '',
};

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header && header.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  const user = getSessionUser(token);
  if (!user) {
    if (!isAdminInitialized()) {
      req.user = SETUP_MODE_USER;
      req.authToken = undefined;
      next();
      return;
    }
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !canManageUsers(req.user)) {
    res.status(403).json({ error: 'Super Admin permission required.' });
    return;
  }
  next();
}

export function createApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  loadDb();

  // Ensure persistent PostgreSQL state is loaded before every /api route and
  // atomically flushed before serverless responses leave the container.
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureStoreReady();
    } catch (err) {
      console.error('Failed to load PostgreSQL state:', err);
      res.status(503).json({
        error: 'Database is temporarily unavailable. Please verify DATABASE_URL and try again.',
      });
      return;
    }

    let flushing = false;
    const origJson = res.json.bind(res);
    const origSend = res.send.bind(res);

    res.json = ((body?: unknown) => {
      if (!flushing && isStoreDirty()) {
        flushing = true;
        void flushStoreIfDirty()
          .then(() => {
            origJson(body);
          })
          .catch((err) => {
            console.error('Failed to commit PostgreSQL changes:', err);
            if (!res.headersSent) {
              res.statusCode = 500;
              origJson({ error: 'Database write failed. Please try again.' });
            }
          });
        return res;
      }
      return origJson(body);
    }) as typeof res.json;

    res.send = ((body?: unknown) => {
      if (!flushing && isStoreDirty()) {
        flushing = true;
        void flushStoreIfDirty()
          .then(() => {
            origSend(body);
          })
          .catch((err) => {
            console.error('Failed to commit PostgreSQL changes:', err);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              origSend(JSON.stringify({ error: 'Database write failed. Please try again.' }));
            }
          });
        return res;
      }
      return origSend(body);
    }) as typeof res.send;

    next();
  });

  // ---------- Auth Routes ----------

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      initialized: isAdminInitialized(),
      storageMode: getStorageMode(),
      clock: getServerClockPayload(),
    });
  });

  app.post('/api/auth/firebase-sync', async (req, res) => {
    try {
      const header = req.headers.authorization;
      const bearerToken = header && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      const idToken = bearerToken || (typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '');
      if (!idToken) {
        res.status(401).json({ error: 'Firebase ID token is required to sync accounts.' });
        return;
      }

      await verifyFirebaseOwnerToken(idToken);

      const rawUsers = req.body?.users;
      if (!Array.isArray(rawUsers) || rawUsers.length > 200) {
        res.status(400).json({ error: 'Invalid users list for sync.' });
        return;
      }

      const validated: StoredUser[] = [];
      const seenUsernames = new Set<string>();
      const seenIds = new Set<string>();

      for (const item of rawUsers) {
        if (!item || typeof item !== 'object') continue;
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        const username = typeof item.username === 'string' ? item.username.trim().toLowerCase() : '';
        const fullName = sanitizeText(item.fullName, 80);
        const role = typeof item.role === 'string' && VALID_ROLES.has(item.role) ? (item.role as UserRole) : null;
        const rawHotels = Array.isArray(item.hotelIds) ? item.hotelIds : [];
        const hotelIds: HotelId[] = Array.from(
          new Set<HotelId>(rawHotels.filter((h: unknown): h is HotelId => typeof h === 'string' && VALID_HOTELS.has(h)))
        );
        const isActive = Boolean(item.isActive);
        const isSystemProtected = Boolean(item.isSystemProtected);
        const passwordAlgo = item.passwordAlgo === 'pbkdf2_sha256' ? 'pbkdf2_sha256' : null;
        const passwordSalt = typeof item.passwordSalt === 'string' ? item.passwordSalt.trim().toLowerCase() : '';
        const passwordHash = typeof item.passwordHash === 'string' ? item.passwordHash.trim().toLowerCase() : '';
        const createdAt =
          typeof item.createdAt === 'string' && item.createdAt.length >= 10 && item.createdAt.length <= 40
            ? item.createdAt
            : new Date().toISOString();

        if (!/^[a-zA-Z0-9_\-]{3,128}$/.test(id) || seenIds.has(id)) continue;
        if (!/^[a-z0-9._\-]{3,40}$/.test(username) || seenUsernames.has(username)) continue;
        if (!fullName || !role || !passwordAlgo) continue;
        if (!/^[a-f0-9]{16,128}$/.test(passwordSalt) || !/^[a-f0-9]{32,256}$/.test(passwordHash)) continue;
        if (role === UserRole.SUPERADMIN && hotelIds.length !== 2) continue;
        if (role === UserRole.ADMIN && hotelIds.length !== 1) continue;
        if (role === UserRole.SCANNER && (hotelIds.length < 1 || hotelIds.length > 2)) continue;

        seenIds.add(id);
        seenUsernames.add(username);
        validated.push({
          id,
          username,
          fullName,
          role: isSystemProtected ? UserRole.SUPERADMIN : role,
          hotelIds,
          isActive: isSystemProtected ? true : isActive,
          isSystemProtected,
          createdAt,
          passwordAlgo,
          passwordSalt,
          passwordHash,
        });
      }

      replaceSyncedUsers(validated);
      res.json({
        initialized: isAdminInitialized(),
        userCount: validated.length,
        clock: getServerClockPayload(),
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Firebase authentication verification failed.',
      });
    }
  });

  app.post('/api/auth/setup', (req, res) => {
    try {
      if (isAdminInitialized()) {
        res.status(409).json({ error: 'Admin account is already created. Please sign in.' });
        return;
      }
      const username = sanitizeText(req.body?.username, 40).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const fullName = sanitizeText(req.body?.fullName, 80) || username || 'Super Admin';
      if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
        res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, ., _, -).' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }
      const admin = bootstrapAdminAccount(username, password, fullName);
      const token = createSession(admin.id);
      res.status(201).json({
        token,
        user: toPublicUser(admin),
        clock: getServerClockPayload(),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Setup failed.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const username = sanitizeText(req.body?.username, 64);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const user = authenticateUser(username, password);
    if (!user) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    const token = createSession(user.id);
    res.json({
      token,
      user: toPublicUser(user),
      clock: getServerClockPayload(),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization;
    const token = header && header.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    revokeSession(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: toPublicUser(req.user!),
      clock: getServerClockPayload(),
    });
  });

  // ---------- Dashboard Route ----------

  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const gmt3Date = getGmt3DateKey(nowMs);
    const gmt3Time = getGmt3TimeString(nowMs);
    const activeShift = getActiveShift(nowMs);

    const allowedHotels = ([HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA] as HotelId[]).filter((hid) =>
      canAccessHotel(user, hid)
    );

    const hotels = allowedHotels.map((hotelId) => {
      const cfg = HOTEL_CONFIGS[hotelId];
      const hRooms = db.rooms.filter((r) => r.hotelId === hotelId);
      const checkedIn = hRooms.filter((r) => r.status === RoomStatus.CHECKED_IN);
      const checkedOut = hRooms.filter((r) => r.status === RoomStatus.CHECKED_OUT);
      const vacant = hRooms.filter((r) => r.status === RoomStatus.VACANT);

      let totalGuestsInHouse = 0;
      let indonesianGuests = 0;
      let arabicGuests = 0;
      for (const r of checkedIn) {
        totalGuestsInHouse += r.paxCount;
        if (r.buffetType === BuffetType.INDONESIAN) indonesianGuests += r.paxCount;
        else arabicGuests += r.paxCount;
      }

      const activeSpecialPasses = db.specialBarcodes
        .filter((b) => b.hotelId === hotelId && b.isActive && gmt3Date >= b.validFrom && gmt3Date <= b.validUntil)
        .reduce((sum, b) => sum + b.paxCount, 0);

      const todayScans = db.scans.filter((s) => s.hotelId === hotelId && s.gmt3Date === gmt3Date);
      const approvedScans = todayScans.filter((s) => s.result === ScanResultStatus.APPROVED);

      const shiftBreakdown: Record<ShiftId, { approved: number; pax: number }> = {
        [ShiftId.BREAKFAST]: { approved: 0, pax: 0 },
        [ShiftId.LUNCH]: { approved: 0, pax: 0 },
        [ShiftId.DINNER]: { approved: 0, pax: 0 },
        [ShiftId.IFTAR]: { approved: 0, pax: 0 },
        [ShiftId.SUHOOR]: { approved: 0, pax: 0 },
      };

      for (const s of approvedScans) {
        if (s.shift !== 'OFF_SHIFT' && shiftBreakdown[s.shift]) {
          shiftBreakdown[s.shift].approved += 1;
          shiftBreakdown[s.shift].pax += s.paxCount;
        }
      }

      return {
        hotelId,
        name: cfg.name,
        totalRooms: cfg.totalRooms,
        checkedInRooms: checkedIn.length,
        checkedOutRooms: checkedOut.length,
        vacantRooms: vacant.length,
        totalGuestsInHouse,
        indonesianGuests,
        arabicGuests,
        activeSpecialPasses,
        approvedScansToday: approvedScans.length,
        approvedPaxToday: approvedScans.reduce((sum, s) => sum + s.paxCount, 0),
        duplicateScansToday: todayScans.filter((s) => s.result === ScanResultStatus.DUPLICATE).length,
        deniedScansToday: todayScans.filter((s) => s.result === ScanResultStatus.DENIED).length,
        shiftBreakdown,
      };
    });

    const recentScans = db.scans
      .filter((s) => canAccessHotel(user, s.hotelId))
      .slice()
      .reverse()
      .slice(0, 12);

    const payload: DashboardSummary = {
      gmt3NowIso: new Date(nowMs).toISOString(),
      gmt3Date,
      gmt3Time,
      activeShift,
      hotels,
      recentScans,
    };
    res.json(payload);
  });

  // ---------- Rooms Routes ----------

  app.get('/api/rooms', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const user = req.user!;
    const hotelIdParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : '';
    const floorParam = typeof req.query.floor === 'string' ? Number(req.query.floor) : NaN;
    const statusParam = typeof req.query.status === 'string' ? req.query.status : '';
    const buffetParam = typeof req.query.buffet === 'string' ? req.query.buffet : '';
    const searchParam = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    if (hotelIdParam && hotelIdParam !== 'ALL') {
      if (!VALID_HOTELS.has(hotelIdParam)) {
        res.status(400).json({ error: 'Invalid hotel ID.' });
        return;
      }
      if (!canAccessHotel(user, hotelIdParam as HotelId)) {
        res.status(403).json({ error: 'Access to this hotel is not permitted for your account.' });
        return;
      }
    }

    const filtered = db.rooms.filter((r) => {
      if (!canAccessHotel(user, r.hotelId)) return false;
      if (hotelIdParam && hotelIdParam !== 'ALL' && r.hotelId !== hotelIdParam) return false;
      if (!Number.isNaN(floorParam) && floorParam > 0 && r.floor !== floorParam) return false;
      if (statusParam && statusParam !== 'ALL' && r.status !== statusParam) return false;
      if (buffetParam && buffetParam !== 'ALL' && r.buffetType !== buffetParam) return false;
      if (searchParam) {
        const serials = (r.guestBarcodes ?? []).map((g) => g.serial).join(' ');
        const hay = `${r.roomNumber} ${r.nationality} ${r.reservationCode} ${serials}`.toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      return true;
    });

    res.json({ rooms: filtered });
  });

  app.post('/api/rooms/:id/checkin', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot modify room check-ins.' });
      return;
    }

    const db = loadDb();
    const room = db.rooms.find((r) => r.id === req.params.id);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (!canAccessHotel(user, room.hotelId)) {
      res.status(403).json({ error: 'You cannot manage rooms for this hotel.' });
      return;
    }

    const today = getGmt3DateKey();
    const nowTime = getGmt3TimeString();
    const nowIso = new Date().toISOString();

    const nationality = sanitizeText(req.body?.nationality, 60);
    const buffetType = typeof req.body?.buffetType === 'string' && VALID_BUFFETS.has(req.body.buffetType)
      ? (req.body.buffetType as BuffetType)
      : BuffetType.ARABIC;
    const paxCount = Number(req.body?.paxCount);
    const checkInDate = isDateKey(req.body?.checkInDate) ? req.body.checkInDate : '';
    const checkOutDate = isDateKey(req.body?.checkOutDate) ? req.body.checkOutDate : '';
    const baseAllowedShifts = parseShifts(req.body?.allowedShifts);
    const guestMeals = parseGuestMeals(req.body?.guestMeals, baseAllowedShifts);
    const notes = sanitizeText(req.body?.notes, 240);

    if (!nationality) {
      res.status(400).json({ error: 'Nationality is required.' });
      return;
    }
    if (!Number.isInteger(paxCount) || paxCount < 1 || paxCount > MAX_GUESTS_PER_ROOM) {
      res.status(400).json({ error: `Number of guests must be between 1 and ${MAX_GUESTS_PER_ROOM}.` });
      return;
    }
    if (!checkInDate || checkInDate < today) {
      res.status(400).json({ error: `Check-in date cannot be older than today (${formatDdMmYy(today)} GMT+3).` });
      return;
    }
    if (!checkOutDate || checkOutDate < checkInDate) {
      res.status(400).json({ error: 'Check-out date must be on or after check-in date.' });
      return;
    }

    const guestBarcodes = generateRoomGuestBarcodes({
      roomNumber: room.roomNumber,
      checkOutDate,
      paxCount,
      defaultShifts: baseAllowedShifts,
      guestMeals,
    });
    const allowedShifts = getUniqueShiftUnion(guestBarcodes, baseAllowedShifts);
    const mealSummary = formatHybridMealSummary(guestBarcodes, allowedShifts);

    // Replace any stale print record linked to this room
    if (room.printRecordId) {
      db.printRecords = db.printRecords.filter((pr) => pr.id !== room.printRecordId);
    }
    const printRecordId = `pr-${room.id}-${Date.now()}`;
    const printRecord: PrintRecord = {
      id: printRecordId,
      hotelId: room.hotelId,
      sourceType: 'ROOM',
      roomId: room.id,
      roomNumber: room.roomNumber,
      specialId: null,
      categoryLabel: `Room ${room.roomNumber}`,
      reservationCode: '',
      nationality,
      buffetType,
      paxCount,
      checkInDate,
      checkOutDate,
      allowedShifts,
      barcodes: guestBarcodes,
      printCount: 0,
      lastPrintedAt: null,
      lastPrintedAtGmt3: null,
      lastPrintedBy: null,
      createdAt: nowIso,
      createdAtGmt3: `${formatDdMmYy(today)} ${nowTime}`,
      createdBy: user.username,
    };

    room.serialVersion = (room.serialVersion || 0) + 1;
    room.status = RoomStatus.CHECKED_IN;
    room.nationality = nationality;
    room.buffetType = buffetType;
    room.paxCount = paxCount;
    room.checkInDate = checkInDate;
    room.checkOutDate = checkOutDate;
    room.reservationCode = '';
    room.guestBarcodes = guestBarcodes;
    room.barcodeSerial = guestBarcodes[0].serial;
    room.printRecordId = printRecordId;
    room.allowedShifts = allowedShifts;
    room.notes = notes;
    room.updatedAt = nowIso;
    room.updatedBy = user.username;

    db.printRecords.unshift(printRecord);
    appendAuditLog(db, {
      action: AuditAction.CHECK_IN,
      hotelId: room.hotelId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      actor: user,
      target: `Room ${room.roomNumber}`,
      details: `Created ${paxCount} barcode(s) [${guestBarcodes[0].serial}..${guestBarcodes[guestBarcodes.length - 1].serial}] · ${buffetType} · ${nationality} · Check-in ${formatDdMmYy(checkInDate)} · Check-out ${formatDdMmYy(checkOutDate)} · Meals: ${mealSummary}${notes ? ` · Notes: ${notes}` : ''}`,
      snapshot: {
        roomNumber: room.roomNumber,
        paxCount,
        buffetType,
        nationality,
        checkInDate: formatDdMmYy(checkInDate),
        checkOutDate: formatDdMmYy(checkOutDate),
        meals: mealSummary,
        barcodes: guestBarcodes.map((b) => b.serial),
        ...(notes ? { notes } : {}),
      },
    });

    saveDb(db);
    res.json({ room, printRecord });
  });

  app.post('/api/rooms/:id/copy', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot copy room data.' });
      return;
    }

    const db = loadDb();
    const source = db.rooms.find((r) => r.id === req.params.id);
    if (!source) {
      res.status(404).json({ error: 'Source room not found.' });
      return;
    }
    if (!canAccessHotel(user, source.hotelId)) {
      res.status(403).json({ error: 'You cannot manage rooms for this hotel.' });
      return;
    }
    if (source.status !== RoomStatus.CHECKED_IN) {
      res.status(400).json({ error: 'Only checked-in rooms can be copied to other rooms.' });
      return;
    }

    const rawTargets = Array.isArray(req.body?.targetRoomNumbers) ? req.body.targetRoomNumbers : [];
    const targetNumbers = Array.from(
      new Set<number>(
        rawTargets
          .map((n: unknown) => Number(n))
          .filter((n: number) => Number.isInteger(n) && n > 0 && n !== source.roomNumber)
      )
    );

    if (targetNumbers.length === 0) {
      res.status(400).json({ error: 'Select at least one valid destination room number.' });
      return;
    }
    if (targetNumbers.length > 50) {
      res.status(400).json({ error: 'You can copy to at most 50 rooms at once.' });
      return;
    }

    const hotelCfg = HOTEL_CONFIGS[source.hotelId];
    const invalidTargets = targetNumbers.filter(
      (num) => !db.rooms.some((r) => r.hotelId === source.hotelId && r.roomNumber === num)
    );
    if (invalidTargets.length > 0) {
      res.status(400).json({
        error: `Room(s) ${invalidTargets.join(', ')} do not exist in ${hotelCfg.name}.`,
      });
      return;
    }

    const overwriteOccupied = Boolean(req.body?.overwrite);
    const occupiedTargets = targetNumbers.filter((num) => {
      const r = db.rooms.find((rm) => rm.hotelId === source.hotelId && rm.roomNumber === num);
      return r?.status === RoomStatus.CHECKED_IN;
    });
    if (occupiedTargets.length > 0 && !overwriteOccupied) {
      res.status(409).json({
        error: `Room(s) ${occupiedTargets.join(', ')} are already checked in. Enable overwrite or pick empty rooms.`,
      });
      return;
    }

    const today = getGmt3DateKey();
    const baseMs = Date.now();
    const copiedRooms: typeof db.rooms = [];
    const createdPrintRecords: PrintRecord[] = [];

    const sourceGuestMeals = source.guestBarcodes.map((g) => getGuestAllowedShifts(g, source.allowedShifts));
    const sourceMealSummary = formatHybridMealSummary(source.guestBarcodes, source.allowedShifts);

    targetNumbers.forEach((num, idx) => {
      const target = db.rooms.find((r) => r.hotelId === source.hotelId && r.roomNumber === num);
      if (!target) return;

      const stampMs = baseMs + idx; // monotonic order so newest copied records stay grouped above old ones
      const nowIso = new Date(stampMs).toISOString();
      const nowTime = getGmt3TimeString(stampMs);
      const guestBarcodes = generateRoomGuestBarcodes({
        roomNumber: target.roomNumber,
        checkOutDate: source.checkOutDate,
        paxCount: source.paxCount,
        defaultShifts: source.allowedShifts,
        guestMeals: sourceGuestMeals,
      });

      if (target.printRecordId) {
        db.printRecords = db.printRecords.filter((pr) => pr.id !== target.printRecordId);
      }

      const printRecordId = `pr-${target.id}-${stampMs}`;
      const printRecord: PrintRecord = {
        id: printRecordId,
        hotelId: target.hotelId,
        sourceType: 'ROOM',
        roomId: target.id,
        roomNumber: target.roomNumber,
        specialId: null,
        categoryLabel: `Room ${target.roomNumber}`,
        reservationCode: '',
        nationality: source.nationality,
        buffetType: source.buffetType,
        paxCount: source.paxCount,
        checkInDate: source.checkInDate,
        checkOutDate: source.checkOutDate,
        allowedShifts: [...source.allowedShifts],
        barcodes: guestBarcodes,
        printCount: 0,
        lastPrintedAt: null,
        lastPrintedAtGmt3: null,
        lastPrintedBy: null,
        createdAt: nowIso,
        createdAtGmt3: `${formatDdMmYy(today)} ${nowTime}`,
        createdBy: user.username,
      };

      target.serialVersion = (target.serialVersion || 0) + 1;
      target.status = RoomStatus.CHECKED_IN;
      target.nationality = source.nationality;
      target.buffetType = source.buffetType;
      target.paxCount = source.paxCount;
      target.checkInDate = source.checkInDate;
      target.checkOutDate = source.checkOutDate;
      target.reservationCode = '';
      target.guestBarcodes = guestBarcodes;
      target.barcodeSerial = guestBarcodes[0].serial;
      target.printRecordId = printRecordId;
      target.allowedShifts = [...source.allowedShifts];
      target.notes = source.notes;
      target.updatedAt = nowIso;
      target.updatedBy = user.username;

      db.printRecords.unshift(printRecord);
      copiedRooms.push(target);
      createdPrintRecords.push(printRecord);
    });

    appendAuditLog(db, {
      action: AuditAction.COPY_ROOM,
      hotelId: source.hotelId,
      roomId: source.id,
      roomNumber: source.roomNumber,
      actor: user,
      target: `Room ${source.roomNumber} → ${copiedRooms.map((r) => r.roomNumber).join(', ')}`,
      details: `Copied ${source.paxCount}pax · ${source.buffetType} · ${source.nationality} · In ${formatDdMmYy(source.checkInDate)} → Out ${formatDdMmYy(source.checkOutDate)} · Meals: ${sourceMealSummary} (${copiedRooms.length} room(s))`,
      snapshot: {
        copiedFrom: source.roomNumber,
        copiedTo: copiedRooms.map((r) => `Room ${r.roomNumber}`),
        paxCount: source.paxCount,
        buffetType: source.buffetType,
        nationality: source.nationality,
        checkInDate: formatDdMmYy(source.checkInDate),
        checkOutDate: formatDdMmYy(source.checkOutDate),
        meals: sourceMealSummary,
        ...(source.notes ? { notes: source.notes } : {}),
      },
    });

    saveDb(db);
    res.status(201).json({ rooms: copiedRooms, printRecords: createdPrintRecords });
  });

  app.post('/api/rooms/:id/checkout', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot modify room check-outs.' });
      return;
    }

    const db = loadDb();
    const room = db.rooms.find((r) => r.id === req.params.id);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (!canAccessHotel(user, room.hotelId)) {
      res.status(403).json({ error: 'You cannot manage rooms for this hotel.' });
      return;
    }

    const oldRes = room.reservationCode;
    const oldPrintId = room.printRecordId;
    if (oldPrintId) {
      db.printRecords = db.printRecords.filter((pr) => pr.id !== oldPrintId);
    }

    const prevNat = room.nationality;
    const prevBuffet = room.buffetType;
    const prevPax = room.paxCount;
    const prevIn = room.checkInDate;
    const prevOut = room.checkOutDate;
    const prevBarcodes = (room.guestBarcodes ?? []).map((b) => b.serial);

    room.status = RoomStatus.VACANT;
    room.nationality = '';
    room.barcodeSerial = null;
    room.guestBarcodes = [];
    room.printRecordId = null;
    room.paxCount = 0;
    room.checkInDate = '';
    room.checkOutDate = '';
    room.reservationCode = '';
    room.notes = '';
    room.updatedAt = new Date().toISOString();
    room.updatedBy = user.username;

    appendAuditLog(db, {
      action: AuditAction.CHECK_OUT,
      hotelId: room.hotelId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      actor: user,
      target: `Room ${room.roomNumber}`,
      details: `Checked out (${prevPax}pax · ${prevBuffet} · ${prevNat || 'Guest'} · ${formatDdMmYy(prevIn)}→${formatDdMmYy(prevOut)}) — barcodes deleted and room reset to empty`,
      snapshot: {
        roomNumber: room.roomNumber,
        paxCount: prevPax,
        buffetType: prevBuffet,
        nationality: prevNat || 'Guest',
        checkInDate: formatDdMmYy(prevIn),
        checkOutDate: formatDdMmYy(prevOut),
        deletedBarcodes: prevBarcodes,
      },
    });

    saveDb(db);
    res.json({ room });
  });

  app.patch('/api/rooms/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot update rooms.' });
      return;
    }

    const db = loadDb();
    const room = db.rooms.find((r) => r.id === req.params.id);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (!canAccessHotel(user, room.hotelId)) {
      res.status(403).json({ error: 'You cannot manage rooms for this hotel.' });
      return;
    }

    const today = getGmt3DateKey();
    const prevSummary = `${room.paxCount}pax · ${room.buffetType} · ${room.nationality} · ${formatDdMmYy(room.checkInDate)}→${formatDdMmYy(room.checkOutDate)}`;

    if (req.body?.nationality !== undefined) {
      const nat = sanitizeText(req.body.nationality, 60);
      if (!nat) {
        res.status(400).json({ error: 'Nationality cannot be empty.' });
        return;
      }
      room.nationality = nat;
    }
    if (typeof req.body?.buffetType === 'string' && VALID_BUFFETS.has(req.body.buffetType)) {
      room.buffetType = req.body.buffetType as BuffetType;
    }
    if (req.body?.paxCount !== undefined) {
      const pax = Number(req.body.paxCount);
      if (!Number.isInteger(pax) || pax < 1 || pax > MAX_GUESTS_PER_ROOM) {
        res.status(400).json({ error: `Guest count must be between 1 and ${MAX_GUESTS_PER_ROOM}.` });
        return;
      }
      room.paxCount = pax;
    }
    if (isDateKey(req.body?.checkInDate)) {
      if (req.body.checkInDate < today && req.body.checkInDate !== room.checkInDate) {
        res.status(400).json({ error: `Check-in date cannot be older than today (${formatDdMmYy(today)} GMT+3).` });
        return;
      }
      room.checkInDate = req.body.checkInDate;
    }
    if (isDateKey(req.body?.checkOutDate)) {
      room.checkOutDate = req.body.checkOutDate;
    }
    if (room.checkInDate && room.checkOutDate && room.checkOutDate < room.checkInDate) {
      res.status(400).json({ error: 'Check-out date cannot be before check-in date.' });
      return;
    }
    const baseAllowedShifts =
      req.body?.allowedShifts !== undefined ? parseShifts(req.body.allowedShifts) : room.allowedShifts;
    const guestMeals = parseGuestMeals(req.body?.guestMeals, baseAllowedShifts);
    if (req.body?.allowedShifts !== undefined) {
      room.allowedShifts = baseAllowedShifts;
    }
    if (req.body?.notes !== undefined) {
      room.notes = sanitizeText(req.body.notes, 240);
    }

    if (room.status === RoomStatus.CHECKED_IN) {
      room.serialVersion = (room.serialVersion || 0) + 1;
      room.reservationCode = '';
      const existingMeals = (room.guestBarcodes ?? []).map((g) => getGuestAllowedShifts(g, baseAllowedShifts));
      room.guestBarcodes = generateRoomGuestBarcodes({
        roomNumber: room.roomNumber,
        checkOutDate: room.checkOutDate || today,
        paxCount: room.paxCount,
        defaultShifts: baseAllowedShifts,
        guestMeals: guestMeals ?? (req.body?.allowedShifts !== undefined ? undefined : existingMeals),
      });
      room.allowedShifts = getUniqueShiftUnion(room.guestBarcodes, baseAllowedShifts);
      room.barcodeSerial = room.guestBarcodes[0].serial;

      // Keep associated Print Record synchronized and bump timestamp so newly updated barcode sits on top
      const pr = db.printRecords.find((p) => p.id === room.printRecordId);
      const nowTime = getGmt3TimeString();
      const nowIso = new Date().toISOString();
      if (pr) {
        pr.reservationCode = '';
        pr.nationality = room.nationality;
        pr.buffetType = room.buffetType;
        pr.paxCount = room.paxCount;
        pr.checkInDate = room.checkInDate;
        pr.checkOutDate = room.checkOutDate;
        pr.allowedShifts = room.allowedShifts;
        pr.barcodes = room.guestBarcodes;
        pr.createdAt = nowIso;
        pr.createdAtGmt3 = `${formatDdMmYy(today)} ${nowTime}`;
      } else {
        const printRecordId = `pr-${room.id}-${Date.now()}`;
        room.printRecordId = printRecordId;
        db.printRecords.unshift({
          id: printRecordId,
          hotelId: room.hotelId,
          sourceType: 'ROOM',
          roomId: room.id,
          roomNumber: room.roomNumber,
          specialId: null,
          categoryLabel: `Room ${room.roomNumber}`,
          reservationCode: '',
          nationality: room.nationality,
          buffetType: room.buffetType,
          paxCount: room.paxCount,
          checkInDate: room.checkInDate,
          checkOutDate: room.checkOutDate,
          allowedShifts: room.allowedShifts,
          barcodes: room.guestBarcodes,
          printCount: 0,
          lastPrintedAt: null,
          lastPrintedAtGmt3: null,
          lastPrintedBy: null,
          createdAt: nowIso,
          createdAtGmt3: `${formatDdMmYy(today)} ${nowTime}`,
          createdBy: user.username,
        });
      }
    }

    room.updatedAt = new Date().toISOString();
    room.updatedBy = user.username;
    const mealSummary = formatHybridMealSummary(room.guestBarcodes, room.allowedShifts);

    appendAuditLog(db, {
      action: AuditAction.EDIT_BARCODE,
      hotelId: room.hotelId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      actor: user,
      target: `Room ${room.roomNumber}`,
      details: `Before: [${prevSummary}] → After: [${room.paxCount}pax · ${room.buffetType} · ${room.nationality} · ${formatDdMmYy(room.checkInDate)}→${formatDdMmYy(room.checkOutDate)} · Meals: ${mealSummary}]`,
      snapshot: {
        roomNumber: room.roomNumber,
        paxCount: room.paxCount,
        buffetType: room.buffetType,
        nationality: room.nationality,
        checkInDate: formatDdMmYy(room.checkInDate),
        checkOutDate: formatDdMmYy(room.checkOutDate),
        meals: mealSummary,
        barcodes: (room.guestBarcodes ?? []).map((b) => b.serial),
        previousSummary: prevSummary,
        ...(room.notes ? { notes: room.notes } : {}),
      },
    });

    saveDb(db);
    res.json({ room });
  });

  // ---------- Special Barcodes Routes ----------

  app.get('/api/special-barcodes', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const user = req.user!;
    const hotelIdParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : '';
    const categoryParam = typeof req.query.category === 'string' ? req.query.category : '';

    if (hotelIdParam && hotelIdParam !== 'ALL' && VALID_HOTELS.has(hotelIdParam)) {
      if (!canAccessHotel(user, hotelIdParam as HotelId)) {
        res.status(403).json({ error: 'Access to this hotel is not permitted.' });
        return;
      }
    }

    const list = db.specialBarcodes
      .filter((b) => {
        if (!canAccessHotel(user, b.hotelId)) return false;
        if (hotelIdParam && hotelIdParam !== 'ALL' && b.hotelId !== hotelIdParam) return false;
        if (categoryParam && categoryParam !== 'ALL' && b.category !== categoryParam) return false;
        return true;
      })
      .slice()
      .reverse();

    res.json({ barcodes: list });
  });

  app.post('/api/special-barcodes', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageSpecialBarcodes(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot generate special barcodes.' });
      return;
    }

    const hotelId = typeof req.body?.hotelId === 'string' && VALID_HOTELS.has(req.body.hotelId)
      ? (req.body.hotelId as HotelId)
      : null;
    if (!hotelId || !canAccessHotel(user, hotelId)) {
      res.status(403).json({ error: 'Please select a valid hotel assigned to your account.' });
      return;
    }

    const category = typeof req.body?.category === 'string' && VALID_CATEGORIES.has(req.body.category)
      ? (req.body.category as SpecialCategory)
      : null;
    if (!category) {
      res.status(400).json({ error: 'Valid pass category is required.' });
      return;
    }

    const today = getGmt3DateKey();
    const nowTime = getGmt3TimeString();
    const nowIso = new Date().toISOString();

    const nationality = sanitizeText(req.body?.nationality, 60);
    const organization = typeof req.body?.organization === 'string' ? sanitizeText(req.body.organization, 120) : '';
    const buffetType = typeof req.body?.buffetType === 'string' && VALID_BUFFETS.has(req.body.buffetType)
      ? (req.body.buffetType as BuffetType)
      : BuffetType.ARABIC;
    const paxCount = Number(req.body?.paxCount);
    const validFrom = isDateKey(req.body?.validFrom) ? req.body.validFrom : '';
    const validUntil = isDateKey(req.body?.validUntil) ? req.body.validUntil : '';

    if (!nationality) {
      res.status(400).json({ error: 'Nationality is required.' });
      return;
    }
    if (!Number.isInteger(paxCount) || paxCount < 1 || paxCount > 200) {
      res.status(400).json({ error: 'Guest count must be between 1 and 200.' });
      return;
    }
    if (!validFrom || validFrom < today) {
      res.status(400).json({ error: `Start date cannot be older than today (${formatDdMmYy(today)} GMT+3).` });
      return;
    }
    if (!validUntil || validUntil < validFrom) {
      res.status(400).json({ error: 'Valid until date cannot be before start date.' });
      return;
    }

    const allowedShifts = parseShifts(req.body?.allowedShifts);
    const notes = sanitizeText(req.body?.notes, 240);

    const db = loadDb();
    const seq = db.specialSeq++;

    // Ensure unique guest numbering for same (hotel, category, checkout date) while strictly keeping 999/998/997-guestNumber-ddmmyy
    const existingMax = db.specialBarcodes
      .filter((sp) => sp.hotelId === hotelId && sp.category === category && sp.validUntil === validUntil)
      .reduce((max, sp) => {
        const localMax = (sp.guestBarcodes ?? []).reduce((m, g) => Math.max(m, g.guestNumber), 0);
        return Math.max(max, localMax);
      }, 0);

    const guestBarcodes = generateSpecialGuestBarcodes({
      category,
      validUntil,
      paxCount,
      startGuestNumber: existingMax + 1,
      defaultShifts: allowedShifts,
    });

    const specialId = `sp-${Date.now()}-${seq}`;
    const printRecordId = `pr-${specialId}`;

    const record: SpecialBarcodeRecord = {
      id: specialId,
      hotelId,
      category,
      reservationCode: '',
      nationality,
      organization,
      buffetType,
      paxCount,
      validFrom,
      validUntil,
      allowedShifts,
      barcodeSerial: guestBarcodes[0].serial,
      guestBarcodes,
      printRecordId,
      isActive: true,
      notes,
      createdAt: nowIso,
      createdBy: user.username,
    };

    const printRecord: PrintRecord = {
      id: printRecordId,
      hotelId,
      sourceType: 'SPECIAL',
      roomId: null,
      roomNumber: null,
      specialId,
      categoryLabel: getSpecialCategoryLabel(category),
      reservationCode: '',
      nationality,
      buffetType,
      paxCount,
      checkInDate: validFrom,
      checkOutDate: validUntil,
      allowedShifts,
      barcodes: guestBarcodes,
      printCount: 0,
      lastPrintedAt: null,
      lastPrintedAtGmt3: null,
      lastPrintedBy: null,
      createdAt: nowIso,
      createdAtGmt3: `${formatDdMmYy(today)} ${nowTime}`,
      createdBy: user.username,
    };

    db.specialBarcodes.push(record);
    db.printRecords.unshift(printRecord);
    appendAuditLog(db, {
      action: AuditAction.CREATE_SPECIAL,
      hotelId,
      actor: user,
      target: getSpecialCategoryLabel(category),
      details: `Created ${paxCount} barcode(s) [${guestBarcodes[0].serial}${
        guestBarcodes.length > 1 ? `..${guestBarcodes[guestBarcodes.length - 1].serial}` : ''
      }] · ${buffetType} · ${nationality}`,
    });

    saveDb(db);
    res.status(201).json({ barcode: record, printRecord });
  });

  app.patch('/api/special-barcodes/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageSpecialBarcodes(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot modify special barcodes.' });
      return;
    }

    const db = loadDb();
    const record = db.specialBarcodes.find((b) => b.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Special barcode not found.' });
      return;
    }
    if (!canAccessHotel(user, record.hotelId)) {
      res.status(403).json({ error: 'You cannot modify barcodes for this hotel.' });
      return;
    }

    if (typeof req.body?.isActive === 'boolean') record.isActive = req.body.isActive;
    if (req.body?.notes !== undefined) record.notes = sanitizeText(req.body.notes, 240);

    appendAuditLog(db, {
      action: AuditAction.EDIT_SPECIAL,
      hotelId: record.hotelId,
      actor: user,
      target: `${getSpecialCategoryLabel(record.category)} · ${record.reservationCode}`,
      details: `Status changed to ${record.isActive ? 'Active' : 'Revoked'}`,
    });

    saveDb(db);
    res.json({ barcode: record });
  });

  app.delete('/api/special-barcodes/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManageSpecialBarcodes(user)) {
      res.status(403).json({ error: 'Scanner accounts cannot delete special barcodes.' });
      return;
    }
    const db = loadDb();
    const idx = db.specialBarcodes.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Special barcode not found.' });
      return;
    }
    const target = db.specialBarcodes[idx];
    if (!canAccessHotel(user, target.hotelId)) {
      res.status(403).json({ error: 'You cannot delete barcodes for this hotel.' });
      return;
    }
    db.specialBarcodes.splice(idx, 1);
    if (target.printRecordId) {
      db.printRecords = db.printRecords.filter((p) => p.id !== target.printRecordId);
    }

    appendAuditLog(db, {
      action: AuditAction.DELETE_SPECIAL,
      hotelId: target.hotelId,
      actor: user,
      target: `${getSpecialCategoryLabel(target.category)} · ${target.reservationCode}`,
      details: `Deleted special barcode pass (${target.paxCount} guest barcode(s))`,
    });

    saveDb(db);
    res.json({ ok: true });
  });

  // ---------- Dedicated Print Records Routes ----------

  app.get('/api/print-records', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: 'Print queue requires Admin or Super Admin access.' });
      return;
    }
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const hotelParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : 'ALL';
    const sourceParam = typeof req.query.sourceType === 'string' ? req.query.sourceType : 'ALL';
    const printedParam = typeof req.query.printed === 'string' ? req.query.printed : 'ALL';
    const searchParam = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    if (hotelParam !== 'ALL' && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam as HotelId)) {
      res.status(403).json({ error: 'Access to this hotel print records is not permitted.' });
      return;
    }

    const records = db.printRecords
      .filter((pr) => {
        if (!canAccessHotel(user, pr.hotelId)) return false;
        if (hotelParam !== 'ALL' && pr.hotelId !== hotelParam) return false;
        if (sourceParam !== 'ALL' && pr.sourceType !== sourceParam) return false;
        if (printedParam === 'PRINTED' && pr.printCount === 0) return false;
        if (printedParam === 'UNPRINTED' && pr.printCount > 0) return false;
        if (searchParam) {
          const serials = pr.barcodes.map((b) => b.serial).join(' ');
          const hay = `${pr.categoryLabel} ${pr.nationality} ${pr.buffetType} ${serials}`.toLowerCase();
          if (!hay.includes(searchParam)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));

    res.json({ records });
  });

  app.post('/api/print-records/mark-printed', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: 'Print action requires Admin or Super Admin access.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one print record.' });
      return;
    }

    const db = loadDb();
    const nowMs = Date.now();
    const stamp = `${formatDdMmYy(getGmt3DateKey(nowMs))} ${getGmt3TimeString(nowMs)}`;
    const nowIso = new Date(nowMs).toISOString();
    const updated: PrintRecord[] = [];
    const targets: string[] = [];

    for (const pr of db.printRecords) {
      if (ids.includes(pr.id) && canAccessHotel(user, pr.hotelId)) {
        pr.printCount += 1;
        pr.lastPrintedAt = nowIso;
        pr.lastPrintedAtGmt3 = stamp;
        pr.lastPrintedBy = user.username;
        updated.push(pr);
        targets.push(`${pr.categoryLabel} (${pr.barcodes.length})`);
      }
    }

    if (updated.length > 0) {
      const totalLabels = updated.reduce((s, p) => s + p.barcodes.length, 0);
      appendAuditLog(db, {
        action: AuditAction.PRINT_BULK,
        hotelId: updated.length === 1 ? updated[0].hotelId : null,
        actor: user,
        target: `${updated.length} record(s) · ${totalLabels} sticker(s)`,
        details: `Bulk printed (75×50mm): ${targets.slice(0, 8).join(', ')}${targets.length > 8 ? '...' : ''}`,
      });
      saveDb(db);
    }

    res.json({ records: updated });
  });

  /**
   * Deleting a print record automatically deletes its barcodes AND resets
   * the associated room check-in back to VACANT (empty) so a new guest can be checked in.
   */
  app.delete('/api/print-records/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: 'Deleting print records requires Admin or Super Admin access.' });
      return;
    }
    const db = loadDb();
    const idx = db.printRecords.findIndex((pr) => pr.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Print record not found.' });
      return;
    }

    const record = db.printRecords[idx];
    if (!canAccessHotel(user, record.hotelId)) {
      res.status(403).json({ error: 'You cannot delete print records for this hotel.' });
      return;
    }

    db.printRecords.splice(idx, 1);

    let resetDescription = '';
    if (record.sourceType === 'ROOM' && record.roomId) {
      const room = db.rooms.find((r) => r.id === record.roomId);
      if (room) {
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
        room.notes = '';
        room.updatedAt = new Date().toISOString();
        room.updatedBy = user.username;
        resetDescription = `Room ${room.roomNumber} automatically reset to EMPTY (VACANT) and ${record.barcodes.length} barcode(s) deleted.`;
      }
    } else if (record.sourceType === 'SPECIAL' && record.specialId) {
      db.specialBarcodes = db.specialBarcodes.filter((sp) => sp.id !== record.specialId);
      resetDescription = `Special barcode batch ${record.categoryLabel} (${record.barcodes.length} barcode(s)) deleted.`;
    }

    appendAuditLog(db, {
      action: AuditAction.DELETE_PRINT_RECORD,
      hotelId: record.hotelId,
      roomId: record.roomId ?? null,
      roomNumber: record.roomNumber ?? null,
      actor: user,
      target: record.categoryLabel,
      details: resetDescription || 'Print record and barcodes deleted.',
      snapshot: {
        paxCount: record.paxCount,
        buffetType: record.buffetType,
        nationality: record.nationality,
        checkInDate: formatDdMmYy(record.checkInDate),
        checkOutDate: formatDdMmYy(record.checkOutDate),
        meals: formatHybridMealSummary(record.barcodes, record.allowedShifts),
        deletedBarcodes: record.barcodes.map((b) => b.serial),
      },
    });

    saveDb(db);
    res.json({ ok: true, message: resetDescription });
  });

  // ---------- Standalone Print Jobs (opens unsandboxed 75mm x 50mm auto-print tab) ----------

  const PRINT_JOB_TTL_MS = 15 * 60 * 1000;
  const MAX_PRINT_JOBS = 200;
  const printJobs = new Map<
    string,
    {
      title: string;
      items: PrintableStickerData[];
      lang: 'en' | 'ar';
      createdAt: number;
      createdBy: string;
    }
  >();

  function prunePrintJobs(nowMs = Date.now()): void {
    for (const [id, entry] of printJobs.entries()) {
      if (nowMs - entry.createdAt > PRINT_JOB_TTL_MS) {
        printJobs.delete(id);
      }
    }
    while (printJobs.size > MAX_PRINT_JOBS) {
      const oldestKey = printJobs.keys().next().value;
      if (!oldestKey) break;
      printJobs.delete(oldestKey);
    }
  }

  app.post('/api/print-jobs', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: 'Only Admin or Super Admin accounts can print barcode labels.' });
      return;
    }

    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 500) {
      res.status(400).json({ error: 'Provide between 1 and 500 barcode labels to print.' });
      return;
    }

    const validated: PrintableStickerData[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: 'Invalid label item format.' });
        return;
      }
      const hotelId = typeof item.hotelId === 'string' && VALID_HOTELS.has(item.hotelId)
        ? (item.hotelId as HotelId)
        : null;
      if (!hotelId || !canAccessHotel(user, hotelId)) {
        res.status(403).json({ error: 'You do not have permission to print labels for this hotel.' });
        return;
      }
      const barcodeSerial = sanitizeText(item.barcodeSerial, 48).replace(/[^\x20-\x7E]/g, '');
      if (!barcodeSerial) {
        res.status(400).json({ error: 'Each label must include a valid barcode serial.' });
        return;
      }
      const buffetType = typeof item.buffetType === 'string' && VALID_BUFFETS.has(item.buffetType)
        ? (item.buffetType as BuffetType)
        : BuffetType.ARABIC;
      const checkInDate = isDateKey(item.checkInDate) ? item.checkInDate : getGmt3DateKey();
      const allowedShifts = parseShifts(item.allowedShifts);
      const guestNumber = Number.isInteger(Number(item.guestNumber)) && Number(item.guestNumber) >= 1
        ? Math.min(999, Number(item.guestNumber))
        : 1;
      const totalGuests = Number.isInteger(Number(item.totalGuests)) && Number(item.totalGuests) >= 1
        ? Math.min(999, Number(item.totalGuests))
        : 1;

      validated.push({
        id: sanitizeText(item.id, 80) || `${i + 1}`,
        hotelId,
        categoryLabel: sanitizeText(item.categoryLabel, 60) || 'Guest',
        guestNumber,
        totalGuests,
        nationality: sanitizeText(item.nationality, 60) || 'Guest',
        buffetType,
        checkInDate,
        allowedShifts,
        barcodeSerial,
      });
    }

    // Printed barcode stickers always stay in English (LTR) regardless of UI language
    const lang: 'en' | 'ar' = 'en';
    const title =
      sanitizeText(req.body?.title, 100) ||
      `Barcode Labels (${validated.length} x 75x50mm)`;
    const nowMs = Date.now();
    prunePrintJobs(nowMs);

    const jobId = crypto.randomBytes(24).toString('base64url');
    printJobs.set(jobId, {
      title,
      items: validated,
      lang,
      createdAt: nowMs,
      createdBy: user.username,
    });

    res.status(201).json({
      jobId,
      printUrl: `/api/print-jobs/${jobId}`,
      expiresInSeconds: Math.floor(PRINT_JOB_TTL_MS / 1000),
    });
  });

  app.get('/api/print-jobs/:jobId', (req, res) => {
    const jobId = typeof req.params.jobId === 'string' ? req.params.jobId : '';
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(jobId)) {
      res.status(404).type('html').send('<!doctype html><title>Not Found</title><body style="font-family:system-ui;padding:32px">Print job not found. Please click Print again from the app.</body>');
      return;
    }

    prunePrintJobs();
    const job = printJobs.get(jobId);
    if (!job) {
      res.status(404).type('html').send(
        `<!doctype html><title>Print Job Expired</title><body style="font-family:system-ui;padding:32px;color:#0F172A"><h2>Print preview expired</h2><p>${escapeHtml(
          'Please return to the EWAA Barcode Program and click Print again.'
        )}</p></body>`
      );
      return;
    }

    const nonce = crypto.randomBytes(16).toString('base64');
    const autoPrint = req.query.auto !== '0';
    const html = buildPrintableStickersHtml(job.items, {
      title: job.title,
      nonce,
      autoPrint,
      lang: job.lang,
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; base-uri 'none'; form-action 'none';`
    );
    res.send(html);
  });

  // ---------- Audit Trail Route ----------

  app.get('/api/audit-logs', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    if (!canViewAuditLogs(user)) {
      res.status(403).json({ error: 'Audit trail requires Admin or Super Admin access.' });
      return;
    }
    const db = loadDb();
    const nowMs = Date.now();
    const pruned = pruneAuditLogsByRetention(db.auditLogs, nowMs, AUDIT_RETENTION_DAYS);
    if (pruned.length !== db.auditLogs.length) {
      db.auditLogs = pruned;
      saveDb(db);
    }

    const actionParam = typeof req.query.action === 'string' ? req.query.action : 'ALL';
    const hotelParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : 'ALL';
    const roomOnlyParam = req.query.roomOnly === 'true';
    const roomNumberParam = typeof req.query.roomNumber === 'string' ? Number(req.query.roomNumber) : NaN;
    const startDateParam = typeof req.query.startDate === 'string' && isDateKey(req.query.startDate) ? req.query.startDate : '';
    const endDateParam = typeof req.query.endDate === 'string' && isDateKey(req.query.endDate) ? req.query.endDate : '';
    const searchParam = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const roomActions = new Set<AuditAction>([
      AuditAction.CHECK_IN,
      AuditAction.EDIT_BARCODE,
      AuditAction.COPY_ROOM,
      AuditAction.CHECK_OUT,
      AuditAction.DELETE_PRINT_RECORD,
      AuditAction.PRINT_BULK,
    ]);

    const logs = db.auditLogs
      .filter((log) => {
        if (log.hotelId && !canAccessHotel(user, log.hotelId)) return false;
        if (hotelParam !== 'ALL' && log.hotelId !== hotelParam) return false;
        if (actionParam !== 'ALL' && log.action !== actionParam) return false;
        if (roomOnlyParam && !roomActions.has(log.action) && !log.roomNumber) return false;
        if (!Number.isNaN(roomNumberParam) && roomNumberParam > 0) {
          const matchesTarget = log.target.includes(`Room ${roomNumberParam}`);
          const matchesField = log.roomNumber === roomNumberParam;
          const copiedList = Array.isArray(log.snapshot?.copiedTo) ? log.snapshot!.copiedTo : [];
          const matchesCopied = copiedList.includes(`Room ${roomNumberParam}`);
          if (!matchesTarget && !matchesField && !matchesCopied) return false;
        }
        if (startDateParam && log.gmt3Date < startDateParam) return false;
        if (endDateParam && log.gmt3Date > endDateParam) return false;
        if (searchParam) {
          const snapStr = log.snapshot ? JSON.stringify(log.snapshot) : '';
          const hay = `${log.actorUsername} ${log.actorName} ${log.target} ${log.details} ${snapStr}`.toLowerCase();
          if (!hay.includes(searchParam)) return false;
        }
        return true;
      })
      .slice()
      .reverse()
      .slice(0, 1500);

    res.json({ logs, retentionDays: AUDIT_RETENTION_DAYS });
  });

  // ---------- Scanner Verification Route ----------

  app.post('/api/scans/verify', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const barcodeSerial = sanitizeText(req.body?.barcodeSerial, 80);
    const shiftParam = typeof req.body?.selectedShift === 'string' ? req.body.selectedShift : 'AUTO';
    const selectedShift: ShiftId | 'AUTO' =
      shiftParam === 'AUTO' || VALID_SHIFTS.has(shiftParam) ? (shiftParam as ShiftId | 'AUTO') : 'AUTO';
    const hotelParam = typeof req.body?.selectedHotelId === 'string' ? req.body.selectedHotelId : 'ALL';
    const selectedHotelId: HotelId | 'ALL' =
      hotelParam === 'ALL' || VALID_HOTELS.has(hotelParam) ? (hotelParam as HotelId | 'ALL') : 'ALL';

    if (selectedHotelId !== 'ALL' && !canAccessHotel(user, selectedHotelId)) {
      res.status(403).json({ error: 'You cannot scan for this hotel.' });
      return;
    }

    const nowMs = Date.now();
    const evaluation = evaluateBarcodeScan({
      barcodeSerial,
      rooms: db.rooms,
      specialBarcodes: db.specialBarcodes,
      existingScans: db.scans,
      scannerUser: user,
      selectedShift,
      selectedHotelId,
      referenceUtcMs: nowMs,
    });

    const logRecord: ScanLogRecord = {
      id: `scan-${nowMs}-${Math.floor(Math.random() * 10000)}`,
      barcodeSerial: barcodeSerial.toUpperCase(),
      hotelId: evaluation.hotelId,
      sourceType: evaluation.sourceType,
      sourceCategory: evaluation.sourceCategory,
      roomNumber: evaluation.roomNumber,
      guestNumber: evaluation.guestNumber,
      reservationCode: evaluation.reservationCode,
      nationality: evaluation.nationality,
      buffetType: evaluation.buffetType,
      paxCount: evaluation.paxCount,
      shift: evaluation.shift,
      gmt3Date: evaluation.gmt3Date,
      gmt3Time: evaluation.gmt3Time,
      scannedAtIso: new Date(nowMs).toISOString(),
      result: evaluation.result,
      reason: evaluation.reason,
      scannedByUsername: user.username,
      scannedByName: user.fullName,
    };

    db.scans.push(logRecord);
    if (db.scans.length > 10000) {
      db.scans = db.scans.slice(-10000);
    }
    saveDb(db);

    res.json({ scan: logRecord, clock: getServerClockPayload() });
  });

  // ---------- Reports Route (Live + Eligible vs Served + Shiftwise Breakdown) ----------

  app.get('/api/reports/scans', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const db = loadDb();
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);

    const dateParam = typeof req.query.date === 'string' && isDateKey(req.query.date)
      ? req.query.date
      : getGmt3DateKey(nowMs);
    const hotelParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : 'ALL';
    const shiftParam = typeof req.query.shift === 'string' ? req.query.shift : 'ALL';
    const buffetParam = typeof req.query.buffet === 'string' ? req.query.buffet : 'ALL';
    const resultParam = typeof req.query.result === 'string' ? req.query.result : 'ALL';
    const sourceParam = typeof req.query.source === 'string' ? req.query.source : 'ALL';
    const searchParam = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    if (hotelParam !== 'ALL' && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam as HotelId)) {
      res.status(403).json({ error: 'Access to this hotel report is not permitted.' });
      return;
    }

    // Scope rooms, specials, and scans to user's permitted hotels (+ selected hotel)
    const scopedRooms = db.rooms.filter(
      (r) => canAccessHotel(user, r.hotelId) && (hotelParam === 'ALL' || r.hotelId === hotelParam)
    );
    const scopedSpecials = db.specialBarcodes.filter(
      (sp) => canAccessHotel(user, sp.hotelId) && (hotelParam === 'ALL' || sp.hotelId === hotelParam)
    );
    const scopedDayScans = db.scans.filter(
      (s) =>
        canAccessHotel(user, s.hotelId) &&
        (hotelParam === 'ALL' || s.hotelId === hotelParam) &&
        s.gmt3Date === dateParam
    );

    const shiftBreakdown = computeShiftReportBreakdown({
      reportDate: dateParam,
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
      scans: scopedDayScans,
      referenceUtcMs: nowMs,
    });

    const filtered = scopedDayScans
      .filter((s) => {
        if (shiftParam !== 'ALL' && s.shift !== shiftParam) return false;
        if (buffetParam !== 'ALL' && s.buffetType !== buffetParam) return false;
        if (resultParam !== 'ALL' && s.result !== resultParam) return false;
        if (sourceParam === 'ROOM' && s.sourceType !== 'ROOM') return false;
        if (sourceParam === 'SPECIAL' && s.sourceType !== 'SPECIAL') return false;
        if (searchParam) {
          const hay = `${s.barcodeSerial} ${s.sourceCategory} ${s.reservationCode} ${s.nationality} ${s.scannedByName}`.toLowerCase();
          if (!hay.includes(searchParam)) return false;
        }
        return true;
      })
      .slice()
      .reverse();

    const approved = filtered.filter((s) => s.result === ScanResultStatus.APPROVED);
    const totalEligibleAllShifts = shiftBreakdown.reduce((sum, m) => sum + m.eligibleGuests, 0);
    const totalServedAllShifts = shiftBreakdown.reduce((sum, m) => sum + m.servedGuests, 0);
    const totalIndonesianEligible = shiftBreakdown.reduce((sum, m) => sum + m.eligibleIndonesian, 0);
    const totalArabicEligible = shiftBreakdown.reduce((sum, m) => sum + m.eligibleArabic, 0);

    // Unique eligible guests on reportDate respecting arrival/departure meal rules
    const eligReport = computeEligibleGuestsReport({
      reportDate: dateParam,
      mealFilter: 'ALL',
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
    });
    const uniqueEligibleGuests = eligReport.summary.totalEligibleGuests;

    const summary = {
      reportDate: dateParam,
      uniqueEligibleGuests,
      totalMealSlotsEligible: totalEligibleAllShifts,
      totalMealSlotsServed: totalServedAllShifts,
      totalMealSlotsRemaining: Math.max(totalEligibleAllShifts - totalServedAllShifts, 0),
      totalScans: filtered.length,
      approvedScans: approved.length,
      approvedPax: approved.reduce((sum, s) => sum + s.paxCount, 0),
      duplicateScans: filtered.filter((s) => s.result === ScanResultStatus.DUPLICATE).length,
      deniedScans: filtered.filter((s) => s.result === ScanResultStatus.DENIED).length,
      indonesianPax: approved
        .filter((s) => s.buffetType === BuffetType.INDONESIAN)
        .reduce((sum, s) => sum + s.paxCount, 0),
      indonesianEligibleSlots: totalIndonesianEligible,
      arabicPax: approved
        .filter((s) => s.buffetType === BuffetType.ARABIC)
        .reduce((sum, s) => sum + s.paxCount, 0),
      arabicEligibleSlots: totalArabicEligible,
    };

    res.json({
      scans: filtered,
      summary,
      shiftBreakdown,
      clock: getServerClockPayload(),
    });
  });

  app.get('/api/reports/eligible-guests', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const db = loadDb();
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const dateParam = typeof req.query.date === 'string' && isDateKey(req.query.date)
      ? req.query.date
      : getGmt3DateKey(nowMs);
    const hotelParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : 'ALL';
    const mealParam = typeof req.query.meal === 'string' ? req.query.meal : 'ALL';
    const buffetParam = typeof req.query.buffet === 'string' ? req.query.buffet : 'ALL';
    const sourceParam = typeof req.query.source === 'string' ? req.query.source : 'ALL';

    if (hotelParam !== 'ALL' && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam as HotelId)) {
      res.status(403).json({ error: 'Access to this hotel report is not permitted.' });
      return;
    }

    const mealFilter: MealSelectionFilter =
      mealParam === 'ALL' || VALID_SHIFTS.has(mealParam) ? (mealParam as MealSelectionFilter) : 'ALL';
    const buffetFilter: 'ALL' | BuffetType =
      buffetParam !== 'ALL' && VALID_BUFFETS.has(buffetParam) ? (buffetParam as BuffetType) : 'ALL';
    const sourceFilter: 'ALL' | 'ROOM' | 'SPECIAL' =
      sourceParam === 'ROOM' || sourceParam === 'SPECIAL' ? sourceParam : 'ALL';

    const scopedRooms = db.rooms.filter(
      (r) => canAccessHotel(user, r.hotelId) && (hotelParam === 'ALL' || r.hotelId === hotelParam)
    );
    const scopedSpecials = db.specialBarcodes.filter(
      (sp) => canAccessHotel(user, sp.hotelId) && (hotelParam === 'ALL' || sp.hotelId === hotelParam)
    );

    const payload = computeEligibleGuestsReport({
      reportDate: dateParam,
      mealFilter,
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
      buffetFilter,
      sourceFilter,
    });

    res.json({ ...payload, clock: getServerClockPayload() });
  });

  app.get('/api/reports/daily-summary', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const db = loadDb();
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const today = getGmt3DateKey(nowMs);
    const startParam = typeof req.query.startDate === 'string' && isDateKey(req.query.startDate)
      ? req.query.startDate
      : addDaysToDateKey(today, -6);
    const endParam = typeof req.query.endDate === 'string' && isDateKey(req.query.endDate)
      ? req.query.endDate
      : addDaysToDateKey(today, 6);
    const hotelParam = typeof req.query.hotelId === 'string' ? req.query.hotelId : 'ALL';

    if (hotelParam !== 'ALL' && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam as HotelId)) {
      res.status(403).json({ error: 'Access to this hotel report is not permitted.' });
      return;
    }
    if (startParam > endParam) {
      res.status(400).json({ error: 'Start date must be on or before end date.' });
      return;
    }

    const scopedRooms = db.rooms.filter(
      (r) => canAccessHotel(user, r.hotelId) && (hotelParam === 'ALL' || r.hotelId === hotelParam)
    );
    const scopedSpecials = db.specialBarcodes.filter(
      (sp) => canAccessHotel(user, sp.hotelId) && (hotelParam === 'ALL' || sp.hotelId === hotelParam)
    );
    const scopedScans = db.scans.filter(
      (s) => canAccessHotel(user, s.hotelId) && (hotelParam === 'ALL' || s.hotelId === hotelParam)
    );

    const payload = computeDailyGuestSummary({
      startDate: startParam,
      endDate: endParam,
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
      scans: scopedScans,
      referenceUtcMs: nowMs,
    });

    res.json({ ...payload, clock: getServerClockPayload() });
  });

  // ---------- User Management Routes (Super Admin Only) ----------

  app.get('/api/users', requireAuth, requireSuperAdmin, (_req, res) => {
    res.json({ users: listAllowedPublicUsers() });
  });

  app.post('/api/users', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
    const isFirstUser = !isAdminInitialized();
    const username = sanitizeText(req.body?.username, 40).toLowerCase();
    const fullName = sanitizeText(req.body?.fullName, 80) || (isFirstUser ? username : '');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole = typeof req.body?.role === 'string' && VALID_ROLES.has(req.body.role)
      ? (req.body.role as UserRole)
      : null;
    const role = isFirstUser ? UserRole.SUPERADMIN : requestedRole;

    if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, ., _, -).' });
      return;
    }
    if (!fullName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (!role) {
      res.status(400).json({ error: 'Valid role is required (superadmin, admin, or scanner).' });
      return;
    }

    const db = loadDb();
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: `Username "${username}" already exists.` });
      return;
    }

    let hotelIds: HotelId[] = [];
    if (role === UserRole.SUPERADMIN) {
      hotelIds = [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA];
    } else if (role === UserRole.ADMIN) {
      const requested = Array.isArray(req.body?.hotelIds) ? req.body.hotelIds : [];
      const valid = requested.filter((h: unknown): h is HotelId => typeof h === 'string' && VALID_HOTELS.has(h));
      if (valid.length !== 1) {
        res.status(400).json({ error: 'Hotel Admin must be assigned to exactly one hotel.' });
        return;
      }
      hotelIds = [valid[0]];
    } else {
      const requested = Array.isArray(req.body?.hotelIds) ? req.body.hotelIds : [];
      const valid = requested.filter((h: unknown): h is HotelId => typeof h === 'string' && VALID_HOTELS.has(h));
      if (valid.length === 0) {
        res.status(400).json({ error: 'Scanner user must be assigned to at least one hotel.' });
        return;
      }
      hotelIds = Array.from(new Set(valid));
    }

    const requestedSalt =
      typeof req.body?.passwordSalt === 'string' && /^[a-fA-F0-9]{16,128}$/.test(req.body.passwordSalt)
        ? req.body.passwordSalt
        : undefined;
    const requestedId =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_\-]{3,128}$/.test(req.body.id)
        ? req.body.id
        : null;
    const requestedCreatedAt =
      typeof req.body?.createdAt === 'string' && req.body.createdAt.length >= 10 && req.body.createdAt.length <= 40
        ? req.body.createdAt
        : null;

    const { algo, salt, hash } = hashPassword(password, requestedSalt);
    const newUser: StoredUser = {
      id: requestedId || (isFirstUser ? `user-root-${Date.now()}` : `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`),
      username,
      fullName,
      role,
      hotelIds,
      isActive: true,
      isSystemProtected: isFirstUser,
      createdAt: requestedCreatedAt || new Date().toISOString(),
      passwordAlgo: algo,
      passwordSalt: salt,
      passwordHash: hash,
    };

    db.users.push(newUser);
    appendAuditLog(db, {
      action: AuditAction.USER_CREATE,
      hotelId: hotelIds.length === 1 ? hotelIds[0] : null,
      actor: isFirstUser ? newUser : req.user!,
      target: `User ${username}`,
      details: isFirstUser
        ? 'Created initial protected Super Admin account'
        : `Created ${role} account (${hotelIds.join(', ')})`,
    });
    saveDb(db);
    res.status(201).json({ user: toPublicUser(newUser), firstUserCreated: isFirstUser });
  });

  app.patch('/api/users/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const isProtected = target.isSystemProtected || isProtectedAdminUsername(target.username);
    if (req.body?.fullName !== undefined) {
      const fn = sanitizeText(req.body.fullName, 80);
      if (fn) target.fullName = fn;
    }
    if (typeof req.body?.isActive === 'boolean') {
      if (isProtected && !req.body.isActive) {
        res.status(403).json({ error: 'The primary admin user cannot be deactivated.' });
        return;
      }
      target.isActive = req.body.isActive;
      if (!target.isActive) revokeUserSessions(target.id);
    }
    if (typeof req.body?.role === 'string' && VALID_ROLES.has(req.body.role)) {
      const newRole = req.body.role as UserRole;
      if (isProtected && newRole !== UserRole.SUPERADMIN) {
        res.status(403).json({ error: 'The primary admin user must remain a Super Admin.' });
        return;
      }
      target.role = newRole;
      if (newRole === UserRole.SUPERADMIN) {
        target.hotelIds = [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA];
      }
    }
    if (Array.isArray(req.body?.hotelIds) && target.role !== UserRole.SUPERADMIN) {
      const valid = req.body.hotelIds.filter((h: unknown): h is HotelId => typeof h === 'string' && VALID_HOTELS.has(h));
      if (target.role === UserRole.ADMIN && valid.length !== 1) {
        res.status(400).json({ error: 'Hotel Admin must be assigned to exactly one hotel.' });
        return;
      }
      if (valid.length === 0) {
        res.status(400).json({ error: 'User must be assigned to at least one hotel.' });
        return;
      }
      target.hotelIds = Array.from(new Set(valid));
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      if (req.body.newPassword.length < 6 || req.body.newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
        return;
      }
      const requestedSalt =
        typeof req.body?.passwordSalt === 'string' && /^[a-fA-F0-9]{16,128}$/.test(req.body.passwordSalt)
          ? req.body.passwordSalt
          : undefined;
      const { algo, salt, hash } = hashPassword(req.body.newPassword, requestedSalt);
      target.passwordAlgo = algo;
      target.passwordSalt = salt;
      target.passwordHash = hash;
      revokeUserSessions(target.id);
    }

    appendAuditLog(db, {
      action: AuditAction.USER_EDIT,
      hotelId: null,
      actor: req.user!,
      target: `User ${target.username}`,
      details: `Updated user account settings / credentials`,
    });
    saveDb(db);
    res.json({ user: toPublicUser(target) });
  });

  app.delete('/api/users/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const target = db.users[idx];
    const check = canDeleteUser(target, req.user!.id, target.id);
    if (!check.allowed) {
      res.status(403).json({ error: check.reason || 'Deletion prohibited.' });
      return;
    }
    db.users.splice(idx, 1);
    revokeUserSessions(target.id);
    appendAuditLog(db, {
      action: AuditAction.USER_DELETE,
      hotelId: null,
      actor: req.user!,
      target: `User ${target.username}`,
      details: `Deleted ${target.role} account`,
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    if (res.headersSent) return;
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error.',
    });
  });

  return app;
}
