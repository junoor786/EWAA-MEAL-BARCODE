import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_RETENTION_DAYS,
  buildGuestBarcodeSerial,
  canDeleteUser,
  canAccessHotel,
  computeDailyGuestSummary,
  computeEligibleGuestsReport,
  computeShiftReportBreakdown,
  evaluateBarcodeScan,
  formatDdMmYy,
  formatHybridMealSummary,
  generateRoomGuestBarcodes,
  generateSpecialGuestBarcodes,
  getActiveShift,
  getDateAllowedShifts,
  getFloorRowChunks,
  getGmt3DateKey,
  getHotelRoomNumbers,
  HOTEL_CONFIGS,
  isHybridGuestMeals,
  isStayExpiredAfter1500,
  MAX_GUESTS_PER_ROOM,
  pruneAuditLogsByRetention,
} from './hotel';
import { encodeCode128B } from './barcode';
import {
  AuditAction,
  AuditLogRecord,
  BuffetType,
  HotelId,
  RoomRecord,
  RoomStatus,
  ScanLogRecord,
  ScanResultStatus,
  ShiftId,
  SpecialBarcodeRecord,
  SpecialCategory,
  UserRole,
} from './types';

test('Royal Majestic has 208 rooms ending at 819; Al Manara has 162 rooms ending at 918', () => {
  const rm = getHotelRoomNumbers(HotelId.ROYAL_MAJESTIC);
  assert.equal(rm.length, 208);
  assert.equal(HOTEL_CONFIGS[HotelId.ROYAL_MAJESTIC].totalRooms, 208);
  assert.equal(rm[0].roomNumber, 101);
  assert.equal(rm[rm.length - 1].roomNumber, 819);
  for (let f = 1; f <= 7; f++) assert.equal(rm.filter((r) => r.floor === f).length, 27);
  assert.equal(rm.filter((r) => r.floor === 8).length, 19);

  const am = getHotelRoomNumbers(HotelId.AL_MANARA);
  assert.equal(am.length, 162);
  assert.equal(am[0].roomNumber, 101);
  assert.equal(am[am.length - 1].roomNumber, 918);
  for (let f = 1; f <= 9; f++) assert.equal(am.filter((r) => r.floor === f).length, 18);
});

test('Barcode serial follows roomnumber-guestnumber-checkoutdate(ddmmyy) capped at 5 and special codes 999/998/997', () => {
  assert.equal(MAX_GUESTS_PER_ROOM, 5);
  assert.equal(formatDdMmYy('2026-12-30'), '301226');
  assert.equal(
    buildGuestBarcodeSerial({
      roomNumber: 101,
      checkOutDate: '2026-12-30',
      guestNumber: 3,
    }),
    '101-3-301226'
  );

  const generated = generateRoomGuestBarcodes({
    roomNumber: 205,
    checkOutDate: '2027-01-05',
    paxCount: 8, // clamped to max 5
  });
  assert.equal(generated.length, 5);
  assert.deepEqual(
    generated.map((g) => g.serial),
    [
      '205-1-050127',
      '205-2-050127',
      '205-3-050127',
      '205-4-050127',
      '205-5-050127',
    ]
  );

  const outSp = generateSpecialGuestBarcodes({
    category: SpecialCategory.OUTSIDE_GUEST,
    validUntil: '2026-12-28',
    paxCount: 2,
  });
  assert.deepEqual(outSp.map((g) => g.serial), ['999-1-281226', '999-2-281226']);

  const grpSp = generateSpecialGuestBarcodes({
    category: SpecialCategory.GROUP_LEADER,
    validUntil: '2026-12-28',
    paxCount: 2,
    startGuestNumber: 3,
  });
  assert.deepEqual(grpSp.map((g) => g.serial), ['998-3-281226', '998-4-281226']);

  const preSp = generateSpecialGuestBarcodes({
    category: SpecialCategory.PREBOOK,
    validUntil: '2026-12-28',
    paxCount: 1,
  });
  assert.deepEqual(preSp.map((g) => g.serial), ['997-1-281226']);

  assert.equal(HOTEL_CONFIGS[HotelId.ROYAL_MAJESTIC].imagePath, '/assets/aistudio/Restaurant_697cb823.jpeg');
  assert.equal(HOTEL_CONFIGS[HotelId.AL_MANARA].imagePath, '/assets/aistudio/Al_Manarah_62a204ac.jpg');
});

