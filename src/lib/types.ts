export enum HotelId {
  ROYAL_MAJESTIC = 'ROYAL_MAJESTIC',
  AL_MANARA = 'AL_MANARA',
}

export enum UserRole {
  SUPERADMIN = 'superadmin',
  ADMIN = 'admin',
  SCANNER = 'scanner',
}

export enum BuffetType {
  INDONESIAN = 'Indonesian',
  ARABIC = 'Arabic',
}

export enum ShiftId {
  BREAKFAST = 'BREAKFAST',
  LUNCH = 'LUNCH',
  DINNER = 'DINNER',
  IFTAR = 'IFTAR',
  SUHOOR = 'SUHOOR',
}

export enum RoomStatus {
  CHECKED_IN = 'CHECKED_IN',
  CHECKED_OUT = 'CHECKED_OUT',
  VACANT = 'VACANT',
}

export enum SpecialCategory {
  OUTSIDE_GUEST = 'OUTSIDE_GUEST',
  GROUP_LEADER = 'GROUP_LEADER',
  PREBOOK = 'PREBOOK',
}

export enum ScanResultStatus {
  APPROVED = 'APPROVED',
  DUPLICATE = 'DUPLICATE',
  DENIED = 'DENIED',
}

export enum AuditAction {
  CHECK_IN = 'CHECK_IN',
  EDIT_BARCODE = 'EDIT_BARCODE',
  COPY_ROOM = 'COPY_ROOM',
  CHECK_OUT = 'CHECK_OUT',
  CREATE_SPECIAL = 'CREATE_SPECIAL',
  EDIT_SPECIAL = 'EDIT_SPECIAL',
  DELETE_SPECIAL = 'DELETE_SPECIAL',
  PRINT_BULK = 'PRINT_BULK',
  DELETE_PRINT_RECORD = 'DELETE_PRINT_RECORD',
  USER_CREATE = 'USER_CREATE',
  USER_EDIT = 'USER_EDIT',
  USER_DELETE = 'USER_DELETE',
}

export interface HotelConfig {
  id: HotelId;
  code: 'RM' | 'AM';
  name: string;
  shortName: string;
  totalFloors: number;
  totalRooms: number;
  lastRoomNumber: number;
  imagePath: string;
  getRoomsForFloor: (floor: number) => number;
}

export interface ShiftDefinition {
  id: ShiftId;
  label: string;
  startHour: number;
  endHour: number; // exclusive; 24 means midnight (00:00)
  displayRange: string;
}

export interface UserPublic {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  hotelIds: HotelId[];
  isActive: boolean;
  isSystemProtected: boolean;
  createdAt: string;
}

export interface GuestBarcodeEntry {
  guestNumber: number; // 1..5 for rooms, sequential for special passes
  serial: string; // {roomNumber|999|998|997}-{guestNumber}-{ddmmyy}
  allowedShifts?: ShiftId[]; // Per-guest meal eligibility for hybrid room barcodes
}

