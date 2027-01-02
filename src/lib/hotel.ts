import {
  AuditLogRecord,
  BuffetType,
  DailyGuestSummaryPayload,
  DailySummaryRow,
  EligibleGuestRow,
  EligibleGuestsReportPayload,
  GuestBarcodeEntry,
  HotelConfig,
  HotelId,
  MealSelectionFilter,
  RoomRecord,
  RoomStatus,
  ScanLogRecord,
  ScanResultStatus,
  ShiftDefinition,
  ShiftId,
  ShiftReportMetrics,
  SpecialBarcodeRecord,
  SpecialCategory,
  UserPublic,
  UserRole,
} from './types';

export const GMT3_OFFSET_MS = 3 * 60 * 60 * 1000;
export const MAX_GUESTS_PER_ROOM = 5;
export const AUDIT_RETENTION_DAYS = 20;
export const ROOMS_PER_FLOOR_ROW = 9;

export const COMMON_NATIONALITIES: string[] = [
  'Indonesian',
  'Saudi Arabian',
  'Egyptian',
  'Pakistani',
  'Indian',
  'Malaysian',
  'Turkish',
  'Jordanian',
  'Moroccan',
  'Algerian',
  'Bangladeshi',
  'Uzbek',
  'Kuwaiti',
  'Emirati',
  'Yemeni',
  'Sudanese',
  'British',
  'Other',
];

export const SHIFTS: ShiftDefinition[] = [
  {
    id: ShiftId.BREAKFAST,
    label: 'Breakfast',
    startHour: 6,
    endHour: 10,
    displayRange: '06:00 – 10:00',
  },
  {
    id: ShiftId.LUNCH,
    label: 'Lunch',
    startHour: 12,
    endHour: 16,
    displayRange: '12:00 – 16:00',
  },
  {
    id: ShiftId.DINNER,
    label: 'Dinner',
    startHour: 19,
    endHour: 24,
    displayRange: '19:00 – 00:00',
  },
  {
    id: ShiftId.IFTAR,
    label: 'Iftar',
    startHour: 17,
    endHour: 20,
    displayRange: '17:00 – 20:00',
  },
  {
    id: ShiftId.SUHOOR,
    label: 'Suhoor',
    startHour: 0,
    endHour: 5,
    displayRange: '00:00 – 05:00',
  },
];

export const REGULAR_SHIFTS: ShiftId[] = [ShiftId.BREAKFAST, ShiftId.LUNCH, ShiftId.DINNER];
export const RAMADAN_SHIFTS: ShiftId[] = [ShiftId.IFTAR, ShiftId.SUHOOR];
export const ALL_SHIFTS: ShiftId[] = [
  ShiftId.BREAKFAST,
  ShiftId.LUNCH,
  ShiftId.DINNER,
  ShiftId.IFTAR,
  ShiftId.SUHOOR,
];

export const HOTEL_CONFIGS: Record<HotelId, HotelConfig> = {
  [HotelId.ROYAL_MAJESTIC]: {
    id: HotelId.ROYAL_MAJESTIC,
    code: 'RM',
    name: 'Royal Majestic Hotel',
    shortName: 'Royal Majestic',
    totalFloors: 8,
    totalRooms: 208,
    lastRoomNumber: 819,
    imagePath: '/assets/aistudio/Restaurant_697cb823.jpeg',
    getRoomsForFloor: (floor: number) => (floor >= 1 && floor <= 7 ? 27 : floor === 8 ? 19 : 0),
  },
  [HotelId.AL_MANARA]: {
    id: HotelId.AL_MANARA,
    code: 'AM',
    name: 'Al Manara Hotel',
    shortName: 'Al Manara',
    totalFloors: 9,
    totalRooms: 162,
    lastRoomNumber: 918,
    imagePath: '/assets/aistudio/Al_Manarah_62a204ac.jpg',
    getRoomsForFloor: (floor: number) => (floor >= 1 && floor <= 9 ? 18 : 0),
  },
};

export const HOTEL_LIST: HotelConfig[] = [
  HOTEL_CONFIGS[HotelId.ROYAL_MAJESTIC],
  HOTEL_CONFIGS[HotelId.AL_MANARA],
];

export function getHotelConfig(hotelId: HotelId): HotelConfig {
  return HOTEL_CONFIGS[hotelId];
}

export function getHotelRoomNumbers(hotelId: HotelId): Array<{ floor: number; roomNumber: number; id: string }> {
  const cfg = HOTEL_CONFIGS[hotelId];
  const rooms: Array<{ floor: number; roomNumber: number; id: string }> = [];
  for (let floor = 1; floor <= cfg.totalFloors; floor++) {
    const count = cfg.getRoomsForFloor(floor);
    for (let idx = 1; idx <= count; idx++) {
      const roomNumber = floor * 100 + idx;
      rooms.push({
        floor,
        roomNumber,
        id: `${cfg.code}-${roomNumber}`,
      });
    }
  }
  return rooms;
}

export function getSpecialCategoryLabel(category: SpecialCategory): string {
  switch (category) {
    case SpecialCategory.OUTSIDE_GUEST:
      return 'Outside Guest';
    case SpecialCategory.GROUP_LEADER:
      return 'Group Leader';
    case SpecialCategory.PREBOOK:
      return 'Pre-book';
  }
}

export function getSpecialCategoryCode(category: SpecialCategory): '999' | '998' | '997' {
  switch (category) {
    case SpecialCategory.OUTSIDE_GUEST:
      return '999';
    case SpecialCategory.GROUP_LEADER:
      return '998';
    case SpecialCategory.PREBOOK:
      return '997';
  }
}

export function getShiftLabel(shift: ShiftId | 'OFF_SHIFT' | null): string {
  if (!shift || shift === 'OFF_SHIFT') return 'Off-Shift';
  return SHIFTS.find((s) => s.id === shift)?.label ?? shift;
}