test('GMT+3 shift timing boundaries match Breakfast 06-10, Lunch 12-16, Dinner 19-00', () => {
  const makeGmt3UtcMs = (hourGmt3: number, minute = 0) =>
    Date.UTC(2026, 11, 27, hourGmt3 - 3, minute, 0);

  assert.equal(getActiveShift(makeGmt3UtcMs(5, 59)), null);
  assert.equal(getActiveShift(makeGmt3UtcMs(6, 0)), ShiftId.BREAKFAST);
  assert.equal(getActiveShift(makeGmt3UtcMs(10, 0)), null);
  assert.equal(getActiveShift(makeGmt3UtcMs(12, 0)), ShiftId.LUNCH);
  assert.equal(getActiveShift(makeGmt3UtcMs(16, 0)), null);
  assert.equal(getActiveShift(makeGmt3UtcMs(19, 0)), ShiftId.DINNER);
  assert.equal(getActiveShift(makeGmt3UtcMs(23, 59)), ShiftId.DINNER);
  assert.equal(getGmt3DateKey(Date.UTC(2026, 11, 26, 22, 0, 0)), '2026-12-27');
});

test('Code 128B encoder encodes new room serial format cleanly', () => {
  const encoded = encodeCode128B('101-1-301226');
  assert.equal(encoded.values[0], 104);
  assert.equal(encoded.values[encoded.values.length - 1], 106);
  assert.equal(encoded.totalModules, 20 + (encoded.text.length + 2) * 11 + 13);
});

test('Individual guest barcode validation approves guest 1 & 2 separately, blocks duplicate, rejects illegal serial', () => {
  // Use middle stay day 2026-12-28 (07:30 GMT+3) so Breakfast & Dinner are both eligible under arrival/departure rules
  const breakfastUtcMs = Date.UTC(2026, 11, 28, 4, 30, 0); // 07:30 GMT+3
  const guestBarcodes = generateRoomGuestBarcodes({
    roomNumber: 205,
    checkOutDate: '2026-12-30',
    paxCount: 3,
    defaultShifts: [ShiftId.BREAKFAST, ShiftId.DINNER],
  });

  const room: RoomRecord = {
    id: 'RM-205',
    hotelId: HotelId.ROYAL_MAJESTIC,
    roomNumber: 205,
    floor: 2,
    status: RoomStatus.CHECKED_IN,
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 3,
    checkInDate: '2026-12-27',
    checkOutDate: '2026-12-30',
    reservationCode: '2612205',
    barcodeSerial: guestBarcodes[0].serial,
    guestBarcodes,
    printRecordId: 'pr-1',
    serialVersion: 1,
    allowedShifts: [ShiftId.BREAKFAST, ShiftId.DINNER],
    notes: '',
    updatedAt: '2026-12-27T04:00:00Z',
    updatedBy: 'admin',
  };

  const scanner = {
    role: UserRole.SCANNER,
    hotelIds: [HotelId.ROYAL_MAJESTIC],
    username: 'scan_rm',
    fullName: 'Majestic Host',
  };

  // Guest 1 approved (paxCount = 1 served)
  const g1 = evaluateBarcodeScan({
    barcodeSerial: '205-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: breakfastUtcMs,
  });
  assert.equal(g1.result, ScanResultStatus.APPROVED);
  assert.equal(g1.guestNumber, 1);
  assert.equal(g1.paxCount, 1);
  assert.equal(g1.nationality, 'Indonesian');

  // Guest 2 still approved even after Guest 1 scanned
  const g1Log: ScanLogRecord = {
    id: 's1',
    barcodeSerial: '205-1-301226',
    hotelId: HotelId.ROYAL_MAJESTIC,
    sourceType: 'ROOM',
    sourceCategory: 'Room 205 · G1',
    roomNumber: 205,
    guestNumber: 1,
    reservationCode: '',
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 1,
    shift: ShiftId.BREAKFAST,
    gmt3Date: '2026-12-28',
    gmt3Time: '07:20:00',
    scannedAtIso: new Date(breakfastUtcMs).toISOString(),
    result: ScanResultStatus.APPROVED,
    reason: 'ok',
    scannedByUsername: 'scan_rm',
    scannedByName: 'Majestic Host',
  };

  const g2 = evaluateBarcodeScan({
    barcodeSerial: '205-2-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [g1Log],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: breakfastUtcMs,
  });
  assert.equal(g2.result, ScanResultStatus.APPROVED);
  assert.equal(g2.guestNumber, 2);

  // Guest 1 duplicate rejected
  const g1Dup = evaluateBarcodeScan({
    barcodeSerial: '205-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [g1Log],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: breakfastUtcMs,
  });
  assert.equal(g1Dup.result, ScanResultStatus.DUPLICATE);

  // Illegal barcode rejected
  const illegal = evaluateBarcodeScan({
    barcodeSerial: '999-99-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [g1Log],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: breakfastUtcMs,
  });
  assert.equal(illegal.result, ScanResultStatus.DENIED);
  assert.match(illegal.reason, /Illegal barcode/i);

  // Shiftwise breakdown report on middle stay day: eligible=3 on Breakfast, served=1, remaining=2; Lunch=0; Dinner=3
  const metrics = computeShiftReportBreakdown({
    reportDate: '2026-12-28',
    rooms: [room],
    specialBarcodes: [],
    scans: [g1Log],
    referenceUtcMs: breakfastUtcMs,
  });
  const bf = metrics.find((m) => m.shift === ShiftId.BREAKFAST)!;
  const ln = metrics.find((m) => m.shift === ShiftId.LUNCH)!;
  const dn = metrics.find((m) => m.shift === ShiftId.DINNER)!;
  assert.equal(bf.status, 'LIVE');
  assert.equal(bf.eligibleGuests, 3);
  assert.equal(bf.servedGuests, 1);
  assert.equal(bf.remainingGuests, 2);
  assert.equal(ln.status, 'UPCOMING');
  assert.equal(ln.eligibleGuests, 0);
  assert.equal(dn.status, 'UPCOMING');
  assert.equal(dn.eligibleGuests, 3);
});