export interface RoomRecord {
  id: string; // e.g., "RM-101"
  hotelId: HotelId;
  roomNumber: number; // e.g., 101
  floor: number; // e.g., 1
  status: RoomStatus;
  nationality: string;
  buffetType: BuffetType;
  paxCount: number; // 1..5 when checked in, 0 otherwise
  checkInDate: string; // YYYY-MM-DD (GMT+3)
  checkOutDate: string; // YYYY-MM-DD (GMT+3)
  reservationCode: string;
  barcodeSerial: string | null; // primary guest 1 serial (convenience)
  guestBarcodes: GuestBarcodeEntry[]; // individual serial per guest (1..paxCount)
  printRecordId: string | null;
  serialVersion: number;
  allowedShifts: ShiftId[];
  notes: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SpecialBarcodeRecord {
  id: string;
  hotelId: HotelId;
  category: SpecialCategory;
  reservationCode: string;
  nationality: string;
  organization?: string;
  buffetType: BuffetType;
  paxCount: number;
  validFrom: string; // YYYY-MM-DD (GMT+3)
  validUntil: string; // YYYY-MM-DD (GMT+3)
  allowedShifts: ShiftId[];
  barcodeSerial: string; // primary serial
  guestBarcodes: GuestBarcodeEntry[]; // per-guest barcodes (or single group pass)
  printRecordId: string | null;
  isActive: boolean;
  notes: string;
  createdAt: string;
  createdBy: string;
}

export interface PrintRecord {
  id: string;
  hotelId: HotelId;
  sourceType: 'ROOM' | 'SPECIAL';
  roomId: string | null;
  roomNumber: number | null;
  specialId: string | null;
  categoryLabel: string; // "Room 101" | "Outside Guest" | "Group Leader" | "Pre-book"
  reservationCode: string;
  nationality: string;
  buffetType: BuffetType;
  paxCount: number;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  allowedShifts: ShiftId[];
  barcodes: GuestBarcodeEntry[];
  printCount: number;
  lastPrintedAt: string | null;
  lastPrintedAtGmt3: string | null;
  lastPrintedBy: string | null;
  createdAt: string;
  createdAtGmt3: string;
  createdBy: string;
}

export interface AuditLogRecord {
  id: string;
  action: AuditAction;
  hotelId: HotelId | null;
  roomId?: string | null;
  roomNumber?: number | null;
  actorUsername: string;
  actorName: string;
  actorRole: UserRole;
  target: string;
  details: string;
  snapshot?: Record<string, string | number | string[]>;
  gmt3Date: string;
  gmt3Time: string;
  createdAtIso: string;
}

export interface ScanLogRecord {
  id: string;
  barcodeSerial: string;
  hotelId: HotelId;
  sourceType: 'ROOM' | 'SPECIAL' | 'UNKNOWN';
  sourceCategory: string; // "Room 101" | "Outside Guest" | "Group Leader" | "Pre-book" | "Unrecognized"
  roomNumber: number | null;
  guestNumber: number | null;
  reservationCode: string;
  nationality: string;
  buffetType: BuffetType | null;
  paxCount: number;
  shift: ShiftId | 'OFF_SHIFT';
  gmt3Date: string; // YYYY-MM-DD
  gmt3Time: string; // HH:MM:SS
  scannedAtIso: string;
  result: ScanResultStatus;
  reason: string;
  scannedByUsername: string;
  scannedByName: string;
}

export interface ShiftReportMetrics {
  shift: ShiftId;
  label: string;
  displayRange: string;
  status: 'UPCOMING' | 'LIVE' | 'COMPLETED';
  eligibleGuests: number;
  servedGuests: number;
  remainingGuests: number;
  eligibleIndonesian: number;
  servedIndonesian: number;
  eligibleArabic: number;
  servedArabic: number;
  duplicateScans: number;
  rejectedScans: number;
}

export type MealSelectionFilter = 'ALL' | ShiftId;

export interface EligibleGuestRow {
  id: string;
  hotelId: HotelId;
  hotelName: string;
  sourceType: 'ROOM' | 'SPECIAL';
  label: string; // e.g. "Room 101" or "Outside Guest (999)"
  nationality: string;
  buffetType: BuffetType;
  paxCount: number;
  checkInDate: string;
  checkOutDate: string;
  allowedShifts: ShiftId[];
  mealSummary?: string; // e.g. "G1-G2: Lunch | G3-G4: Dinner" for hybrid rooms
  isHybrid?: boolean;
  barcodes: string[];
  notes: string;
}

export interface EligibleGuestsReportPayload {
  reportDate: string;
  mealFilter: MealSelectionFilter;
  rows: EligibleGuestRow[];
  summary: {
    totalRecords: number;
    totalEligibleGuests: number;
    roomGuests: number;
    specialGuests: number;
    roomCount: number;
    specialCount: number;
    indonesianGuests: number;
    arabicGuests: number;
    breakfastGuests: number;
    lunchGuests: number;
    dinnerGuests: number;
    iftarGuests: number;
    suhoorGuests: number;
  };
}

export interface DailySummaryRow {
  date: string;
  displayDate: string;
  activeRoomsCount: number;
  activeSpecialCount: number;
  roomGuests: number;
  specialGuests: number;
  totalEligibleGuests: number;
  indonesianEligible: number;
  arabicEligible: number;
  breakfastEligible: number;
  breakfastServed: number;
  lunchEligible: number;
  lunchServed: number;
  dinnerEligible: number;
  dinnerServed: number;
  iftarEligible: number;
  iftarServed: number;
  suhoorEligible: number;
  suhoorServed: number;
  totalMealSlotsEligible: number;
  totalServed: number;
  totalRemaining: number;
  duplicateScans: number;
  rejectedScans: number;
}

export interface DailyGuestSummaryPayload {
  startDate: string;
  endDate: string;
  days: DailySummaryRow[];
  totals: {
    totalDays: number;
    sumEligibleGuestDays: number;
    sumRoomGuestDays: number;
    sumSpecialGuestDays: number;
    sumIndonesianEligible: number;
    sumArabicEligible: number;
    sumBreakfastEligible: number;
    sumBreakfastServed: number;
    sumLunchEligible: number;
    sumLunchServed: number;
    sumDinnerEligible: number;
    sumDinnerServed: number;
    sumIftarEligible: number;
    sumIftarServed: number;
    sumSuhoorEligible: number;
    sumSuhoorServed: number;
    sumMealSlotsEligible: number;
    sumServed: number;
    sumRemaining: number;
    sumDuplicates: number;
    sumRejected: number;
  };
}

export interface DashboardSummary {
  gmt3NowIso: string;
  gmt3Date: string;
  gmt3Time: string;
  activeShift: ShiftId | null;
  hotels: Array<{
    hotelId: HotelId;
    name: string;
    totalRooms: number;
    checkedInRooms: number;
    checkedOutRooms: number;
    vacantRooms: number;
    totalGuestsInHouse: number;
    indonesianGuests: number;
    arabicGuests: number;
    activeSpecialPasses: number;
    approvedScansToday: number;
    approvedPaxToday: number;
    duplicateScansToday: number;
    deniedScansToday: number;
    shiftBreakdown: Record<ShiftId, { approved: number; pax: number }>;
  }>;
  recentScans: ScanLogRecord[];
}