export function toGmt3ClockDate(referenceUtcMs: number = Date.now()): Date {
  return new Date(referenceUtcMs + GMT3_OFFSET_MS);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getGmt3DateKey(referenceUtcMs: number = Date.now()): string {
  const d = toGmt3ClockDate(referenceUtcMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function getGmt3TimeString(referenceUtcMs: number = Date.now()): string {
  const d = toGmt3ClockDate(referenceUtcMs);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
}

export function getGmt3Hour(referenceUtcMs: number = Date.now()): number {
  const d = toGmt3ClockDate(referenceUtcMs);
  return d.getUTCHours();
}

export const AUTO_CHECKOUT_HOUR_GMT3 = 15;

export function isStayExpiredAfter1500(endDate: string, referenceUtcMs: number = Date.now()): boolean {
  if (!endDate || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return false;
  const today = getGmt3DateKey(referenceUtcMs);
  if (endDate < today) return true;
  if (endDate === today && getGmt3Hour(referenceUtcMs) >= AUTO_CHECKOUT_HOUR_GMT3) return true;
  return false;
}

/**
 * Date-scoped meal eligibility rule (arrival after lunch, departure after lunch):
 * - Same-day stay/pass (startDate === endDate): keep assigned shifts.
 * - Start / check-in date: Dinner (and Iftar during Ramadan) only.
 * - Middle stay dates: all assigned shifts.
 * - End / check-out date: Breakfast, Lunch (and Suhoor during Ramadan) only.
 */
export function getDateAllowedShifts(
  baseShifts: ShiftId[],
  startDate: string,
  endDate: string,
  targetDate: string
): ShiftId[] {
  if (!startDate || !endDate || targetDate < startDate || targetDate > endDate) {
    return [];
  }
  const ordered = ALL_SHIFTS.filter((s) => baseShifts.includes(s));
  if (startDate === endDate) {
    return ordered;
  }
  if (targetDate === startDate) {
    return ordered.filter((s) => s === ShiftId.DINNER || s === ShiftId.IFTAR);
  }
  if (targetDate === endDate) {
    return ordered.filter((s) => s === ShiftId.BREAKFAST || s === ShiftId.LUNCH || s === ShiftId.SUHOOR);
  }
  return ordered;
}

export function formatDdMmYy(dateKey: string): string {
  const match = dateKey.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey.replace(/[^0-9]/g, '').slice(0, 6);
  const [, yyyy, mm, dd] = match;
  return `${dd}${mm}${yyyy.slice(2)}`;
}

export function formatMmDdYy(dateKey: string): string {
  const match = dateKey.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey.replace(/[^0-9]/g, '').slice(0, 6);
  const [, yyyy, mm, dd] = match;
  return `${mm}${dd}${yyyy.slice(2)}`;
}

export function formatGmt3DisplayDate(dateKey: string): string {
  return formatDdMmYy(dateKey);
}

export function formatGmt3FullClock(referenceUtcMs: number = Date.now()): string {
  const d = toGmt3ClockDate(referenceUtcMs);
  const dateKey = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return `${formatDdMmYy(dateKey)} · ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} GMT+3`;
}

export function getActiveShift(referenceUtcMs: number = Date.now()): ShiftId | null {
  const hour = getGmt3Hour(referenceUtcMs);
  for (const shift of SHIFTS) {
    if (hour >= shift.startHour && hour < shift.endHour) {
      return shift.id;
    }
  }
  return null;
}

export function getShiftStatusForDate(
  shift: ShiftDefinition,
  reportDate: string,
  referenceUtcMs: number = Date.now()
): 'UPCOMING' | 'LIVE' | 'COMPLETED' {
  const today = getGmt3DateKey(referenceUtcMs);
  if (reportDate > today) return 'UPCOMING';
  if (reportDate < today) return 'COMPLETED';
  const hour = getGmt3Hour(referenceUtcMs);
  if (hour < shift.startHour) return 'UPCOMING';
  if (hour >= shift.endHour) return 'COMPLETED';
  return 'LIVE';
}

export function sanitizeReservationToken(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

/**
 * Generates barcode serial in exact format:
 *   roomnumber-guestnumber-checkoutdate(ddmmyy)
 * Example: 101-1-301226
 */
export function buildGuestBarcodeSerial(params: {
  roomNumber: number | string;
  checkOutDate: string; // YYYY-MM-DD
  guestNumber: number; // 1..5 for rooms
}): string {
  const ddmmyy = formatDdMmYy(params.checkOutDate);
  const gNum = Math.max(Math.trunc(params.guestNumber), 1);
  return `${params.roomNumber}-${gNum}-${ddmmyy}`;
}

export function getGuestAllowedShifts(entry: GuestBarcodeEntry, fallbackShifts: ShiftId[]): ShiftId[] {
  if (entry.allowedShifts && entry.allowedShifts.length > 0) {
    return entry.allowedShifts;
  }
  return fallbackShifts.length > 0 ? fallbackShifts : [...REGULAR_SHIFTS];
}

export function getUniqueShiftUnion(entries: GuestBarcodeEntry[], fallbackShifts: ShiftId[] = ALL_SHIFTS): ShiftId[] {
  const set = new Set<ShiftId>();
  for (const entry of entries) {
    for (const shift of getGuestAllowedShifts(entry, fallbackShifts)) {
      set.add(shift);
    }
  }
  return ALL_SHIFTS.filter((s) => set.has(s));
}

export function isHybridGuestMeals(entries: GuestBarcodeEntry[], fallbackShifts: ShiftId[] = ALL_SHIFTS): boolean {
  if (entries.length <= 1) return false;
  const firstKey = ALL_SHIFTS.filter((s) => getGuestAllowedShifts(entries[0], fallbackShifts).includes(s)).join(',');
  for (let i = 1; i < entries.length; i++) {
    const key = ALL_SHIFTS.filter((s) => getGuestAllowedShifts(entries[i], fallbackShifts).includes(s)).join(',');
    if (key !== firstKey) return true;
  }
  return false;
}

export function formatHybridMealSummary(entries: GuestBarcodeEntry[], fallbackShifts: ShiftId[] = ALL_SHIFTS): string {
  if (entries.length === 0) return fallbackShifts.map((s) => getShiftLabel(s)).join(', ');
  if (!isHybridGuestMeals(entries, fallbackShifts)) {
    return ALL_SHIFTS
      .filter((s) => getGuestAllowedShifts(entries[0], fallbackShifts).includes(s))
      .map((s) => getShiftLabel(s))
      .join(' / ');
  }
  const groups = new Map<string, { label: string; guests: number[] }>();
  for (const e of entries) {
    const ordered = ALL_SHIFTS.filter((s) => getGuestAllowedShifts(e, fallbackShifts).includes(s));
    const key = ordered.join(',');
    const label = ordered.map((s) => getShiftLabel(s)).join('/');
    const existing = groups.get(key);
    if (existing) existing.guests.push(e.guestNumber);
    else groups.set(key, { label, guests: [e.guestNumber] });
  }
  return Array.from(groups.values())
    .map((g) => `G${g.guests.join(',G')}: ${g.label}`)
    .join(' · ');
}

export function generateRoomGuestBarcodes(params: {
  roomNumber: number;
  checkOutDate: string;
  paxCount: number;
  defaultShifts?: ShiftId[];
  guestMeals?: ShiftId[][];
}): GuestBarcodeEntry[] {
  const count = Math.min(Math.max(Math.trunc(params.paxCount), 1), MAX_GUESTS_PER_ROOM);
  const fallback = params.defaultShifts && params.defaultShifts.length > 0 ? params.defaultShifts : [...REGULAR_SHIFTS];
  const list: GuestBarcodeEntry[] = [];
  for (let guestNumber = 1; guestNumber <= count; guestNumber++) {
    const rawPerGuest = params.guestMeals?.[guestNumber - 1];
    const allowedShifts =
      rawPerGuest && rawPerGuest.length > 0
        ? ALL_SHIFTS.filter((s) => rawPerGuest.includes(s))
        : ALL_SHIFTS.filter((s) => fallback.includes(s));
    list.push({
      guestNumber,
      serial: buildGuestBarcodeSerial({
        roomNumber: params.roomNumber,
        checkOutDate: params.checkOutDate,
        guestNumber,
      }),
      allowedShifts: allowedShifts.length > 0 ? allowedShifts : [...REGULAR_SHIFTS],
    });
  }
  return list;
}

/**
 * Generates special barcode serials using fixed numeric prefixes:
 *   999 = Outside Guest, 998 = Group Leader, 997 = Prebook
 * Format: {999|998|997}-{guestNumber}-{ddmmyy}
 */
export function generateSpecialGuestBarcodes(params: {
  category: SpecialCategory;
  validUntil: string;
  paxCount: number;
  startGuestNumber?: number;
  defaultShifts?: ShiftId[];
}): GuestBarcodeEntry[] {
  const catCode = getSpecialCategoryCode(params.category);
  const ddmmyy = formatDdMmYy(params.validUntil);
  const count = Math.min(Math.max(Math.trunc(params.paxCount), 1), 200);
  const startNum = Math.max(Math.trunc(params.startGuestNumber ?? 1), 1);
  const shifts = params.defaultShifts && params.defaultShifts.length > 0 ? [...params.defaultShifts] : undefined;
  const list: GuestBarcodeEntry[] = [];
  for (let idx = 0; idx < count; idx++) {
    const guestNumber = startNum + idx;
    list.push({
      guestNumber,
      serial: `${catCode}-${guestNumber}-${ddmmyy}`,
      ...(shifts ? { allowedShifts: shifts } : {}),
    });
  }
  return list;
}

// ---------- RBAC Permission Helpers ----------

export function isProtectedAdminUsername(_username: string): boolean {
  return false;
}

export function canDeleteUser(
  target: Pick<UserPublic, 'username' | 'isSystemProtected'>,
  actorId: string,
  targetId: string
): { allowed: boolean; reason?: string } {
  if (target.isSystemProtected || isProtectedAdminUsername(target.username)) {
    return { allowed: false, reason: 'The primary admin user is permanently protected and cannot be deleted.' };
  }
  if (actorId === targetId) {
    return { allowed: false, reason: 'You cannot delete your own active account.' };
  }
  return { allowed: true };
}

export function canAccessHotel(user: Pick<UserPublic, 'role' | 'hotelIds'>, hotelId: HotelId): boolean {
  if (user.role === UserRole.SUPERADMIN) return true;
  return user.hotelIds.includes(hotelId);
}

export function canManageUsers(user: Pick<UserPublic, 'role'>): boolean {
  return user.role === UserRole.SUPERADMIN;
}

export function canManageRooms(user: Pick<UserPublic, 'role'>): boolean {
  return user.role === UserRole.SUPERADMIN || user.role === UserRole.ADMIN;
}

export function canManageSpecialBarcodes(user: Pick<UserPublic, 'role'>): boolean {
  return user.role === UserRole.SUPERADMIN || user.role === UserRole.ADMIN;
}

export function canManagePrintRecords(user: Pick<UserPublic, 'role'>): boolean {
  return user.role === UserRole.SUPERADMIN || user.role === UserRole.ADMIN;
}

export function canViewAuditLogs(user: Pick<UserPublic, 'role'>): boolean {
  return user.role === UserRole.SUPERADMIN || user.role === UserRole.ADMIN;
}

// ---------- Pure Barcode Verification Logic ----------

export interface ScanEvaluationInput {
  barcodeSerial: string;
  rooms: RoomRecord[];
  specialBarcodes: SpecialBarcodeRecord[];
  existingScans: ScanLogRecord[];
  scannerUser: Pick<UserPublic, 'role' | 'hotelIds' | 'username' | 'fullName'>;
  selectedShift: ShiftId | 'AUTO';
  referenceUtcMs?: number;
  selectedHotelId?: HotelId | 'ALL';
}

export interface ScanEvaluationResult {
  result: ScanResultStatus;
  reason: string;
  hotelId: HotelId;
  sourceType: 'ROOM' | 'SPECIAL' | 'UNKNOWN';
  sourceCategory: string;
  roomNumber: number | null;
  guestNumber: number | null;
  reservationCode: string;
  nationality: string;
  buffetType: BuffetType | null;
  paxCount: number;
  shift: ShiftId | 'OFF_SHIFT';
  gmt3Date: string;
  gmt3Time: string;
}

export function evaluateBarcodeScan(input: ScanEvaluationInput): ScanEvaluationResult {
  const normalizedSerial = input.barcodeSerial.trim().toUpperCase();
  const refMs = input.referenceUtcMs ?? Date.now();
  const gmt3Date = getGmt3DateKey(refMs);
  const gmt3Time = getGmt3TimeString(refMs);
  const liveShift = getActiveShift(refMs);
  const activeShift: ShiftId | 'OFF_SHIFT' =
    input.selectedShift === 'AUTO' ? (liveShift ?? 'OFF_SHIFT') : input.selectedShift;

  const fallbackHotel: HotelId =
    input.selectedHotelId && input.selectedHotelId !== 'ALL'
      ? input.selectedHotelId
      : input.scannerUser.hotelIds[0] ?? HotelId.ROYAL_MAJESTIC;

  const baseUnknown = (reason: string, extra?: Partial<ScanEvaluationResult>): ScanEvaluationResult => ({
    result: ScanResultStatus.DENIED,
    reason,
    hotelId: fallbackHotel,
    sourceType: 'UNKNOWN',
    sourceCategory: 'Unrecognized',
    roomNumber: null,
    guestNumber: null,
    reservationCode: '',
    nationality: '',
    buffetType: null,
    paxCount: 0,
    shift: activeShift,
    gmt3Date,
    gmt3Time,
    ...extra,
  });

  if (!normalizedSerial) {
    return baseUnknown('Illegal barcode: empty input.');
  }

  // 1. Match individual guest barcode in checked-in rooms
  let matchedRoom: RoomRecord | undefined;
  let matchedGuestNumber: number | null = null;

  for (const room of input.rooms) {
    const entries = room.guestBarcodes ?? [];
    const hit = entries.find((g) => g.serial.toUpperCase() === normalizedSerial);
    if (hit) {
      matchedRoom = room;
      matchedGuestNumber = hit.guestNumber;
      break;
    }
    if (room.barcodeSerial && room.barcodeSerial.toUpperCase() === normalizedSerial) {
      matchedRoom = room;
      matchedGuestNumber = 1;
      break;
    }
  }

  if (matchedRoom) {
    // Disambiguate when two hotels could theoretically have identical room+res+date+guest serials
    // Prefer matching selectedHotelId or user's permitted hotel if multiple exist
    const allRoomMatches: Array<{ room: RoomRecord; guestNumber: number }> = [];
    for (const room of input.rooms) {
      const hit = (room.guestBarcodes ?? []).find((g) => g.serial.toUpperCase() === normalizedSerial);
      if (hit) allRoomMatches.push({ room, guestNumber: hit.guestNumber });
    }
    if (allRoomMatches.length > 1) {
      const preferred = allRoomMatches.find((m) =>
        input.selectedHotelId && input.selectedHotelId !== 'ALL'
          ? m.room.hotelId === input.selectedHotelId
          : canAccessHotel(input.scannerUser, m.room.hotelId)
      );
      if (preferred) {
        matchedRoom = preferred.room;
        matchedGuestNumber = preferred.guestNumber;
      }
    }

    const baseRoomMeta = {
      hotelId: matchedRoom.hotelId,
      sourceType: 'ROOM' as const,
      sourceCategory: `Room ${matchedRoom.roomNumber} · G${matchedGuestNumber ?? 1}`,
      roomNumber: matchedRoom.roomNumber,
      guestNumber: matchedGuestNumber ?? 1,
      reservationCode: matchedRoom.reservationCode,
      nationality: matchedRoom.nationality || '',
      buffetType: matchedRoom.buffetType,
      paxCount: 1, // Individual barcode represents 1 guest
    };

    if (!canAccessHotel(input.scannerUser, matchedRoom.hotelId)) {
      return baseUnknown(
        `Rejected: Barcode belongs to ${HOTEL_CONFIGS[matchedRoom.hotelId].name}. Account not assigned to this hotel.`,
        baseRoomMeta
      );
    }

    if (input.selectedHotelId && input.selectedHotelId !== 'ALL' && matchedRoom.hotelId !== input.selectedHotelId) {
      return baseUnknown(
        `Rejected: Wrong hotel desk — pass belongs to ${HOTEL_CONFIGS[matchedRoom.hotelId].name}.`,
        baseRoomMeta
      );
    }

    if (matchedRoom.status !== RoomStatus.CHECKED_IN) {
      return baseUnknown(
        `Rejected: Room ${matchedRoom.roomNumber} is currently ${
          matchedRoom.status === RoomStatus.CHECKED_OUT ? 'checked out' : 'vacant'
        }.`,
        baseRoomMeta
      );
    }

    if (gmt3Date < matchedRoom.checkInDate || gmt3Date > matchedRoom.checkOutDate) {
      return baseUnknown(
        `Rejected: Stay dates (${formatDdMmYy(matchedRoom.checkInDate)} to ${formatDdMmYy(
          matchedRoom.checkOutDate
        )}) do not cover today (${formatDdMmYy(gmt3Date)} GMT+3).`,
        baseRoomMeta
      );
    }

    if (activeShift === 'OFF_SHIFT') {
      return baseUnknown(
        'Rejected: Restaurant is outside dining shift hours (Breakfast 06–10, Lunch 12–16, Iftar 17–20, Dinner 19–00, Suhoor 00–05 GMT+3). Select a manual shift to scan anytime.',
        { ...baseRoomMeta, shift: 'OFF_SHIFT' }
      );
    }

    if (isStayExpiredAfter1500(matchedRoom.checkOutDate, refMs)) {
      return baseUnknown(
        `Rejected: Stay ended on ${formatDdMmYy(matchedRoom.checkOutDate)} (auto-release after 15:00 GMT+3).`,
        baseRoomMeta
      );
    }

    const matchedGuestEntry = (matchedRoom.guestBarcodes ?? []).find(
      (g) => g.serial.toUpperCase() === normalizedSerial
    );
    const baseGuestShifts = matchedGuestEntry
      ? getGuestAllowedShifts(matchedGuestEntry, matchedRoom.allowedShifts)
      : matchedRoom.allowedShifts;
    const guestAllowedShifts = getDateAllowedShifts(
      baseGuestShifts,
      matchedRoom.checkInDate,
      matchedRoom.checkOutDate,
      gmt3Date
    );

    if (!guestAllowedShifts.includes(activeShift)) {
      const ruleHint =
        matchedRoom.checkInDate < matchedRoom.checkOutDate && gmt3Date === matchedRoom.checkInDate
          ? 'check-in day starts at Iftar/Dinner'
          : matchedRoom.checkInDate < matchedRoom.checkOutDate && gmt3Date === matchedRoom.checkOutDate
          ? 'check-out day ends after Lunch (Suhoor/Breakfast/Lunch only)'
          : `eligible: ${guestAllowedShifts.map((s) => getShiftLabel(s)).join(', ') || 'none'}`;
      return baseUnknown(
        `Rejected: Room ${matchedRoom.roomNumber} Guest ${matchedGuestNumber ?? 1} is not eligible for ${getShiftLabel(
          activeShift
        )} shift (${ruleHint}).`,
        baseRoomMeta
      );
    }

    const duplicate = input.existingScans.find(
      (s) =>
        s.barcodeSerial.toUpperCase() === normalizedSerial &&
        s.hotelId === matchedRoom!.hotelId &&
        s.gmt3Date === gmt3Date &&
        s.shift === activeShift &&
        s.result === ScanResultStatus.APPROVED
    );
    if (duplicate) {
      return {
        ...baseRoomMeta,
        result: ScanResultStatus.DUPLICATE,
        reason: `Rejected (Duplicate): Guest ${matchedGuestNumber ?? 1} of Room ${
          matchedRoom.roomNumber
        } already entered ${getShiftLabel(activeShift)} at ${duplicate.gmt3Time} GMT+3.`,
        shift: activeShift,
        gmt3Date,
        gmt3Time,
      };
    }

    return {
      ...baseRoomMeta,
      result: ScanResultStatus.APPROVED,
      reason: `Entry approved · Room ${matchedRoom.roomNumber} Guest ${matchedGuestNumber ?? 1}/${
        matchedRoom.paxCount
      } · ${matchedRoom.buffetType} Buffet · ${matchedRoom.nationality || 'Guest'}`,
      shift: activeShift,
      gmt3Date,
      gmt3Time,
    };
  }

  // 2. Match Special Barcodes (Outside Guest, Group Leader, Pre-book)
  let matchedSpecial: SpecialBarcodeRecord | undefined;
  let matchedSpecialGuestNum: number | null = null;

  for (const sp of input.specialBarcodes) {
    const hit = (sp.guestBarcodes ?? []).find((g) => g.serial.toUpperCase() === normalizedSerial);
    if (hit) {
      matchedSpecial = sp;
      matchedSpecialGuestNum = hit.guestNumber;
      break;
    }
    if (sp.barcodeSerial.toUpperCase() === normalizedSerial) {
      matchedSpecial = sp;
      matchedSpecialGuestNum = 1;
      break;
    }
  }

  if (matchedSpecial) {
    const catLabel = getSpecialCategoryLabel(matchedSpecial.category);
    const baseSpecialMeta = {
      hotelId: matchedSpecial.hotelId,
      sourceType: 'SPECIAL' as const,
      sourceCategory: `${catLabel} · G${matchedSpecialGuestNum ?? 1}`,
      roomNumber: null,
      guestNumber: matchedSpecialGuestNum ?? 1,
      reservationCode: matchedSpecial.reservationCode,
      nationality: matchedSpecial.nationality || '',
      buffetType: matchedSpecial.buffetType,
      paxCount: 1,
    };

    if (!canAccessHotel(input.scannerUser, matchedSpecial.hotelId)) {
      return baseUnknown(
        `Rejected: Pass belongs to ${HOTEL_CONFIGS[matchedSpecial.hotelId].name}. Account not assigned to this hotel.`,
        baseSpecialMeta
      );
    }

    if (input.selectedHotelId && input.selectedHotelId !== 'ALL' && matchedSpecial.hotelId !== input.selectedHotelId) {
      return baseUnknown(
        `Rejected: Wrong hotel desk — pass belongs to ${HOTEL_CONFIGS[matchedSpecial.hotelId].name}.`,
        baseSpecialMeta
      );
    }

    if (!matchedSpecial.isActive) {
      return baseUnknown(`Rejected: ${catLabel} barcode has been revoked or deactivated.`, baseSpecialMeta);
    }

    if (gmt3Date < matchedSpecial.validFrom || gmt3Date > matchedSpecial.validUntil) {
      return baseUnknown(
        `Rejected: Pass expired or not yet valid (${formatDdMmYy(matchedSpecial.validFrom)} to ${formatDdMmYy(
          matchedSpecial.validUntil
        )}).`,
        baseSpecialMeta
      );
    }

    if (activeShift === 'OFF_SHIFT') {
      return baseUnknown(
        'Rejected: Restaurant is outside dining shift hours (Breakfast 06–10, Lunch 12–16, Iftar 17–20, Dinner 19–00, Suhoor 00–05 GMT+3). Select a manual shift to scan anytime.',
        { ...baseSpecialMeta, shift: 'OFF_SHIFT' }
      );
    }

    if (isStayExpiredAfter1500(matchedSpecial.validUntil, refMs)) {
      return baseUnknown(
        `Rejected: Pass ended on ${formatDdMmYy(matchedSpecial.validUntil)} (auto-expired after 15:00 GMT+3).`,
        baseSpecialMeta
      );
    }

    const matchedSpecialEntry = (matchedSpecial.guestBarcodes ?? []).find(
      (g) => g.serial.toUpperCase() === normalizedSerial
    );
    const baseSpecialShifts = matchedSpecialEntry
      ? getGuestAllowedShifts(matchedSpecialEntry, matchedSpecial.allowedShifts)
      : matchedSpecial.allowedShifts;
    const specialAllowedShifts = getDateAllowedShifts(
      baseSpecialShifts,
      matchedSpecial.validFrom,
      matchedSpecial.validUntil,
      gmt3Date
    );

    if (!specialAllowedShifts.includes(activeShift)) {
      const ruleHint =
        matchedSpecial.validFrom < matchedSpecial.validUntil && gmt3Date === matchedSpecial.validFrom
          ? 'start date begins at Iftar/Dinner'
          : matchedSpecial.validFrom < matchedSpecial.validUntil && gmt3Date === matchedSpecial.validUntil
          ? 'end date ends after Lunch (Suhoor/Breakfast/Lunch only)'
          : `eligible: ${specialAllowedShifts.map((s) => getShiftLabel(s)).join(', ') || 'none'}`;
      return baseUnknown(
        `Rejected: ${catLabel} pass is not valid for ${getShiftLabel(activeShift)} shift (${ruleHint}).`,
        baseSpecialMeta
      );
    }

    const duplicate = input.existingScans.find(
      (s) =>
        s.barcodeSerial.toUpperCase() === normalizedSerial &&
        s.hotelId === matchedSpecial!.hotelId &&
        s.gmt3Date === gmt3Date &&
        s.shift === activeShift &&
        s.result === ScanResultStatus.APPROVED
    );
    if (duplicate) {
      return {
        ...baseSpecialMeta,
        result: ScanResultStatus.DUPLICATE,
        reason: `Rejected (Duplicate): ${catLabel} Guest ${matchedSpecialGuestNum ?? 1} already entered ${getShiftLabel(
          activeShift
        )} at ${duplicate.gmt3Time} GMT+3.`,
        shift: activeShift,
        gmt3Date,
        gmt3Time,
      };
    }

    return {
      ...baseSpecialMeta,
      result: ScanResultStatus.APPROVED,
      reason: `Entry approved · ${catLabel} Guest ${matchedSpecialGuestNum ?? 1}/${
        matchedSpecial.paxCount
      } · ${matchedSpecial.buffetType} Buffet · ${matchedSpecial.nationality || 'Guest'}`,
      shift: activeShift,
      gmt3Date,
      gmt3Time,
    };
  }

  return baseUnknown(
    `Illegal barcode "${normalizedSerial}": not found, deleted, or invalidated. Do not allow entry.`
  );
}

// ---------- Shiftwise Eligible vs Served Calculator ----------

export function computeShiftReportBreakdown(params: {
  reportDate: string;
  rooms: RoomRecord[];
  specialBarcodes: SpecialBarcodeRecord[];
  scans: ScanLogRecord[];
  referenceUtcMs?: number;
}): ShiftReportMetrics[] {
  const refMs = params.referenceUtcMs ?? Date.now();

  return SHIFTS.map((shift) => {
    const status = getShiftStatusForDate(shift, params.reportDate, refMs);
    let eligibleIndonesian = 0;
    let eligibleArabic = 0;

    for (const r of params.rooms) {
      if (
        r.status === RoomStatus.CHECKED_IN &&
        r.checkInDate &&
        r.checkOutDate &&
        params.reportDate >= r.checkInDate &&
        params.reportDate <= r.checkOutDate
      ) {
        const entries = r.guestBarcodes ?? [];
        const eligiblePaxForShift =
          entries.length > 0
            ? entries.filter((g) =>
                getDateAllowedShifts(
                  getGuestAllowedShifts(g, r.allowedShifts),
                  r.checkInDate,
                  r.checkOutDate,
                  params.reportDate
                ).includes(shift.id)
              ).length
            : getDateAllowedShifts(r.allowedShifts, r.checkInDate, r.checkOutDate, params.reportDate).includes(shift.id)
            ? r.paxCount
            : 0;
        if (eligiblePaxForShift > 0) {
          if (r.buffetType === BuffetType.INDONESIAN) eligibleIndonesian += eligiblePaxForShift;
          else eligibleArabic += eligiblePaxForShift;
        }
      }
    }

    for (const sp of params.specialBarcodes) {
      if (
        sp.isActive &&
        params.reportDate >= sp.validFrom &&
        params.reportDate <= sp.validUntil
      ) {
        const entries = sp.guestBarcodes ?? [];
        const eligiblePaxForShift =
          entries.length > 0
            ? entries.filter((g) =>
                getDateAllowedShifts(
                  getGuestAllowedShifts(g, sp.allowedShifts),
                  sp.validFrom,
                  sp.validUntil,
                  params.reportDate
                ).includes(shift.id)
              ).length
            : getDateAllowedShifts(sp.allowedShifts, sp.validFrom, sp.validUntil, params.reportDate).includes(shift.id)
            ? sp.paxCount
            : 0;
        if (eligiblePaxForShift > 0) {
          if (sp.buffetType === BuffetType.INDONESIAN) eligibleIndonesian += eligiblePaxForShift;
          else eligibleArabic += eligiblePaxForShift;
        }
      }
    }

    const shiftScans = params.scans.filter((s) => s.gmt3Date === params.reportDate && s.shift === shift.id);
    const approved = shiftScans.filter((s) => s.result === ScanResultStatus.APPROVED);

    const servedIndonesian = approved
      .filter((s) => s.buffetType === BuffetType.INDONESIAN)
      .reduce((sum, s) => sum + s.paxCount, 0);
    const servedArabic = approved
      .filter((s) => s.buffetType === BuffetType.ARABIC)
      .reduce((sum, s) => sum + s.paxCount, 0);

    const eligibleGuests = eligibleIndonesian + eligibleArabic;
    const servedGuests = servedIndonesian + servedArabic;

    return {
      shift: shift.id,
      label: shift.label,
      displayRange: shift.displayRange,
      status,
      eligibleGuests,
      servedGuests,
      remainingGuests: Math.max(eligibleGuests - servedGuests, 0),
      eligibleIndonesian,
      servedIndonesian,
      eligibleArabic,
      servedArabic,
      duplicateScans: shiftScans.filter((s) => s.result === ScanResultStatus.DUPLICATE).length,
      rejectedScans: shiftScans.filter((s) => s.result === ScanResultStatus.DENIED).length,
    };
  });
}

// ---------- Floor Layout, Audit Retention & Report Calculators ----------

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getDateRangeKeys(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const keys: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 180) {
    keys.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
    guard += 1;
  }
  return keys;
}

/**
 * Splits a floor's ordered rooms into horizontal rows of `rowSize` (default 9).
 * - Royal Majestic (27 on F1–F7, 19 on F8): 3 rows per floor (101–109, 110–118, 119–127; F8: 801–809, 810–818, 819)
 * - Al Manara (18 on F1–F9): 2 rows per floor (101–109, 110–118)
 */
export function getFloorRowChunks<T>(items: T[], rowSize = ROOMS_PER_FLOOR_ROW): T[][] {
  const size = Math.max(1, Math.trunc(rowSize));
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

/**
 * Retains audit trail entries for at least `retentionDays` (default 20 days).
 * Entries strictly older than the GMT+3 cutoff date are pruned.
 */
export function pruneAuditLogsByRetention(
  logs: AuditLogRecord[],
  referenceUtcMs: number = Date.now(),
  retentionDays = AUDIT_RETENTION_DAYS
): AuditLogRecord[] {
  const today = getGmt3DateKey(referenceUtcMs);
  const cutoffDate = addDaysToDateKey(today, -Math.max(retentionDays, 1));
  return logs.filter((entry) => {
    if (entry.gmt3Date && /^\d{4}-\d{2}-\d{2}$/.test(entry.gmt3Date)) {
      return entry.gmt3Date >= cutoffDate;
    }
    const ts = Date.parse(entry.createdAtIso);
    if (Number.isNaN(ts)) return true;
    return getGmt3DateKey(ts) >= cutoffDate;
  });
}

export function computeEligibleGuestsReport(params: {
  reportDate: string;
  mealFilter: MealSelectionFilter;
  rooms: RoomRecord[];
  specialBarcodes: SpecialBarcodeRecord[];
  buffetFilter?: 'ALL' | BuffetType;
  sourceFilter?: 'ALL' | 'ROOM' | 'SPECIAL';
}): EligibleGuestsReportPayload {
  const { reportDate, mealFilter, rooms, specialBarcodes } = params;
  const buffetFilter = params.buffetFilter ?? 'ALL';
  const sourceFilter = params.sourceFilter ?? 'ALL';
  const rows: EligibleGuestRow[] = [];

  let breakfastGuests = 0;
  let lunchGuests = 0;
  let dinnerGuests = 0;
  let iftarGuests = 0;
  let suhoorGuests = 0;

  if (sourceFilter === 'ALL' || sourceFilter === 'ROOM') {
    const activeRooms = rooms
      .filter((r) => {
        if (r.status !== RoomStatus.CHECKED_IN) return false;
        if (!r.checkInDate || !r.checkOutDate) return false;
        if (reportDate < r.checkInDate || reportDate > r.checkOutDate) return false;
        if (buffetFilter !== 'ALL' && r.buffetType !== buffetFilter) return false;
        return true;
      })
      .slice()
      .sort((a, b) => a.hotelId.localeCompare(b.hotelId) || a.roomNumber - b.roomNumber);

    for (const r of activeRooms) {
      const entries = r.guestBarcodes ?? [];
      if (entries.length > 0) {
        const dateScopedEntries = entries.map((g) => ({
          entry: g,
          effectiveShifts: getDateAllowedShifts(
            getGuestAllowedShifts(g, r.allowedShifts),
            r.checkInDate,
            r.checkOutDate,
            reportDate
          ),
        }));
        const matchingScoped = dateScopedEntries.filter((x) =>
          mealFilter === 'ALL' ? x.effectiveShifts.length > 0 : x.effectiveShifts.includes(mealFilter)
        );
        if (matchingScoped.length === 0) continue;
        for (const item of matchingScoped) {
          if (item.effectiveShifts.includes(ShiftId.BREAKFAST)) breakfastGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.LUNCH)) lunchGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.DINNER)) dinnerGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.IFTAR)) iftarGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.SUHOOR)) suhoorGuests += 1;
        }
        const effectiveEntries = matchingScoped.map((x) => ({
          ...x.entry,
          allowedShifts: x.effectiveShifts,
        }));
        const unionShifts = getUniqueShiftUnion(effectiveEntries, []);
        rows.push({
          id: `elig-room-${r.id}`,
          hotelId: r.hotelId,
          hotelName: HOTEL_CONFIGS[r.hotelId].name,
          sourceType: 'ROOM',
          label: `Room ${r.roomNumber}`,
          nationality: r.nationality || 'Guest',
          buffetType: r.buffetType,
          paxCount: effectiveEntries.length,
          checkInDate: r.checkInDate,
          checkOutDate: r.checkOutDate,
          allowedShifts: unionShifts,
          mealSummary: formatHybridMealSummary(effectiveEntries, unionShifts),
          isHybrid: isHybridGuestMeals(
            dateScopedEntries.filter((x) => x.effectiveShifts.length > 0).map((x) => ({ ...x.entry, allowedShifts: x.effectiveShifts })),
            unionShifts
          ),
          barcodes: effectiveEntries.map((g) => g.serial),
          notes: r.notes || '',
        });
      } else {
        const effectiveShifts = getDateAllowedShifts(r.allowedShifts, r.checkInDate, r.checkOutDate, reportDate);
        if (effectiveShifts.length === 0) continue;
        if (mealFilter !== 'ALL' && !effectiveShifts.includes(mealFilter)) continue;
        if (effectiveShifts.includes(ShiftId.BREAKFAST)) breakfastGuests += r.paxCount;
        if (effectiveShifts.includes(ShiftId.LUNCH)) lunchGuests += r.paxCount;
        if (effectiveShifts.includes(ShiftId.DINNER)) dinnerGuests += r.paxCount;
        if (effectiveShifts.includes(ShiftId.IFTAR)) iftarGuests += r.paxCount;
        if (effectiveShifts.includes(ShiftId.SUHOOR)) suhoorGuests += r.paxCount;
        rows.push({
          id: `elig-room-${r.id}`,
          hotelId: r.hotelId,
          hotelName: HOTEL_CONFIGS[r.hotelId].name,
          sourceType: 'ROOM',
          label: `Room ${r.roomNumber}`,
          nationality: r.nationality || 'Guest',
          buffetType: r.buffetType,
          paxCount: r.paxCount,
          checkInDate: r.checkInDate,
          checkOutDate: r.checkOutDate,
          allowedShifts: effectiveShifts,
          mealSummary: effectiveShifts.map((s) => getShiftLabel(s)).join(' / '),
          isHybrid: false,
          barcodes: [],
          notes: r.notes || '',
        });
      }
    }
  }

  if (sourceFilter === 'ALL' || sourceFilter === 'SPECIAL') {
    const activeSpecials = specialBarcodes
      .filter((sp) => {
        if (!sp.isActive) return false;
        if (reportDate < sp.validFrom || reportDate > sp.validUntil) return false;
        if (buffetFilter !== 'ALL' && sp.buffetType !== buffetFilter) return false;
        return true;
      })
      .slice()
      .sort((a, b) => a.hotelId.localeCompare(b.hotelId) || a.category.localeCompare(b.category));

    for (const sp of activeSpecials) {
      const entries = sp.guestBarcodes ?? [];
      if (entries.length > 0) {
        const dateScopedEntries = entries.map((g) => ({
          entry: g,
          effectiveShifts: getDateAllowedShifts(
            getGuestAllowedShifts(g, sp.allowedShifts),
            sp.validFrom,
            sp.validUntil,
            reportDate
          ),
        }));
        const matchingScoped = dateScopedEntries.filter((x) =>
          mealFilter === 'ALL' ? x.effectiveShifts.length > 0 : x.effectiveShifts.includes(mealFilter)
        );
        if (matchingScoped.length === 0) continue;
        for (const item of matchingScoped) {
          if (item.effectiveShifts.includes(ShiftId.BREAKFAST)) breakfastGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.LUNCH)) lunchGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.DINNER)) dinnerGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.IFTAR)) iftarGuests += 1;
          if (item.effectiveShifts.includes(ShiftId.SUHOOR)) suhoorGuests += 1;
        }
        const effectiveEntries = matchingScoped.map((x) => ({
          ...x.entry,
          allowedShifts: x.effectiveShifts,
        }));
        const unionShifts = getUniqueShiftUnion(effectiveEntries, []);
        rows.push({
          id: `elig-sp-${sp.id}`,
          hotelId: sp.hotelId,
          hotelName: HOTEL_CONFIGS[sp.hotelId].name,
          sourceType: 'SPECIAL',
          label: `${getSpecialCategoryLabel(sp.category)} (${getSpecialCategoryCode(sp.category)})`,
          nationality: sp.nationality || 'Guest',
          buffetType: sp.buffetType,
          paxCount: effectiveEntries.length,
          checkInDate: sp.validFrom,
          checkOutDate: sp.validUntil,
          allowedShifts: unionShifts,
          mealSummary: formatHybridMealSummary(effectiveEntries, unionShifts),
          isHybrid: isHybridGuestMeals(
            dateScopedEntries.filter((x) => x.effectiveShifts.length > 0).map((x) => ({ ...x.entry, allowedShifts: x.effectiveShifts })),
            unionShifts
          ),
          barcodes: effectiveEntries.map((g) => g.serial),
          notes: sp.notes || '',
        });
      } else {
        const effectiveShifts = getDateAllowedShifts(sp.allowedShifts, sp.validFrom, sp.validUntil, reportDate);
        if (effectiveShifts.length === 0) continue;
        if (mealFilter !== 'ALL' && !effectiveShifts.includes(mealFilter)) continue;
        if (effectiveShifts.includes(ShiftId.BREAKFAST)) breakfastGuests += sp.paxCount;
        if (effectiveShifts.includes(ShiftId.LUNCH)) lunchGuests += sp.paxCount;
        if (effectiveShifts.includes(ShiftId.DINNER)) dinnerGuests += sp.paxCount;
        if (effectiveShifts.includes(ShiftId.IFTAR)) iftarGuests += sp.paxCount;
        if (effectiveShifts.includes(ShiftId.SUHOOR)) suhoorGuests += sp.paxCount;
        rows.push({
          id: `elig-sp-${sp.id}`,
          hotelId: sp.hotelId,
          hotelName: HOTEL_CONFIGS[sp.hotelId].name,
          sourceType: 'SPECIAL',
          label: `${getSpecialCategoryLabel(sp.category)} (${getSpecialCategoryCode(sp.category)})`,
          nationality: sp.nationality || 'Guest',
          buffetType: sp.buffetType,
          paxCount: sp.paxCount,
          checkInDate: sp.validFrom,
          checkOutDate: sp.validUntil,
          allowedShifts: effectiveShifts,
          mealSummary: effectiveShifts.map((s) => getShiftLabel(s)).join(' / '),
          isHybrid: false,
          barcodes: [],
          notes: sp.notes || '',
        });
      }
    }
  }

  const roomRows = rows.filter((r) => r.sourceType === 'ROOM');
  const specialRows = rows.filter((r) => r.sourceType === 'SPECIAL');

  const summary = {
    totalRecords: rows.length,
    totalEligibleGuests: rows.reduce((s, r) => s + r.paxCount, 0),
    roomGuests: roomRows.reduce((s, r) => s + r.paxCount, 0),
    specialGuests: specialRows.reduce((s, r) => s + r.paxCount, 0),
    roomCount: roomRows.length,
    specialCount: specialRows.length,
    indonesianGuests: rows.filter((r) => r.buffetType === BuffetType.INDONESIAN).reduce((s, r) => s + r.paxCount, 0),
    arabicGuests: rows.filter((r) => r.buffetType === BuffetType.ARABIC).reduce((s, r) => s + r.paxCount, 0),
    breakfastGuests,
    lunchGuests,
    dinnerGuests,
    iftarGuests,
    suhoorGuests,
  };

  return {
    reportDate,
    mealFilter,
    rows,
    summary,
  };
}