test('Special barcode per-guest validation and admin undeletability', () => {
  // Middle stay day 2026-12-28 so Breakfast is eligible under arrival/departure rule
  const breakfastUtcMs = Date.UTC(2026, 11, 28, 4, 30, 0);
  const specialBarcodes = generateSpecialGuestBarcodes({
    category: SpecialCategory.GROUP_LEADER,
    validUntil: '2026-12-30',
    paxCount: 2,
  });
  const special: SpecialBarcodeRecord = {
    id: 'sp1',
    hotelId: HotelId.AL_MANARA,
    category: SpecialCategory.GROUP_LEADER,
    reservationCode: 'GL10',
    nationality: 'Saudi Arabian',
    organization: 'VIP Group',
    buffetType: BuffetType.ARABIC,
    paxCount: 2,
    validFrom: '2026-12-27',
    validUntil: '2026-12-30',
    allowedShifts: [ShiftId.BREAKFAST],
    barcodeSerial: specialBarcodes[0].serial,
    guestBarcodes: specialBarcodes,
    printRecordId: 'pr-sp1',
    isActive: true,
    notes: '',
    createdAt: '',
    createdBy: 'admin',
  };

  const res = evaluateBarcodeScan({
    barcodeSerial: specialBarcodes[1].serial,
    rooms: [],
    specialBarcodes: [special],
    existingScans: [],
    scannerUser: { role: UserRole.ADMIN, hotelIds: [HotelId.AL_MANARA], username: 'am_admin', fullName: 'AM Admin' },
    selectedShift: 'AUTO',
    referenceUtcMs: breakfastUtcMs,
  });
  assert.equal(res.result, ScanResultStatus.APPROVED);
  assert.equal(res.guestNumber, 2);

  assert.equal(
    canDeleteUser({ username: 'admin', isSystemProtected: true }, 'other-super', 'admin-id').allowed,
    false
  );
  assert.equal(
    canAccessHotel({ role: UserRole.ADMIN, hotelIds: [HotelId.ROYAL_MAJESTIC] }, HotelId.AL_MANARA),
    false
  );
});

test('Floor row chunking gives 3 rows per floor for Royal Majestic and 2 rows per floor for Al Manara', () => {
  const rm = getHotelRoomNumbers(HotelId.ROYAL_MAJESTIC);
  const rmFloor1Rows = getFloorRowChunks(rm.filter((r) => r.floor === 1));
  assert.equal(rmFloor1Rows.length, 3);
  assert.equal(rmFloor1Rows[0][0].roomNumber, 101);
  assert.equal(rmFloor1Rows[0][8].roomNumber, 109);
  assert.equal(rmFloor1Rows[1][0].roomNumber, 110);
  assert.equal(rmFloor1Rows[1][8].roomNumber, 118);
  assert.equal(rmFloor1Rows[2][0].roomNumber, 119);
  assert.equal(rmFloor1Rows[2][8].roomNumber, 127);

  const rmFloor8Rows = getFloorRowChunks(rm.filter((r) => r.floor === 8));
  assert.equal(rmFloor8Rows.length, 3);
  assert.equal(rmFloor8Rows[0].length, 9);
  assert.equal(rmFloor8Rows[1].length, 9);
  assert.equal(rmFloor8Rows[2].length, 1);
  assert.equal(rmFloor8Rows[2][0].roomNumber, 819);

  const am = getHotelRoomNumbers(HotelId.AL_MANARA);
  for (let f = 1; f <= 9; f++) {
    const amFloorRows = getFloorRowChunks(am.filter((r) => r.floor === f));
    assert.equal(amFloorRows.length, 2);
    assert.equal(amFloorRows[0].length, 9);
    assert.equal(amFloorRows[1].length, 9);
    assert.equal(amFloorRows[0][0].roomNumber, f * 100 + 1);
    assert.equal(amFloorRows[0][8].roomNumber, f * 100 + 9);
    assert.equal(amFloorRows[1][0].roomNumber, f * 100 + 10);
    assert.equal(amFloorRows[1][8].roomNumber, f * 100 + 18);
  }
});

test('20-day audit retention keeps logs within 20 days and prunes older entries', () => {
  assert.equal(AUDIT_RETENTION_DAYS, 20);
  const refUtcMs = Date.UTC(2026, 11, 27, 6, 0, 0); // 2026-12-27 GMT+3
  const base: Omit<AuditLogRecord, 'id' | 'gmt3Date' | 'createdAtIso'> = {
    action: AuditAction.CHECK_IN,
    hotelId: HotelId.ROYAL_MAJESTIC,
    actorUsername: 'admin',
    actorName: 'Admin',
    actorRole: UserRole.SUPERADMIN,
    target: 'Room 101',
    details: 'Test',
    gmt3Time: '09:00:00',
  };
  const logs: AuditLogRecord[] = [
    { ...base, id: 'today', gmt3Date: '2026-12-27', createdAtIso: '2026-12-27T06:00:00Z' },
    { ...base, id: 'day20', gmt3Date: '2026-12-07', createdAtIso: '2026-12-07T06:00:00Z' },
    { ...base, id: 'day21', gmt3Date: '2026-12-06', createdAtIso: '2026-12-06T06:00:00Z' },
    { ...base, id: 'day40', gmt3Date: '2026-11-17', createdAtIso: '2026-11-17T06:00:00Z' },
  ];
  const kept = pruneAuditLogsByRetention(logs, refUtcMs, 20);
  assert.deepEqual(kept.map((l) => l.id), ['today', 'day20']);
});