export function computeDailyGuestSummary(params: {
  startDate: string;
  endDate: string;
  rooms: RoomRecord[];
  specialBarcodes: SpecialBarcodeRecord[];
  scans: ScanLogRecord[];
  referenceUtcMs?: number;
}): DailyGuestSummaryPayload {
  const { startDate, endDate, rooms, specialBarcodes, scans } = params;
  const dateKeys = getDateRangeKeys(startDate, endDate);
  const refMs = params.referenceUtcMs ?? Date.now();

  const days: DailySummaryRow[] = dateKeys.map((date) => {
    const activeRooms = rooms.filter(
      (r) => r.status === RoomStatus.CHECKED_IN && r.checkInDate && r.checkOutDate && date >= r.checkInDate && date <= r.checkOutDate
    );
    const activeSpecials = specialBarcodes.filter(
      (sp) => sp.isActive && sp.validFrom && sp.validUntil && date >= sp.validFrom && date <= sp.validUntil
    );

    const eligDay = computeEligibleGuestsReport({
      reportDate: date,
      mealFilter: 'ALL',
      rooms,
      specialBarcodes,
    });

    const roomGuests = eligDay.summary.roomGuests;
    const specialGuests = eligDay.summary.specialGuests;
    const totalEligibleGuests = eligDay.summary.totalEligibleGuests;
    const indonesianEligible = eligDay.summary.indonesianGuests;
    const arabicEligible = eligDay.summary.arabicGuests;

    const shifts = computeShiftReportBreakdown({
      reportDate: date,
      rooms,
      specialBarcodes,
      scans,
      referenceUtcMs: refMs,
    });

    const bf = shifts.find((s) => s.shift === ShiftId.BREAKFAST)!;
    const ln = shifts.find((s) => s.shift === ShiftId.LUNCH)!;
    const dn = shifts.find((s) => s.shift === ShiftId.DINNER)!;
    const ift = shifts.find((s) => s.shift === ShiftId.IFTAR)!;
    const suh = shifts.find((s) => s.shift === ShiftId.SUHOOR)!;

    const dayScans = scans.filter((s) => s.gmt3Date === date);
    const totalMealSlotsEligible =
      bf.eligibleGuests + ln.eligibleGuests + dn.eligibleGuests + ift.eligibleGuests + suh.eligibleGuests;
    const totalServed =
      bf.servedGuests + ln.servedGuests + dn.servedGuests + ift.servedGuests + suh.servedGuests;

    return {
      date,
      displayDate: formatGmt3DisplayDate(date),
      activeRoomsCount: activeRooms.length,
      activeSpecialCount: activeSpecials.length,
      roomGuests,
      specialGuests,
      totalEligibleGuests,
      indonesianEligible,
      arabicEligible,
      breakfastEligible: bf.eligibleGuests,
      breakfastServed: bf.servedGuests,
      lunchEligible: ln.eligibleGuests,
      lunchServed: ln.servedGuests,
      dinnerEligible: dn.eligibleGuests,
      dinnerServed: dn.servedGuests,
      iftarEligible: ift.eligibleGuests,
      iftarServed: ift.servedGuests,
      suhoorEligible: suh.eligibleGuests,
      suhoorServed: suh.servedGuests,
      totalMealSlotsEligible,
      totalServed,
      totalRemaining: Math.max(totalMealSlotsEligible - totalServed, 0),
      duplicateScans: dayScans.filter((s) => s.result === ScanResultStatus.DUPLICATE).length,
      rejectedScans: dayScans.filter((s) => s.result === ScanResultStatus.DENIED).length,
    };
  });

  const totals = {
    totalDays: days.length,
    sumEligibleGuestDays: days.reduce((s, d) => s + d.totalEligibleGuests, 0),
    sumRoomGuestDays: days.reduce((s, d) => s + d.roomGuests, 0),
    sumSpecialGuestDays: days.reduce((s, d) => s + d.specialGuests, 0),
    sumIndonesianEligible: days.reduce((s, d) => s + d.indonesianEligible, 0),
    sumArabicEligible: days.reduce((s, d) => s + d.arabicEligible, 0),
    sumBreakfastEligible: days.reduce((s, d) => s + d.breakfastEligible, 0),
    sumBreakfastServed: days.reduce((s, d) => s + d.breakfastServed, 0),
    sumLunchEligible: days.reduce((s, d) => s + d.lunchEligible, 0),
    sumLunchServed: days.reduce((s, d) => s + d.lunchServed, 0),
    sumDinnerEligible: days.reduce((s, d) => s + d.dinnerEligible, 0),
    sumDinnerServed: days.reduce((s, d) => s + d.dinnerServed, 0),
    sumIftarEligible: days.reduce((s, d) => s + d.iftarEligible, 0),
    sumIftarServed: days.reduce((s, d) => s + d.iftarServed, 0),
    sumSuhoorEligible: days.reduce((s, d) => s + d.suhoorEligible, 0),
    sumSuhoorServed: days.reduce((s, d) => s + d.suhoorServed, 0),
    sumMealSlotsEligible: days.reduce((s, d) => s + d.totalMealSlotsEligible, 0),
    sumServed: days.reduce((s, d) => s + d.totalServed, 0),
    sumRemaining: days.reduce((s, d) => s + d.totalRemaining, 0),
    sumDuplicates: days.reduce((s, d) => s + d.duplicateScans, 0),
    sumRejected: days.reduce((s, d) => s + d.rejectedScans, 0),
  };

  return { startDate, endDate, days, totals };
}