test('Eligible guests report filters by meal selection and daily guest summary aggregates every day', () => {
  const roomA: RoomRecord = {
    id: 'RM-101',
    hotelId: HotelId.ROYAL_MAJESTIC,
    roomNumber: 101,
    floor: 1,
    status: RoomStatus.CHECKED_IN,
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 3,
    checkInDate: '2026-12-27',
    checkOutDate: '2026-12-28',
    reservationCode: '',
    barcodeSerial: '101-1-281226',
    guestBarcodes: generateRoomGuestBarcodes({
      roomNumber: 101,
      checkOutDate: '2026-12-28',
      paxCount: 3,
      defaultShifts: [ShiftId.BREAKFAST, ShiftId.DINNER],
    }),
    printRecordId: 'pr-1',
    serialVersion: 1,
    allowedShifts: [ShiftId.BREAKFAST, ShiftId.DINNER],
    notes: '',
    updatedAt: '',
    updatedBy: 'admin',
  };
  const sp: SpecialBarcodeRecord = {
    id: 'sp-1',
    hotelId: HotelId.ROYAL_MAJESTIC,
    category: SpecialCategory.OUTSIDE_GUEST,
    reservationCode: '',
    nationality: 'Saudi Arabian',
    organization: 'Walk-in',
    buffetType: BuffetType.ARABIC,
    paxCount: 2,
    validFrom: '2026-12-27',
    validUntil: '2026-12-27',
    allowedShifts: [ShiftId.LUNCH],
    barcodeSerial: '999-1-271226',
    guestBarcodes: generateSpecialGuestBarcodes({
      category: SpecialCategory.OUTSIDE_GUEST,
      validUntil: '2026-12-27',
      paxCount: 2,
      defaultShifts: [ShiftId.LUNCH],
    }),
    printRecordId: 'pr-sp',
    isActive: true,
    notes: '',
    createdAt: '',
    createdBy: 'admin',
  };
  const scan: ScanLogRecord = {
    id: 'sc1',
    barcodeSerial: '101-1-281226',
    hotelId: HotelId.ROYAL_MAJESTIC,
    sourceType: 'ROOM',
    sourceCategory: 'Room 101 · G1',
    roomNumber: 101,
    guestNumber: 1,
    reservationCode: '',
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 1,
    shift: ShiftId.BREAKFAST,
    gmt3Date: '2026-12-27',
    gmt3Time: '07:10:00',
    scannedAtIso: '',
    result: ScanResultStatus.APPROVED,
    reason: 'ok',
    scannedByUsername: 'admin',
    scannedByName: 'Admin',
  };

  // Check-in day (2026-12-27): roomA (check-in 27, check-out 28) is Dinner-only (3), sp is same-day Lunch-only (2)
  const allReport = computeEligibleGuestsReport({
    reportDate: '2026-12-27',
    mealFilter: 'ALL',
    rooms: [roomA],
    specialBarcodes: [sp],
  });
  assert.equal(allReport.summary.totalEligibleGuests, 5);
  assert.equal(allReport.summary.breakfastGuests, 0);
  assert.equal(allReport.summary.lunchGuests, 2);
  assert.equal(allReport.summary.dinnerGuests, 3);

  const lunchOnly = computeEligibleGuestsReport({
    reportDate: '2026-12-27',
    mealFilter: ShiftId.LUNCH,
    rooms: [roomA],
    specialBarcodes: [sp],
  });
  assert.equal(lunchOnly.rows.length, 1);
  assert.equal(lunchOnly.summary.totalEligibleGuests, 2);

  const dinnerOnly = computeEligibleGuestsReport({
    reportDate: '2026-12-27',
    mealFilter: ShiftId.DINNER,
    rooms: [roomA],
    specialBarcodes: [sp],
  });
  assert.equal(dinnerOnly.rows.length, 1);
  assert.equal(dinnerOnly.summary.totalEligibleGuests, 3);

  // Check-out day (2026-12-28): roomA is Breakfast & Lunch only -> Breakfast=3, Dinner=0
  const checkoutReport = computeEligibleGuestsReport({
    reportDate: '2026-12-28',
    mealFilter: 'ALL',
    rooms: [roomA],
    specialBarcodes: [sp],
  });
  assert.equal(checkoutReport.summary.totalEligibleGuests, 3);
  assert.equal(checkoutReport.summary.breakfastGuests, 3);
  assert.equal(checkoutReport.summary.lunchGuests, 0);
  assert.equal(checkoutReport.summary.dinnerGuests, 0);

  const daily = computeDailyGuestSummary({
    startDate: '2026-12-27',
    endDate: '2026-12-29',
    rooms: [roomA],
    specialBarcodes: [sp],
    scans: [scan],
    referenceUtcMs: Date.UTC(2026, 11, 27, 4, 30, 0),
  });
  assert.equal(daily.days.length, 3);
  assert.equal(daily.days[0].totalEligibleGuests, 5); // roomA (3, Dinner only) + sp (2, Lunch only)
  assert.equal(daily.days[0].breakfastServed, 1);
  assert.equal(daily.days[1].totalEligibleGuests, 3); // roomA checkout day (Breakfast only)
  assert.equal(daily.days[2].totalEligibleGuests, 0); // past checkout
  assert.equal(daily.totals.sumEligibleGuestDays, 8);
  assert.equal(daily.totals.sumServed, 1);
});

test('Hybrid room barcodes allow per-guest meal eligibility across scanner and reports', () => {
  // Middle stay day 2026-12-28 (13:00 GMT+3) so both Lunch and Dinner shifts are active under arrival/departure rule
  const lunchUtcMs = Date.UTC(2026, 11, 28, 10, 0, 0); // 13:00 GMT+3 (Lunch)
  const guestBarcodes = generateRoomGuestBarcodes({
    roomNumber: 301,
    checkOutDate: '2026-12-30',
    paxCount: 4,
    guestMeals: [
      [ShiftId.LUNCH],
      [ShiftId.LUNCH],
      [ShiftId.DINNER],
      [ShiftId.DINNER],
    ],
  });

  assert.equal(isHybridGuestMeals(guestBarcodes, [ShiftId.LUNCH, ShiftId.DINNER]), true);
  assert.match(formatHybridMealSummary(guestBarcodes, [ShiftId.LUNCH, ShiftId.DINNER]), /G1/i);

  const hybridRoom: RoomRecord = {
    id: 'RM-301',
    hotelId: HotelId.ROYAL_MAJESTIC,
    roomNumber: 301,
    floor: 3,
    status: RoomStatus.CHECKED_IN,
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 4,
    checkInDate: '2026-12-27',
    checkOutDate: '2026-12-30',
    reservationCode: '',
    barcodeSerial: guestBarcodes[0].serial,
    guestBarcodes,
    printRecordId: 'pr-301',
    serialVersion: 1,
    allowedShifts: [ShiftId.LUNCH, ShiftId.DINNER],
    notes: '',
    updatedAt: '',
    updatedBy: 'admin',
  };

  const scanner = {
    role: UserRole.SCANNER,
    hotelIds: [HotelId.ROYAL_MAJESTIC],
    username: 'scan_rm',
    fullName: 'Scanner',
  };

  const g1Lunch = evaluateBarcodeScan({
    barcodeSerial: '301-1-301226',
    rooms: [hybridRoom],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: lunchUtcMs,
  });
  assert.equal(g1Lunch.result, ScanResultStatus.APPROVED);

  const g3Lunch = evaluateBarcodeScan({
    barcodeSerial: '301-3-301226',
    rooms: [hybridRoom],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: lunchUtcMs,
  });
  assert.equal(g3Lunch.result, ScanResultStatus.DENIED);
  assert.match(g3Lunch.reason, /Lunch/i);

  const breakdown = computeShiftReportBreakdown({
    reportDate: '2026-12-28',
    rooms: [hybridRoom],
    specialBarcodes: [],
    scans: [],
    referenceUtcMs: lunchUtcMs,
  });
  assert.equal(breakdown.find((m) => m.shift === ShiftId.BREAKFAST)!.eligibleGuests, 0);
  assert.equal(breakdown.find((m) => m.shift === ShiftId.LUNCH)!.eligibleGuests, 2);
  assert.equal(breakdown.find((m) => m.shift === ShiftId.DINNER)!.eligibleGuests, 2);

  const allReport = computeEligibleGuestsReport({
    reportDate: '2026-12-28',
    mealFilter: 'ALL',
    rooms: [hybridRoom],
    specialBarcodes: [],
  });
  assert.equal(allReport.summary.totalEligibleGuests, 4);
  assert.equal(allReport.rows[0].isHybrid, true);
  assert.equal(allReport.summary.lunchGuests, 2);
  assert.equal(allReport.summary.dinnerGuests, 2);

  const lunchReport = computeEligibleGuestsReport({
    reportDate: '2026-12-28',
    mealFilter: ShiftId.LUNCH,
    rooms: [hybridRoom],
    specialBarcodes: [],
  });
  assert.equal(lunchReport.summary.totalEligibleGuests, 2);
  assert.deepEqual(lunchReport.rows[0].barcodes, ['301-1-301226', '301-2-301226']);

  const dinnerReport = computeEligibleGuestsReport({
    reportDate: '2026-12-28',
    mealFilter: ShiftId.DINNER,
    rooms: [hybridRoom],
    specialBarcodes: [],
  });
  assert.equal(dinnerReport.summary.totalEligibleGuests, 2);
  assert.deepEqual(dinnerReport.rows[0].barcodes, ['301-3-301226', '301-4-301226']);
});

test('Arrival/departure meal rule (Dinner on check-in, Breakfast & Lunch on check-out) and 15:00 GMT+3 auto-expiry', () => {
  const fullMeals = [ShiftId.BREAKFAST, ShiftId.LUNCH, ShiftId.DINNER];

  // Multi-day stay: 2026-12-27 to 2026-12-30
  assert.deepEqual(getDateAllowedShifts(fullMeals, '2026-12-27', '2026-12-30', '2026-12-27'), [ShiftId.DINNER]);
  assert.deepEqual(getDateAllowedShifts(fullMeals, '2026-12-27', '2026-12-30', '2026-12-28'), fullMeals);
  assert.deepEqual(getDateAllowedShifts(fullMeals, '2026-12-27', '2026-12-30', '2026-12-29'), fullMeals);
  assert.deepEqual(getDateAllowedShifts(fullMeals, '2026-12-27', '2026-12-30', '2026-12-30'), [
    ShiftId.BREAKFAST,
    ShiftId.LUNCH,
  ]);
  // Out of range dates
  assert.deepEqual(getDateAllowedShifts(fullMeals, '2026-12-27', '2026-12-30', '2026-12-26'), []);
  assert.deepEqual(getDateAllowedShifts(fullMeals, '2026-12-27', '2026-12-30', '2026-12-31'), []);
  // Same-day pass keeps assigned shifts
  assert.deepEqual(getDateAllowedShifts([ShiftId.LUNCH], '2026-12-27', '2026-12-27', '2026-12-27'), [ShiftId.LUNCH]);

  // 15:00 GMT+3 auto-checkout expiry boundary
  assert.equal(isStayExpiredAfter1500('2026-12-30', Date.UTC(2026, 11, 30, 11, 59, 0)), false); // 14:59 GMT+3
  assert.equal(isStayExpiredAfter1500('2026-12-30', Date.UTC(2026, 11, 30, 12, 0, 0)), true); // 15:00 GMT+3
  assert.equal(isStayExpiredAfter1500('2026-12-29', Date.UTC(2026, 11, 30, 6, 0, 0)), true); // past checkout
  assert.equal(isStayExpiredAfter1500('2026-12-31', Date.UTC(2026, 11, 30, 14, 0, 0)), false); // tomorrow

  // Scanner enforcement of meal rule and 15:00 expiry
  const room: RoomRecord = {
    id: 'RM-401',
    hotelId: HotelId.ROYAL_MAJESTIC,
    roomNumber: 401,
    floor: 4,
    status: RoomStatus.CHECKED_IN,
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 1,
    checkInDate: '2026-12-27',
    checkOutDate: '2026-12-30',
    reservationCode: '',
    barcodeSerial: '401-1-301226',
    guestBarcodes: generateRoomGuestBarcodes({
      roomNumber: 401,
      checkOutDate: '2026-12-30',
      paxCount: 1,
      defaultShifts: fullMeals,
    }),
    printRecordId: 'pr-401',
    serialVersion: 1,
    allowedShifts: fullMeals,
    notes: '',
    updatedAt: '',
    updatedBy: 'admin',
  };
  const scanner = {
    role: UserRole.SCANNER,
    hotelIds: [HotelId.ROYAL_MAJESTIC],
    username: 'scan_rm',
    fullName: 'Scanner',
  };

  // Arrival day Lunch -> DENIED
  const arrivalLunch = evaluateBarcodeScan({
    barcodeSerial: '401-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 27, 10, 0, 0), // 13:00 GMT+3
  });
  assert.equal(arrivalLunch.result, ScanResultStatus.DENIED);

  // Arrival day Dinner -> APPROVED
  const arrivalDinner = evaluateBarcodeScan({
    barcodeSerial: '401-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 27, 17, 0, 0), // 20:00 GMT+3
  });
  assert.equal(arrivalDinner.result, ScanResultStatus.APPROVED);

  // Check-out day Lunch before 15:00 -> APPROVED
  const checkoutLunch = evaluateBarcodeScan({
    barcodeSerial: '401-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 30, 10, 0, 0), // 13:00 GMT+3
  });
  assert.equal(checkoutLunch.result, ScanResultStatus.APPROVED);

  // Check-out day after 15:00 -> DENIED (expired)
  const checkoutExpired = evaluateBarcodeScan({
    barcodeSerial: '401-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 30, 12, 10, 0), // 15:10 GMT+3
  });
  assert.equal(checkoutExpired.result, ScanResultStatus.DENIED);

  // Check-out day Dinner -> DENIED
  const checkoutDinner = evaluateBarcodeScan({
    barcodeSerial: '401-1-301226',
    rooms: [room],
    specialBarcodes: [],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 30, 17, 0, 0), // 20:00 GMT+3
  });
  assert.equal(checkoutDinner.result, ScanResultStatus.DENIED);
});

test('Ramadan Iftar & Suhoor shifts, arrival/departure rules, scanning, and report counts', () => {
  // Active shift detection (GMT+3)
  assert.equal(getActiveShift(Date.UTC(2026, 11, 27, 14, 30, 0)), ShiftId.IFTAR); // 17:30 GMT+3
  assert.equal(getActiveShift(Date.UTC(2026, 11, 27, 21, 0, 0)), ShiftId.SUHOOR); // 00:00 GMT+3
  assert.equal(getActiveShift(Date.UTC(2026, 11, 27, 23, 30, 0)), ShiftId.SUHOOR); // 02:30 GMT+3
  assert.equal(getActiveShift(Date.UTC(2026, 11, 28, 1, 59, 0)), ShiftId.SUHOOR); // 04:59 GMT+3
  assert.equal(getActiveShift(Date.UTC(2026, 11, 28, 2, 0, 0)), null); // 05:00 GMT+3

  // Arrival/departure rule for Ramadan meals
  const ramadanMeals = [ShiftId.IFTAR, ShiftId.SUHOOR];
  assert.deepEqual(getDateAllowedShifts(ramadanMeals, '2026-12-27', '2026-12-30', '2026-12-27'), [
    ShiftId.IFTAR,
  ]);
  assert.deepEqual(getDateAllowedShifts(ramadanMeals, '2026-12-27', '2026-12-30', '2026-12-28'), [
    ShiftId.IFTAR,
    ShiftId.SUHOOR,
  ]);
  assert.deepEqual(getDateAllowedShifts(ramadanMeals, '2026-12-27', '2026-12-30', '2026-12-30'), [
    ShiftId.SUHOOR,
  ]);

  const ramadanRoom: RoomRecord = {
    id: 'RM-501',
    hotelId: HotelId.ROYAL_MAJESTIC,
    roomNumber: 501,
    floor: 5,
    status: RoomStatus.CHECKED_IN,
    nationality: 'Indonesian',
    buffetType: BuffetType.INDONESIAN,
    paxCount: 2,
    checkInDate: '2026-12-27',
    checkOutDate: '2026-12-30',
    reservationCode: '',
    barcodeSerial: '501-1-301226',
    guestBarcodes: generateRoomGuestBarcodes({
      roomNumber: 501,
      checkOutDate: '2026-12-30',
      paxCount: 2,
      defaultShifts: ramadanMeals,
    }),
    printRecordId: null,
    serialVersion: 1,
    allowedShifts: ramadanMeals,
    notes: '',
    updatedAt: '',
    updatedBy: 'admin',
  };

  const ramadanSpecial: SpecialBarcodeRecord = {
    id: 'sp-ramadan-1',
    hotelId: HotelId.ROYAL_MAJESTIC,
    category: SpecialCategory.OUTSIDE_GUEST,
    reservationCode: '',
    nationality: 'Saudi Arabian',
    buffetType: BuffetType.ARABIC,
    paxCount: 1,
    validFrom: '2026-12-28',
    validUntil: '2026-12-28',
    allowedShifts: ramadanMeals,
    barcodeSerial: '999-1-281226',
    guestBarcodes: generateSpecialGuestBarcodes({
      category: SpecialCategory.OUTSIDE_GUEST,
      validUntil: '2026-12-28',
      paxCount: 1,
      defaultShifts: ramadanMeals,
    }),
    printRecordId: null,
    isActive: true,
    notes: '',
    createdAt: '',
    createdBy: 'admin',
  };

  const scanner = {
    role: UserRole.SCANNER,
    hotelIds: [HotelId.ROYAL_MAJESTIC],
    username: 'scan1',
    fullName: 'Scanner',
  };

  // Room guest Iftar scan on arrival evening (17:30 GMT+3) -> APPROVED
  const roomIftar = evaluateBarcodeScan({
    barcodeSerial: '501-1-301226',
    rooms: [ramadanRoom],
    specialBarcodes: [ramadanSpecial],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 27, 14, 30, 0), // 17:30 GMT+3
  });
  assert.equal(roomIftar.result, ScanResultStatus.APPROVED);
  assert.equal(roomIftar.shift, ShiftId.IFTAR);

  // Manual Iftar override at 19:30 GMT+3 (overlaps with Dinner) -> APPROVED
  const manualIftarOverlap = evaluateBarcodeScan({
    barcodeSerial: '501-1-301226',
    rooms: [ramadanRoom],
    specialBarcodes: [ramadanSpecial],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: ShiftId.IFTAR,
    referenceUtcMs: Date.UTC(2026, 11, 27, 16, 30, 0), // 19:30 GMT+3
  });
  assert.equal(manualIftarOverlap.result, ScanResultStatus.APPROVED);
  assert.equal(manualIftarOverlap.shift, ShiftId.IFTAR);

  // Manual Suhoor override during midday off-shift (11:00 GMT+3) -> APPROVED
  const manualSuhoorAnytime = evaluateBarcodeScan({
    barcodeSerial: '999-1-281226',
    rooms: [ramadanRoom],
    specialBarcodes: [ramadanSpecial],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: ShiftId.SUHOOR,
    referenceUtcMs: Date.UTC(2026, 11, 28, 8, 0, 0), // 11:00 GMT+3
  });
  assert.equal(manualSuhoorAnytime.result, ScanResultStatus.APPROVED);
  assert.equal(manualSuhoorAnytime.shift, ShiftId.SUHOOR);

  // Special barcode Suhoor scan (02:30 GMT+3) -> APPROVED
  const specialSuhoor = evaluateBarcodeScan({
    barcodeSerial: '999-1-281226',
    rooms: [ramadanRoom],
    specialBarcodes: [ramadanSpecial],
    existingScans: [],
    scannerUser: scanner,
    selectedShift: 'AUTO',
    referenceUtcMs: Date.UTC(2026, 11, 27, 23, 30, 0), // 2026-12-28 02:30 GMT+3
  });
  assert.equal(specialSuhoor.result, ScanResultStatus.APPROVED);
  assert.equal(specialSuhoor.shift, ShiftId.SUHOOR);

  // Eligible guests report on 2026-12-28 includes 2 room + 1 special = 3 for both Iftar and Suhoor
  const elig = computeEligibleGuestsReport({
    reportDate: '2026-12-28',
    mealFilter: 'ALL',
    rooms: [ramadanRoom],
    specialBarcodes: [ramadanSpecial],
  });
  assert.equal(elig.summary.iftarGuests, 3);
  assert.equal(elig.summary.suhoorGuests, 3);
  assert.equal(elig.summary.breakfastGuests, 0);
});

