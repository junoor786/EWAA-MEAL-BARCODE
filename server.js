// server.ts
import "dotenv/config";
import express2 from "express";
import fs2 from "node:fs";
import path2 from "node:path";
import { createServer as createViteServer } from "vite";

// server/app.ts
import express from "express";
import crypto4 from "node:crypto";

// src/lib/barcode.ts
var CODE128_PATTERNS = [
  "212222",
  "222122",
  "222221",
  "121223",
  "121322",
  "131222",
  "122213",
  "122312",
  "132212",
  "221213",
  "221312",
  "231212",
  "112232",
  "122132",
  "122231",
  "113222",
  "123122",
  "123221",
  "223211",
  "221132",
  "221231",
  "213212",
  "223112",
  "312131",
  "311222",
  "321122",
  "321221",
  "312212",
  "322112",
  "322211",
  "212123",
  "212321",
  "232121",
  "111323",
  "131123",
  "131321",
  "112313",
  "132113",
  "132311",
  "211313",
  "231113",
  "231311",
  "112133",
  "112331",
  "132131",
  "113123",
  "113321",
  "133121",
  "313121",
  "211331",
  "231131",
  "213113",
  "213311",
  "213131",
  "311123",
  "311321",
  "331121",
  "312113",
  "312311",
  "332111",
  "314111",
  "221411",
  "431111",
  "111224",
  "111422",
  "121124",
  "121421",
  "141122",
  "141221",
  "112214",
  "112412",
  "122114",
  "122411",
  "142112",
  "142211",
  "241211",
  "221114",
  "413111",
  "241112",
  "134111",
  "111242",
  "121142",
  "121241",
  "114212",
  "124112",
  "124211",
  "411212",
  "421112",
  "421211",
  "212141",
  "214121",
  "412121",
  "111143",
  "111341",
  "131141",
  "114113",
  "114311",
  "411113",
  "411311",
  "113141",
  "114131",
  "311141",
  "411131",
  "211412",
  "211214",
  "211232",
  "2331112"
];
var START_B = 104;
var STOP = 106;
function encodeCode128B(input, quietZone = 10) {
  const sanitized = input.replace(/[^\x20-\x7E]/g, "").trim() || "EWAA";
  const values = [START_B];
  let checksum = START_B;
  for (let i = 0; i < sanitized.length; i++) {
    const code = sanitized.charCodeAt(i) - 32;
    values.push(code);
    checksum += code * (i + 1);
  }
  const checkDigit = checksum % 103;
  values.push(checkDigit);
  values.push(STOP);
  const bars = [];
  let cursor = quietZone;
  for (const val of values) {
    const pattern = CODE128_PATTERNS[val];
    for (let j = 0; j < pattern.length; j++) {
      const width = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x: cursor, width });
      }
      cursor += width;
    }
  }
  return {
    text: sanitized,
    values,
    checksum: checkDigit,
    bars,
    totalModules: cursor + quietZone
  };
}

// src/lib/types.ts
var HotelId = /* @__PURE__ */ ((HotelId2) => {
  HotelId2["ROYAL_MAJESTIC"] = "ROYAL_MAJESTIC";
  HotelId2["AL_MANARA"] = "AL_MANARA";
  return HotelId2;
})(HotelId || {});
var UserRole = /* @__PURE__ */ ((UserRole2) => {
  UserRole2["SUPERADMIN"] = "superadmin";
  UserRole2["ADMIN"] = "admin";
  UserRole2["SCANNER"] = "scanner";
  return UserRole2;
})(UserRole || {});
var BuffetType = /* @__PURE__ */ ((BuffetType2) => {
  BuffetType2["INDONESIAN"] = "Indonesian";
  BuffetType2["ARABIC"] = "Arabic";
  return BuffetType2;
})(BuffetType || {});
var ShiftId = /* @__PURE__ */ ((ShiftId2) => {
  ShiftId2["BREAKFAST"] = "BREAKFAST";
  ShiftId2["LUNCH"] = "LUNCH";
  ShiftId2["DINNER"] = "DINNER";
  ShiftId2["IFTAR"] = "IFTAR";
  ShiftId2["SUHOOR"] = "SUHOOR";
  return ShiftId2;
})(ShiftId || {});
var SpecialCategory = /* @__PURE__ */ ((SpecialCategory2) => {
  SpecialCategory2["OUTSIDE_GUEST"] = "OUTSIDE_GUEST";
  SpecialCategory2["GROUP_LEADER"] = "GROUP_LEADER";
  SpecialCategory2["PREBOOK"] = "PREBOOK";
  return SpecialCategory2;
})(SpecialCategory || {});

// src/lib/hotel.ts
var GMT3_OFFSET_MS = 3 * 60 * 60 * 1e3;
var MAX_GUESTS_PER_ROOM = 5;
var AUDIT_RETENTION_DAYS = 20;
var SHIFTS = [
  {
    id: "BREAKFAST" /* BREAKFAST */,
    label: "Breakfast",
    startHour: 6,
    endHour: 10,
    displayRange: "06:00 \u2013 10:00"
  },
  {
    id: "LUNCH" /* LUNCH */,
    label: "Lunch",
    startHour: 12,
    endHour: 16,
    displayRange: "12:00 \u2013 16:00"
  },
  {
    id: "DINNER" /* DINNER */,
    label: "Dinner",
    startHour: 19,
    endHour: 24,
    displayRange: "19:00 \u2013 00:00"
  },
  {
    id: "IFTAR" /* IFTAR */,
    label: "Iftar",
    startHour: 17,
    endHour: 19,
    displayRange: "17:00 \u2013 19:00"
  },
  {
    id: "SUHOOR" /* SUHOOR */,
    label: "Suhoor",
    startHour: 1,
    endHour: 5,
    displayRange: "01:00 \u2013 05:00"
  }
];
var REGULAR_SHIFTS = ["BREAKFAST" /* BREAKFAST */, "LUNCH" /* LUNCH */, "DINNER" /* DINNER */];
var RAMADAN_SHIFTS = ["IFTAR" /* IFTAR */, "SUHOOR" /* SUHOOR */];
var ALL_SHIFTS = [
  "BREAKFAST" /* BREAKFAST */,
  "LUNCH" /* LUNCH */,
  "DINNER" /* DINNER */,
  "IFTAR" /* IFTAR */,
  "SUHOOR" /* SUHOOR */
];
var HOTEL_CONFIGS = {
  ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */]: {
    id: "ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */,
    code: "RM",
    name: "Royal Majestic Hotel",
    shortName: "Royal Majestic",
    totalFloors: 8,
    totalRooms: 208,
    lastRoomNumber: 819,
    imagePath: "/assets/aistudio/Restaurant_697cb823.jpeg",
    getRoomsForFloor: (floor) => floor >= 1 && floor <= 7 ? 27 : floor === 8 ? 19 : 0
  },
  ["AL_MANARA" /* AL_MANARA */]: {
    id: "AL_MANARA" /* AL_MANARA */,
    code: "AM",
    name: "Al Manara Hotel",
    shortName: "Al Manara",
    totalFloors: 9,
    totalRooms: 162,
    lastRoomNumber: 918,
    imagePath: "/assets/aistudio/Al_Manarah_62a204ac.jpg",
    getRoomsForFloor: (floor) => floor >= 1 && floor <= 9 ? 18 : 0
  }
};
var HOTEL_LIST = [
  HOTEL_CONFIGS["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */],
  HOTEL_CONFIGS["AL_MANARA" /* AL_MANARA */]
];
function getHotelConfig(hotelId) {
  return HOTEL_CONFIGS[hotelId];
}
function getHotelRoomNumbers(hotelId) {
  const cfg = HOTEL_CONFIGS[hotelId];
  const rooms = [];
  for (let floor = 1; floor <= cfg.totalFloors; floor++) {
    const count = cfg.getRoomsForFloor(floor);
    for (let idx = 1; idx <= count; idx++) {
      const roomNumber = floor * 100 + idx;
      rooms.push({
        floor,
        roomNumber,
        id: `${cfg.code}-${roomNumber}`
      });
    }
  }
  return rooms;
}
function getSpecialCategoryLabel(category) {
  switch (category) {
    case "OUTSIDE_GUEST" /* OUTSIDE_GUEST */:
      return "Outside Guest";
    case "GROUP_LEADER" /* GROUP_LEADER */:
      return "Group Leader";
    case "PREBOOK" /* PREBOOK */:
      return "Pre-book";
  }
}
function getSpecialCategoryCode(category) {
  switch (category) {
    case "OUTSIDE_GUEST" /* OUTSIDE_GUEST */:
      return "999";
    case "GROUP_LEADER" /* GROUP_LEADER */:
      return "998";
    case "PREBOOK" /* PREBOOK */:
      return "997";
  }
}
function getShiftLabel(shift) {
  if (!shift || shift === "OFF_SHIFT") return "Off-Shift";
  return SHIFTS.find((s) => s.id === shift)?.label ?? shift;
}
function toGmt3ClockDate(referenceUtcMs = Date.now()) {
  return new Date(referenceUtcMs + GMT3_OFFSET_MS);
}
function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}
function getGmt3DateKey(referenceUtcMs = Date.now()) {
  const d = toGmt3ClockDate(referenceUtcMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
function getGmt3TimeString(referenceUtcMs = Date.now()) {
  const d = toGmt3ClockDate(referenceUtcMs);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
}
function getGmt3Hour(referenceUtcMs = Date.now()) {
  const d = toGmt3ClockDate(referenceUtcMs);
  return d.getUTCHours();
}
var AUTO_CHECKOUT_HOUR_GMT3 = 15;
function isStayExpiredAfter1500(endDate, referenceUtcMs = Date.now()) {
  if (!endDate || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return false;
  const today = getGmt3DateKey(referenceUtcMs);
  if (endDate < today) return true;
  if (endDate === today && getGmt3Hour(referenceUtcMs) >= AUTO_CHECKOUT_HOUR_GMT3) return true;
  return false;
}
function getDateAllowedShifts(baseShifts, startDate, endDate, targetDate) {
  if (!startDate || !endDate || targetDate < startDate || targetDate > endDate) {
    return [];
  }
  const ordered = ALL_SHIFTS.filter((s) => baseShifts.includes(s));
  if (startDate === endDate) {
    return ordered;
  }
  if (targetDate === startDate) {
    return ordered.filter((s) => s === "DINNER" /* DINNER */ || s === "IFTAR" /* IFTAR */);
  }
  if (targetDate === endDate) {
    return ordered.filter((s) => s === "BREAKFAST" /* BREAKFAST */ || s === "LUNCH" /* LUNCH */ || s === "SUHOOR" /* SUHOOR */);
  }
  return ordered;
}
function formatDdMmYy(dateKey) {
  const match = dateKey.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey.replace(/[^0-9]/g, "").slice(0, 6);
  const [, yyyy, mm, dd] = match;
  return `${dd}${mm}${yyyy.slice(2)}`;
}
function formatGmt3DisplayDate(dateKey) {
  return formatDdMmYy(dateKey);
}
function getActiveShift(referenceUtcMs = Date.now()) {
  const hour = getGmt3Hour(referenceUtcMs);
  for (const shift of SHIFTS) {
    if (hour >= shift.startHour && hour < shift.endHour) {
      return shift.id;
    }
  }
  return null;
}
function getShiftStatusForDate(shift, reportDate, referenceUtcMs = Date.now()) {
  const today = getGmt3DateKey(referenceUtcMs);
  if (reportDate > today) return "UPCOMING";
  if (reportDate < today) return "COMPLETED";
  const hour = getGmt3Hour(referenceUtcMs);
  if (hour < shift.startHour) return "UPCOMING";
  if (hour >= shift.endHour) return "COMPLETED";
  return "LIVE";
}
function buildGuestBarcodeSerial(params) {
  const ddmmyy = formatDdMmYy(params.checkOutDate);
  const gNum = Math.max(Math.trunc(params.guestNumber), 1);
  return `${params.roomNumber}-${gNum}-${ddmmyy}`;
}
function getGuestAllowedShifts(entry, fallbackShifts) {
  if (entry.allowedShifts && entry.allowedShifts.length > 0) {
    return entry.allowedShifts;
  }
  return fallbackShifts.length > 0 ? fallbackShifts : [...REGULAR_SHIFTS];
}
function getUniqueShiftUnion(entries, fallbackShifts = ALL_SHIFTS) {
  const set = /* @__PURE__ */ new Set();
  for (const entry of entries) {
    for (const shift of getGuestAllowedShifts(entry, fallbackShifts)) {
      set.add(shift);
    }
  }
  return ALL_SHIFTS.filter((s) => set.has(s));
}
function isHybridGuestMeals(entries, fallbackShifts = ALL_SHIFTS) {
  if (entries.length <= 1) return false;
  const firstKey = ALL_SHIFTS.filter((s) => getGuestAllowedShifts(entries[0], fallbackShifts).includes(s)).join(",");
  for (let i = 1; i < entries.length; i++) {
    const key = ALL_SHIFTS.filter((s) => getGuestAllowedShifts(entries[i], fallbackShifts).includes(s)).join(",");
    if (key !== firstKey) return true;
  }
  return false;
}
function formatHybridMealSummary(entries, fallbackShifts = ALL_SHIFTS) {
  if (entries.length === 0) return fallbackShifts.map((s) => getShiftLabel(s)).join(", ");
  if (!isHybridGuestMeals(entries, fallbackShifts)) {
    return ALL_SHIFTS.filter((s) => getGuestAllowedShifts(entries[0], fallbackShifts).includes(s)).map((s) => getShiftLabel(s)).join(" / ");
  }
  const groups = /* @__PURE__ */ new Map();
  for (const e of entries) {
    const ordered = ALL_SHIFTS.filter((s) => getGuestAllowedShifts(e, fallbackShifts).includes(s));
    const key = ordered.join(",");
    const label = ordered.map((s) => getShiftLabel(s)).join("/");
    const existing = groups.get(key);
    if (existing) existing.guests.push(e.guestNumber);
    else groups.set(key, { label, guests: [e.guestNumber] });
  }
  return Array.from(groups.values()).map((g) => `G${g.guests.join(",G")}: ${g.label}`).join(" \xB7 ");
}
function generateRoomGuestBarcodes(params) {
  const count = Math.min(Math.max(Math.trunc(params.paxCount), 1), MAX_GUESTS_PER_ROOM);
  const fallback = params.defaultShifts && params.defaultShifts.length > 0 ? params.defaultShifts : [...REGULAR_SHIFTS];
  const list = [];
  for (let guestNumber = 1; guestNumber <= count; guestNumber++) {
    const rawPerGuest = params.guestMeals?.[guestNumber - 1];
    const allowedShifts = rawPerGuest && rawPerGuest.length > 0 ? ALL_SHIFTS.filter((s) => rawPerGuest.includes(s)) : ALL_SHIFTS.filter((s) => fallback.includes(s));
    list.push({
      guestNumber,
      serial: buildGuestBarcodeSerial({
        roomNumber: params.roomNumber,
        checkOutDate: params.checkOutDate,
        guestNumber
      }),
      allowedShifts: allowedShifts.length > 0 ? allowedShifts : [...REGULAR_SHIFTS]
    });
  }
  return list;
}
function generateSpecialGuestBarcodes(params) {
  const catCode = getSpecialCategoryCode(params.category);
  const ddmmyy = formatDdMmYy(params.validUntil);
  const count = Math.min(Math.max(Math.trunc(params.paxCount), 1), 200);
  const startNum = Math.max(Math.trunc(params.startGuestNumber ?? 1), 1);
  const shifts = params.defaultShifts && params.defaultShifts.length > 0 ? [...params.defaultShifts] : void 0;
  const list = [];
  for (let idx = 0; idx < count; idx++) {
    const guestNumber = startNum + idx;
    list.push({
      guestNumber,
      serial: `${catCode}-${guestNumber}-${ddmmyy}`,
      ...shifts ? { allowedShifts: shifts } : {}
    });
  }
  return list;
}
function isProtectedAdminUsername(_username) {
  return false;
}
function canDeleteUser(target, actorId, targetId) {
  if (target.isSystemProtected || isProtectedAdminUsername(target.username)) {
    return { allowed: false, reason: "The primary admin user is permanently protected and cannot be deleted." };
  }
  if (actorId === targetId) {
    return { allowed: false, reason: "You cannot delete your own active account." };
  }
  return { allowed: true };
}
function canAccessHotel(user, hotelId) {
  if (user.role === "superadmin" /* SUPERADMIN */) return true;
  return user.hotelIds.includes(hotelId);
}
function canManageUsers(user) {
  return user.role === "superadmin" /* SUPERADMIN */;
}
function canManageRooms(user) {
  return user.role === "superadmin" /* SUPERADMIN */ || user.role === "admin" /* ADMIN */;
}
function canManageSpecialBarcodes(user) {
  return user.role === "superadmin" /* SUPERADMIN */ || user.role === "admin" /* ADMIN */;
}
function canManagePrintRecords(user) {
  return user.role === "superadmin" /* SUPERADMIN */ || user.role === "admin" /* ADMIN */;
}
function canViewAuditLogs(user) {
  return user.role === "superadmin" /* SUPERADMIN */ || user.role === "admin" /* ADMIN */;
}
function evaluateBarcodeScan(input) {
  const normalizedSerial = input.barcodeSerial.trim().toUpperCase();
  const refMs = input.referenceUtcMs ?? Date.now();
  const gmt3Date = getGmt3DateKey(refMs);
  const gmt3Time = getGmt3TimeString(refMs);
  const liveShift = getActiveShift(refMs);
  const activeShift = input.selectedShift === "AUTO" ? liveShift ?? "OFF_SHIFT" : input.selectedShift;
  const fallbackHotel = input.selectedHotelId && input.selectedHotelId !== "ALL" ? input.selectedHotelId : input.scannerUser.hotelIds[0] ?? "ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */;
  const baseUnknown = (reason, extra) => ({
    result: "DENIED" /* DENIED */,
    reason,
    hotelId: fallbackHotel,
    sourceType: "UNKNOWN",
    sourceCategory: "Unrecognized",
    roomNumber: null,
    guestNumber: null,
    reservationCode: "",
    nationality: "",
    buffetType: null,
    paxCount: 0,
    shift: activeShift,
    gmt3Date,
    gmt3Time,
    ...extra
  });
  if (!normalizedSerial) {
    return baseUnknown("Illegal barcode: empty input.");
  }
  let matchedRoom;
  let matchedGuestNumber = null;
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
    const allRoomMatches = [];
    for (const room of input.rooms) {
      const hit = (room.guestBarcodes ?? []).find((g) => g.serial.toUpperCase() === normalizedSerial);
      if (hit) allRoomMatches.push({ room, guestNumber: hit.guestNumber });
    }
    if (allRoomMatches.length > 1) {
      const preferred = allRoomMatches.find(
        (m) => input.selectedHotelId && input.selectedHotelId !== "ALL" ? m.room.hotelId === input.selectedHotelId : canAccessHotel(input.scannerUser, m.room.hotelId)
      );
      if (preferred) {
        matchedRoom = preferred.room;
        matchedGuestNumber = preferred.guestNumber;
      }
    }
    const baseRoomMeta = {
      hotelId: matchedRoom.hotelId,
      sourceType: "ROOM",
      sourceCategory: `Room ${matchedRoom.roomNumber} \xB7 G${matchedGuestNumber ?? 1}`,
      roomNumber: matchedRoom.roomNumber,
      guestNumber: matchedGuestNumber ?? 1,
      reservationCode: matchedRoom.reservationCode,
      nationality: matchedRoom.nationality || "",
      buffetType: matchedRoom.buffetType,
      paxCount: 1
      // Individual barcode represents 1 guest
    };
    if (!canAccessHotel(input.scannerUser, matchedRoom.hotelId)) {
      return baseUnknown(
        `Rejected: Barcode belongs to ${HOTEL_CONFIGS[matchedRoom.hotelId].name}. Account not assigned to this hotel.`,
        baseRoomMeta
      );
    }
    if (input.selectedHotelId && input.selectedHotelId !== "ALL" && matchedRoom.hotelId !== input.selectedHotelId) {
      return baseUnknown(
        `Rejected: Wrong hotel desk \u2014 pass belongs to ${HOTEL_CONFIGS[matchedRoom.hotelId].name}.`,
        baseRoomMeta
      );
    }
    if (matchedRoom.status !== "CHECKED_IN" /* CHECKED_IN */) {
      return baseUnknown(
        `Rejected: Room ${matchedRoom.roomNumber} is currently ${matchedRoom.status === "CHECKED_OUT" /* CHECKED_OUT */ ? "checked out" : "vacant"}.`,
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
    if (activeShift === "OFF_SHIFT") {
      return baseUnknown(
        "Rejected: Restaurant is outside dining shift hours (Breakfast 06\u201310, Lunch 12\u201316, Iftar 17\u201319, Dinner 19\u201300, Suhoor 01\u201305 GMT+3).",
        { ...baseRoomMeta, shift: "OFF_SHIFT" }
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
    const baseGuestShifts = matchedGuestEntry ? getGuestAllowedShifts(matchedGuestEntry, matchedRoom.allowedShifts) : matchedRoom.allowedShifts;
    const guestAllowedShifts = getDateAllowedShifts(
      baseGuestShifts,
      matchedRoom.checkInDate,
      matchedRoom.checkOutDate,
      gmt3Date
    );
    if (!guestAllowedShifts.includes(activeShift)) {
      const ruleHint = matchedRoom.checkInDate < matchedRoom.checkOutDate && gmt3Date === matchedRoom.checkInDate ? "check-in day starts at Iftar/Dinner" : matchedRoom.checkInDate < matchedRoom.checkOutDate && gmt3Date === matchedRoom.checkOutDate ? "check-out day ends after Lunch (Suhoor/Breakfast/Lunch only)" : `eligible: ${guestAllowedShifts.map((s) => getShiftLabel(s)).join(", ") || "none"}`;
      return baseUnknown(
        `Rejected: Room ${matchedRoom.roomNumber} Guest ${matchedGuestNumber ?? 1} is not eligible for ${getShiftLabel(
          activeShift
        )} shift (${ruleHint}).`,
        baseRoomMeta
      );
    }
    const duplicate = input.existingScans.find(
      (s) => s.barcodeSerial.toUpperCase() === normalizedSerial && s.hotelId === matchedRoom.hotelId && s.gmt3Date === gmt3Date && s.shift === activeShift && s.result === "APPROVED" /* APPROVED */
    );
    if (duplicate) {
      return {
        ...baseRoomMeta,
        result: "DUPLICATE" /* DUPLICATE */,
        reason: `Rejected (Duplicate): Guest ${matchedGuestNumber ?? 1} of Room ${matchedRoom.roomNumber} already entered ${getShiftLabel(activeShift)} at ${duplicate.gmt3Time} GMT+3.`,
        shift: activeShift,
        gmt3Date,
        gmt3Time
      };
    }
    return {
      ...baseRoomMeta,
      result: "APPROVED" /* APPROVED */,
      reason: `Entry approved \xB7 Room ${matchedRoom.roomNumber} Guest ${matchedGuestNumber ?? 1}/${matchedRoom.paxCount} \xB7 ${matchedRoom.buffetType} Buffet \xB7 ${matchedRoom.nationality || "Guest"}`,
      shift: activeShift,
      gmt3Date,
      gmt3Time
    };
  }
  let matchedSpecial;
  let matchedSpecialGuestNum = null;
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
      sourceType: "SPECIAL",
      sourceCategory: `${catLabel} \xB7 G${matchedSpecialGuestNum ?? 1}`,
      roomNumber: null,
      guestNumber: matchedSpecialGuestNum ?? 1,
      reservationCode: matchedSpecial.reservationCode,
      nationality: matchedSpecial.nationality || "",
      buffetType: matchedSpecial.buffetType,
      paxCount: 1
    };
    if (!canAccessHotel(input.scannerUser, matchedSpecial.hotelId)) {
      return baseUnknown(
        `Rejected: Pass belongs to ${HOTEL_CONFIGS[matchedSpecial.hotelId].name}. Account not assigned to this hotel.`,
        baseSpecialMeta
      );
    }
    if (input.selectedHotelId && input.selectedHotelId !== "ALL" && matchedSpecial.hotelId !== input.selectedHotelId) {
      return baseUnknown(
        `Rejected: Wrong hotel desk \u2014 pass belongs to ${HOTEL_CONFIGS[matchedSpecial.hotelId].name}.`,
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
    if (activeShift === "OFF_SHIFT") {
      return baseUnknown(
        "Rejected: Restaurant is outside dining shift hours (Breakfast 06\u201310, Lunch 12\u201316, Iftar 17\u201319, Dinner 19\u201300, Suhoor 01\u201305 GMT+3).",
        { ...baseSpecialMeta, shift: "OFF_SHIFT" }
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
    const baseSpecialShifts = matchedSpecialEntry ? getGuestAllowedShifts(matchedSpecialEntry, matchedSpecial.allowedShifts) : matchedSpecial.allowedShifts;
    const specialAllowedShifts = getDateAllowedShifts(
      baseSpecialShifts,
      matchedSpecial.validFrom,
      matchedSpecial.validUntil,
      gmt3Date
    );
    if (!specialAllowedShifts.includes(activeShift)) {
      const ruleHint = matchedSpecial.validFrom < matchedSpecial.validUntil && gmt3Date === matchedSpecial.validFrom ? "start date begins at Iftar/Dinner" : matchedSpecial.validFrom < matchedSpecial.validUntil && gmt3Date === matchedSpecial.validUntil ? "end date ends after Lunch (Suhoor/Breakfast/Lunch only)" : `eligible: ${specialAllowedShifts.map((s) => getShiftLabel(s)).join(", ") || "none"}`;
      return baseUnknown(
        `Rejected: ${catLabel} pass is not valid for ${getShiftLabel(activeShift)} shift (${ruleHint}).`,
        baseSpecialMeta
      );
    }
    const duplicate = input.existingScans.find(
      (s) => s.barcodeSerial.toUpperCase() === normalizedSerial && s.hotelId === matchedSpecial.hotelId && s.gmt3Date === gmt3Date && s.shift === activeShift && s.result === "APPROVED" /* APPROVED */
    );
    if (duplicate) {
      return {
        ...baseSpecialMeta,
        result: "DUPLICATE" /* DUPLICATE */,
        reason: `Rejected (Duplicate): ${catLabel} Guest ${matchedSpecialGuestNum ?? 1} already entered ${getShiftLabel(
          activeShift
        )} at ${duplicate.gmt3Time} GMT+3.`,
        shift: activeShift,
        gmt3Date,
        gmt3Time
      };
    }
    return {
      ...baseSpecialMeta,
      result: "APPROVED" /* APPROVED */,
      reason: `Entry approved \xB7 ${catLabel} Guest ${matchedSpecialGuestNum ?? 1}/${matchedSpecial.paxCount} \xB7 ${matchedSpecial.buffetType} Buffet \xB7 ${matchedSpecial.nationality || "Guest"}`,
      shift: activeShift,
      gmt3Date,
      gmt3Time
    };
  }
  return baseUnknown(
    `Illegal barcode "${normalizedSerial}": not found, deleted, or invalidated. Do not allow entry.`
  );
}
function computeShiftReportBreakdown(params) {
  const refMs = params.referenceUtcMs ?? Date.now();
  return SHIFTS.map((shift) => {
    const status = getShiftStatusForDate(shift, params.reportDate, refMs);
    let eligibleIndonesian = 0;
    let eligibleArabic = 0;
    for (const r of params.rooms) {
      if (r.status === "CHECKED_IN" /* CHECKED_IN */ && r.checkInDate && r.checkOutDate && params.reportDate >= r.checkInDate && params.reportDate <= r.checkOutDate) {
        const entries = r.guestBarcodes ?? [];
        const eligiblePaxForShift = entries.length > 0 ? entries.filter(
          (g) => getDateAllowedShifts(
            getGuestAllowedShifts(g, r.allowedShifts),
            r.checkInDate,
            r.checkOutDate,
            params.reportDate
          ).includes(shift.id)
        ).length : getDateAllowedShifts(r.allowedShifts, r.checkInDate, r.checkOutDate, params.reportDate).includes(shift.id) ? r.paxCount : 0;
        if (eligiblePaxForShift > 0) {
          if (r.buffetType === "Indonesian" /* INDONESIAN */) eligibleIndonesian += eligiblePaxForShift;
          else eligibleArabic += eligiblePaxForShift;
        }
      }
    }
    for (const sp of params.specialBarcodes) {
      if (sp.isActive && params.reportDate >= sp.validFrom && params.reportDate <= sp.validUntil) {
        const entries = sp.guestBarcodes ?? [];
        const eligiblePaxForShift = entries.length > 0 ? entries.filter(
          (g) => getDateAllowedShifts(
            getGuestAllowedShifts(g, sp.allowedShifts),
            sp.validFrom,
            sp.validUntil,
            params.reportDate
          ).includes(shift.id)
        ).length : getDateAllowedShifts(sp.allowedShifts, sp.validFrom, sp.validUntil, params.reportDate).includes(shift.id) ? sp.paxCount : 0;
        if (eligiblePaxForShift > 0) {
          if (sp.buffetType === "Indonesian" /* INDONESIAN */) eligibleIndonesian += eligiblePaxForShift;
          else eligibleArabic += eligiblePaxForShift;
        }
      }
    }
    const shiftScans = params.scans.filter((s) => s.gmt3Date === params.reportDate && s.shift === shift.id);
    const approved = shiftScans.filter((s) => s.result === "APPROVED" /* APPROVED */);
    const servedIndonesian = approved.filter((s) => s.buffetType === "Indonesian" /* INDONESIAN */).reduce((sum, s) => sum + s.paxCount, 0);
    const servedArabic = approved.filter((s) => s.buffetType === "Arabic" /* ARABIC */).reduce((sum, s) => sum + s.paxCount, 0);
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
      duplicateScans: shiftScans.filter((s) => s.result === "DUPLICATE" /* DUPLICATE */).length,
      rejectedScans: shiftScans.filter((s) => s.result === "DENIED" /* DENIED */).length
    };
  });
}
function addDaysToDateKey(dateKey, deltaDays) {
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}
function getDateRangeKeys(startDate, endDate) {
  if (!startDate || !endDate || startDate > endDate) return [];
  const keys = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 180) {
    keys.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
    guard += 1;
  }
  return keys;
}
function pruneAuditLogsByRetention(logs, referenceUtcMs = Date.now(), retentionDays = AUDIT_RETENTION_DAYS) {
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
function computeEligibleGuestsReport(params) {
  const { reportDate, mealFilter, rooms, specialBarcodes } = params;
  const buffetFilter = params.buffetFilter ?? "ALL";
  const sourceFilter = params.sourceFilter ?? "ALL";
  const rows = [];
  let breakfastGuests = 0;
  let lunchGuests = 0;
  let dinnerGuests = 0;
  let iftarGuests = 0;
  let suhoorGuests = 0;
  if (sourceFilter === "ALL" || sourceFilter === "ROOM") {
    const activeRooms = rooms.filter((r) => {
      if (r.status !== "CHECKED_IN" /* CHECKED_IN */) return false;
      if (!r.checkInDate || !r.checkOutDate) return false;
      if (reportDate < r.checkInDate || reportDate > r.checkOutDate) return false;
      if (buffetFilter !== "ALL" && r.buffetType !== buffetFilter) return false;
      return true;
    }).slice().sort((a, b) => a.hotelId.localeCompare(b.hotelId) || a.roomNumber - b.roomNumber);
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
          )
        }));
        const matchingScoped = dateScopedEntries.filter(
          (x) => mealFilter === "ALL" ? x.effectiveShifts.length > 0 : x.effectiveShifts.includes(mealFilter)
        );
        if (matchingScoped.length === 0) continue;
        for (const item of matchingScoped) {
          if (item.effectiveShifts.includes("BREAKFAST" /* BREAKFAST */)) breakfastGuests += 1;
          if (item.effectiveShifts.includes("LUNCH" /* LUNCH */)) lunchGuests += 1;
          if (item.effectiveShifts.includes("DINNER" /* DINNER */)) dinnerGuests += 1;
          if (item.effectiveShifts.includes("IFTAR" /* IFTAR */)) iftarGuests += 1;
          if (item.effectiveShifts.includes("SUHOOR" /* SUHOOR */)) suhoorGuests += 1;
        }
        const effectiveEntries = matchingScoped.map((x) => ({
          ...x.entry,
          allowedShifts: x.effectiveShifts
        }));
        const unionShifts = getUniqueShiftUnion(effectiveEntries, []);
        rows.push({
          id: `elig-room-${r.id}`,
          hotelId: r.hotelId,
          hotelName: HOTEL_CONFIGS[r.hotelId].name,
          sourceType: "ROOM",
          label: `Room ${r.roomNumber}`,
          nationality: r.nationality || "Guest",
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
          notes: r.notes || ""
        });
      } else {
        const effectiveShifts = getDateAllowedShifts(r.allowedShifts, r.checkInDate, r.checkOutDate, reportDate);
        if (effectiveShifts.length === 0) continue;
        if (mealFilter !== "ALL" && !effectiveShifts.includes(mealFilter)) continue;
        if (effectiveShifts.includes("BREAKFAST" /* BREAKFAST */)) breakfastGuests += r.paxCount;
        if (effectiveShifts.includes("LUNCH" /* LUNCH */)) lunchGuests += r.paxCount;
        if (effectiveShifts.includes("DINNER" /* DINNER */)) dinnerGuests += r.paxCount;
        if (effectiveShifts.includes("IFTAR" /* IFTAR */)) iftarGuests += r.paxCount;
        if (effectiveShifts.includes("SUHOOR" /* SUHOOR */)) suhoorGuests += r.paxCount;
        rows.push({
          id: `elig-room-${r.id}`,
          hotelId: r.hotelId,
          hotelName: HOTEL_CONFIGS[r.hotelId].name,
          sourceType: "ROOM",
          label: `Room ${r.roomNumber}`,
          nationality: r.nationality || "Guest",
          buffetType: r.buffetType,
          paxCount: r.paxCount,
          checkInDate: r.checkInDate,
          checkOutDate: r.checkOutDate,
          allowedShifts: effectiveShifts,
          mealSummary: effectiveShifts.map((s) => getShiftLabel(s)).join(" / "),
          isHybrid: false,
          barcodes: [],
          notes: r.notes || ""
        });
      }
    }
  }
  if (sourceFilter === "ALL" || sourceFilter === "SPECIAL") {
    const activeSpecials = specialBarcodes.filter((sp) => {
      if (!sp.isActive) return false;
      if (reportDate < sp.validFrom || reportDate > sp.validUntil) return false;
      if (buffetFilter !== "ALL" && sp.buffetType !== buffetFilter) return false;
      return true;
    }).slice().sort((a, b) => a.hotelId.localeCompare(b.hotelId) || a.category.localeCompare(b.category));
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
          )
        }));
        const matchingScoped = dateScopedEntries.filter(
          (x) => mealFilter === "ALL" ? x.effectiveShifts.length > 0 : x.effectiveShifts.includes(mealFilter)
        );
        if (matchingScoped.length === 0) continue;
        for (const item of matchingScoped) {
          if (item.effectiveShifts.includes("BREAKFAST" /* BREAKFAST */)) breakfastGuests += 1;
          if (item.effectiveShifts.includes("LUNCH" /* LUNCH */)) lunchGuests += 1;
          if (item.effectiveShifts.includes("DINNER" /* DINNER */)) dinnerGuests += 1;
          if (item.effectiveShifts.includes("IFTAR" /* IFTAR */)) iftarGuests += 1;
          if (item.effectiveShifts.includes("SUHOOR" /* SUHOOR */)) suhoorGuests += 1;
        }
        const effectiveEntries = matchingScoped.map((x) => ({
          ...x.entry,
          allowedShifts: x.effectiveShifts
        }));
        const unionShifts = getUniqueShiftUnion(effectiveEntries, []);
        rows.push({
          id: `elig-sp-${sp.id}`,
          hotelId: sp.hotelId,
          hotelName: HOTEL_CONFIGS[sp.hotelId].name,
          sourceType: "SPECIAL",
          label: `${getSpecialCategoryLabel(sp.category)} (${getSpecialCategoryCode(sp.category)})`,
          nationality: sp.nationality || "Guest",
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
          notes: sp.notes || ""
        });
      } else {
        const effectiveShifts = getDateAllowedShifts(sp.allowedShifts, sp.validFrom, sp.validUntil, reportDate);
        if (effectiveShifts.length === 0) continue;
        if (mealFilter !== "ALL" && !effectiveShifts.includes(mealFilter)) continue;
        if (effectiveShifts.includes("BREAKFAST" /* BREAKFAST */)) breakfastGuests += sp.paxCount;
        if (effectiveShifts.includes("LUNCH" /* LUNCH */)) lunchGuests += sp.paxCount;
        if (effectiveShifts.includes("DINNER" /* DINNER */)) dinnerGuests += sp.paxCount;
        if (effectiveShifts.includes("IFTAR" /* IFTAR */)) iftarGuests += sp.paxCount;
        if (effectiveShifts.includes("SUHOOR" /* SUHOOR */)) suhoorGuests += sp.paxCount;
        rows.push({
          id: `elig-sp-${sp.id}`,
          hotelId: sp.hotelId,
          hotelName: HOTEL_CONFIGS[sp.hotelId].name,
          sourceType: "SPECIAL",
          label: `${getSpecialCategoryLabel(sp.category)} (${getSpecialCategoryCode(sp.category)})`,
          nationality: sp.nationality || "Guest",
          buffetType: sp.buffetType,
          paxCount: sp.paxCount,
          checkInDate: sp.validFrom,
          checkOutDate: sp.validUntil,
          allowedShifts: effectiveShifts,
          mealSummary: effectiveShifts.map((s) => getShiftLabel(s)).join(" / "),
          isHybrid: false,
          barcodes: [],
          notes: sp.notes || ""
        });
      }
    }
  }
  const roomRows = rows.filter((r) => r.sourceType === "ROOM");
  const specialRows = rows.filter((r) => r.sourceType === "SPECIAL");
  const summary = {
    totalRecords: rows.length,
    totalEligibleGuests: rows.reduce((s, r) => s + r.paxCount, 0),
    roomGuests: roomRows.reduce((s, r) => s + r.paxCount, 0),
    specialGuests: specialRows.reduce((s, r) => s + r.paxCount, 0),
    roomCount: roomRows.length,
    specialCount: specialRows.length,
    indonesianGuests: rows.filter((r) => r.buffetType === "Indonesian" /* INDONESIAN */).reduce((s, r) => s + r.paxCount, 0),
    arabicGuests: rows.filter((r) => r.buffetType === "Arabic" /* ARABIC */).reduce((s, r) => s + r.paxCount, 0),
    breakfastGuests,
    lunchGuests,
    dinnerGuests,
    iftarGuests,
    suhoorGuests
  };
  return {
    reportDate,
    mealFilter,
    rows,
    summary
  };
}
function computeDailyGuestSummary(params) {
  const { startDate, endDate, rooms, specialBarcodes, scans } = params;
  const dateKeys = getDateRangeKeys(startDate, endDate);
  const refMs = params.referenceUtcMs ?? Date.now();
  const days = dateKeys.map((date) => {
    const activeRooms = rooms.filter(
      (r) => r.status === "CHECKED_IN" /* CHECKED_IN */ && r.checkInDate && r.checkOutDate && date >= r.checkInDate && date <= r.checkOutDate
    );
    const activeSpecials = specialBarcodes.filter(
      (sp) => sp.isActive && sp.validFrom && sp.validUntil && date >= sp.validFrom && date <= sp.validUntil
    );
    const eligDay = computeEligibleGuestsReport({
      reportDate: date,
      mealFilter: "ALL",
      rooms,
      specialBarcodes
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
      referenceUtcMs: refMs
    });
    const bf = shifts.find((s) => s.shift === "BREAKFAST" /* BREAKFAST */);
    const ln = shifts.find((s) => s.shift === "LUNCH" /* LUNCH */);
    const dn = shifts.find((s) => s.shift === "DINNER" /* DINNER */);
    const ift = shifts.find((s) => s.shift === "IFTAR" /* IFTAR */);
    const suh = shifts.find((s) => s.shift === "SUHOOR" /* SUHOOR */);
    const dayScans = scans.filter((s) => s.gmt3Date === date);
    const totalMealSlotsEligible = bf.eligibleGuests + ln.eligibleGuests + dn.eligibleGuests + ift.eligibleGuests + suh.eligibleGuests;
    const totalServed = bf.servedGuests + ln.servedGuests + dn.servedGuests + ift.servedGuests + suh.servedGuests;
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
      duplicateScans: dayScans.filter((s) => s.result === "DUPLICATE" /* DUPLICATE */).length,
      rejectedScans: dayScans.filter((s) => s.result === "DENIED" /* DENIED */).length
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
    sumRejected: days.reduce((s, d) => s + d.rejectedScans, 0)
  };
  return { startDate, endDate, days, totals };
}

// src/lib/printJob.ts
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function buildBarcodeSvgMarkup(value, height = 46) {
  const encoded = encodeCode128B(value, 10);
  const bars = encoded.bars.map((bar) => `<rect x="${bar.x}" y="0" width="${bar.width}" height="${height}" fill="#0F172A" />`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Barcode ${escapeHtml(
    encoded.text
  )}" viewBox="0 0 ${encoded.totalModules} ${height}" preserveAspectRatio="none" class="barcode-svg"><rect x="0" y="0" width="${encoded.totalModules}" height="${height}" fill="#FFFFFF" />${bars}</svg>`;
}
function buildPrintableStickersHtml(items, options = {}) {
  const title = options.title || `EWAA Barcode Labels (${items.length} x 75x50mm)`;
  const autoPrint = options.autoPrint !== false;
  const nonceAttr = options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : "";
  const labels = {
    guest: "Guest",
    buffet: "Buffet",
    nationality: "Nationality",
    mealEligible: "Meal Eligible",
    checkIn: "Check-In",
    pax: "Pax",
    toolbarSub: "Exact 75mm \xD7 50mm sticker layout \xB7 Select your printer in the dialog box (Scale: 100% / Margins: None)",
    printBtn: `Print ${items.length} Label${items.length === 1 ? "" : "s"}`,
    closeBtn: "Close"
  };
  const stickersHtml = items.map((item) => {
    const hotel = getHotelConfig(item.hotelId);
    const hotelDisplay = hotel.name;
    const mealEligible = item.allowedShifts.map((s) => getShiftLabel(s)).join(" / ");
    const buffetDisplay = item.buffetType;
    const checkInDisplay = formatDdMmYy(item.checkInDate);
    const svgMarkup = buildBarcodeSvgMarkup(item.barcodeSerial, 46);
    return `<section class="sticker" dir="ltr" aria-label="${escapeHtml(item.categoryLabel)} ${labels.guest} ${item.guestNumber}">
  <div class="top">
    <p class="hotel">${escapeHtml(hotelDisplay)}</p>
    <p class="sub">${escapeHtml(item.categoryLabel)} &middot; ${labels.guest} ${item.guestNumber}/${item.totalGuests}</p>
  </div>
  <div class="barcode-wrap" dir="ltr">
    ${svgMarkup}
    <p class="serial">${escapeHtml(item.barcodeSerial)}</p>
  </div>
  <div class="meta">
    <div class="row"><span class="k">${labels.buffet}:</span><span class="v">${escapeHtml(buffetDisplay)}</span></div>
    <div class="row"><span class="k">${labels.nationality}:</span><span class="v">${escapeHtml(item.nationality)}</span></div>
    <div class="row full"><span class="k">${labels.mealEligible}:</span><span class="v">${escapeHtml(mealEligible)}</span></div>
    <div class="footer">
      <span><span class="k">${labels.checkIn}: </span><span class="mono v" dir="ltr" style="display:inline-block">${escapeHtml(checkInDisplay)}</span></span>
      <span><span class="k">${labels.pax}: </span><span class="v">${item.totalGuests}</span></span>
    </div>
  </div>
</section>`;
  }).join("\n");
  const scriptBody = `${autoPrint ? `window.addEventListener('load', function () {
  window.setTimeout(function () {
    try { window.focus(); window.print(); } catch (e) {}
  }, 180);
});` : ""}
var printBtn = document.getElementById('btn-print-now');
if (printBtn) {
  printBtn.addEventListener('click', function () {
    try { window.focus(); window.print(); } catch (e) {}
  });
}
var closeBtn = document.getElementById('btn-close-tab');
if (closeBtn) {
  closeBtn.addEventListener('click', function () {
    window.close();
  });
}`;
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: 75mm 50mm;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html, body {
    margin: 0;
    padding: 0;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    color: #0F172A;
    background: #F1F5F9;
  }
  p {
    margin: 0;
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 20px;
    background: #FFFFFF;
    border-bottom: 1px solid #E2E8F0;
  }
  .toolbar-title {
    font-size: 14px;
    font-weight: 700;
    color: #0F172A;
  }
  .toolbar-sub {
    font-size: 12px;
    color: #64748B;
    margin-top: 2px;
  }
  .toolbar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .btn {
    appearance: none;
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    color: #0F172A;
    border-radius: 8px;
    padding: 8px 14px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-primary {
    border-color: #9F1239;
    background: #9F1239;
    color: #FFFFFF;
  }
  .btn-primary:hover {
    background: #881337;
  }
  .btn:hover {
    opacity: 0.94;
  }
  .sheet {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 16px;
    padding: 24px;
  }
  .sticker {
    width: 75mm;
    height: 50mm;
    padding: 2.8mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    background: #FFFFFF;
    border: 1px solid #CBD5E1;
    border-radius: 4px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  }
  .top {
    text-align: center;
    border-bottom: 1px solid #0F172A;
    padding-bottom: 1.2mm;
  }
  .hotel {
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 1;
    text-transform: uppercase;
  }
  .sub {
    font-size: 6.4pt;
    color: #334155;
    line-height: 1.2;
    margin-top: 0.7mm;
  }
  .barcode-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    margin: 1mm 0;
  }
  .barcode-svg {
    width: 100%;
    height: 46px;
    display: block;
  }
  .serial {
    margin-top: 0.8mm;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 7.5pt;
    font-weight: 600;
    letter-spacing: 0.06em;
    line-height: 1;
    color: #0F172A;
    font-variant-numeric: tabular-nums;
  }
  .meta {
    border-top: 1px solid #CBD5E1;
    padding-top: 1.2mm;
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 2mm;
    row-gap: 0.8mm;
    font-size: 6.4pt;
    line-height: 1.2;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 4px;
    min-width: 0;
  }
  .row.full {
    grid-column: 1 / -1;
  }
  .k {
    color: #475569;
    flex-shrink: 0;
  }
  .v {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-variant-numeric: tabular-nums;
  }
  .footer {
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
    gap: 4px;
    border-top: 1px dotted #CBD5E1;
    padding-top: 0.6mm;
    font-variant-numeric: tabular-nums;
  }
  @media print {
    html, body {
      width: 75mm !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #FFFFFF !important;
    }
    .no-print {
      display: none !important;
    }
    .sheet {
      display: block !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .sticker {
      width: 75mm !important;
      height: 50mm !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      margin: 0 !important;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sticker:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  }
</style>
</head>
<body>
<header class="toolbar no-print">
  <div>
    <div class="toolbar-title">${escapeHtml(title)}</div>
    <div class="toolbar-sub">${escapeHtml(labels.toolbarSub)}</div>
  </div>
  <div class="toolbar-actions">
    <button type="button" id="btn-print-now" class="btn btn-primary">${escapeHtml(labels.printBtn)}</button>
    <button type="button" id="btn-close-tab" class="btn">${escapeHtml(labels.closeBtn)}</button>
  </div>
</header>
<main class="sheet">
${stickersHtml}
</main>
<script${nonceAttr}>
${scriptBody}
</script>
</body>
</html>`;
}

// server/store.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// server/users.ts
import crypto from "node:crypto";

// src/lib/passwordHash.ts
var PASSWORD_ALGO = "pbkdf2_sha256";
var PBKDF2_ITERATIONS = 1e5;
var PBKDF2_KEY_LEN_BYTES = 32;

// server/users.ts
function hashPassword(password, providedSaltHex) {
  const salt = providedSaltHex && /^[a-fA-F0-9]{16,128}$/.test(providedSaltHex) ? providedSaltHex.toLowerCase() : crypto.randomBytes(16).toString("hex");
  const saltBuf = Buffer.from(salt, "hex");
  const hash = crypto.pbkdf2Sync(password, saltBuf, PBKDF2_ITERATIONS, PBKDF2_KEY_LEN_BYTES, "sha256").toString("hex");
  return { algo: PASSWORD_ALGO, salt, hash };
}
function verifyPassword(password, salt, expectedHashHex, algo) {
  if (!password || !salt || !expectedHashHex) return false;
  try {
    const expected = Buffer.from(expectedHashHex, "hex");
    const usePbkdf2 = algo === PASSWORD_ALGO || expected.length === PBKDF2_KEY_LEN_BYTES;
    const derived = usePbkdf2 ? crypto.pbkdf2Sync(password, Buffer.from(salt, "hex"), PBKDF2_ITERATIONS, expected.length, "sha256") : crypto.scryptSync(password, salt, expected.length);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// server/store.ts
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
);
var DATA_DIR = IS_SERVERLESS ? path.resolve("/tmp", "ewaa-data") : path.resolve(process.cwd(), "data");
var STORE_PATH = path.resolve(DATA_DIR, "ewaa-store.json");
var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
var SESSION_SIGNING_KEY = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16 ? process.env.SESSION_SECRET : crypto2.randomBytes(32).toString("hex");
var revokedTokenHashes = /* @__PURE__ */ new Map();
var userRevokedBefore = /* @__PURE__ */ new Map();
function hashToken(token) {
  return crypto2.createHash("sha256").update(token).digest("hex");
}
function pruneRevocations(now = Date.now()) {
  for (const [key, exp] of revokedTokenHashes.entries()) {
    if (now > exp) revokedTokenHashes.delete(key);
  }
}
function signSessionPayload(payloadB64) {
  return crypto2.createHmac("sha256", SESSION_SIGNING_KEY).update(payloadB64).digest("base64url");
}
function listPublicUsers() {
  const db = loadDb();
  return db.users.map(toPublicUser);
}
function listAllowedPublicUsers() {
  return listPublicUsers();
}
function toPublicUser(user) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    hotelIds: [...user.hotelIds],
    isActive: user.isActive,
    isSystemProtected: user.isSystemProtected || isProtectedAdminUsername(user.username),
    createdAt: user.createdAt
  };
}
function appendAuditLog(db, entry) {
  const nowMs = Date.now();
  db.auditLogs.push({
    id: `aud-${nowMs}-${Math.floor(Math.random() * 1e4)}`,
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
    createdAtIso: new Date(nowMs).toISOString()
  });
  db.auditLogs = pruneAuditLogsByRetention(db.auditLogs, nowMs, AUDIT_RETENTION_DAYS);
  if (db.auditLogs.length > 5e4) {
    db.auditLogs = db.auditLogs.slice(-5e4);
  }
}
function buildInitialSeed() {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const rooms = [];
  for (const hotelId of ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */, "AL_MANARA" /* AL_MANARA */]) {
    for (const slot of getHotelRoomNumbers(hotelId)) {
      rooms.push({
        id: slot.id,
        hotelId,
        roomNumber: slot.roomNumber,
        floor: slot.floor,
        status: "VACANT" /* VACANT */,
        nationality: "",
        buffetType: "Arabic" /* ARABIC */,
        paxCount: 0,
        checkInDate: "",
        checkOutDate: "",
        reservationCode: "",
        barcodeSerial: null,
        guestBarcodes: [],
        printRecordId: null,
        serialVersion: 0,
        allowedShifts: [...REGULAR_SHIFTS],
        notes: "",
        updatedAt: nowIso,
        updatedBy: "system"
      });
    }
  }
  return {
    rooms,
    specialBarcodes: [],
    printRecords: [],
    auditLogs: [],
    scans: []
  };
}
var cachedDb = null;
function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch (err) {
    console.error("Unable to ensure data directory (continuing in memory):", err);
  }
}
function loadDb() {
  if (cachedDb) return cachedDb;
  ensureDataDir();
  let existingUsers = [];
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users)) {
        existingUsers = parsed.users.map(
          (u) => u.isSystemProtected ? { ...u, isSystemProtected: true, role: "superadmin" /* SUPERADMIN */, isActive: true } : u
        );
      }
      if (parsed && parsed.version === 4 && Array.isArray(parsed.rooms) && Array.isArray(parsed.printRecords) && Array.isArray(parsed.auditLogs)) {
        const prunedLogs = pruneAuditLogsByRetention(parsed.auditLogs, Date.now(), AUDIT_RETENTION_DAYS);
        cachedDb = {
          version: 4,
          users: existingUsers,
          rooms: parsed.rooms,
          specialBarcodes: parsed.specialBarcodes ?? [],
          printRecords: parsed.printRecords,
          auditLogs: prunedLogs,
          scans: parsed.scans ?? [],
          specialSeq: parsed.specialSeq ?? 1
        };
        if (prunedLogs.length !== parsed.auditLogs.length) {
          saveDb(cachedDb);
        }
        return cachedDb;
      }
    }
  } catch (err) {
    console.error("Failed to read store, re-initializing:", err);
  }
  const seed = buildInitialSeed();
  cachedDb = {
    version: 4,
    users: existingUsers,
    rooms: seed.rooms,
    specialBarcodes: [],
    printRecords: [],
    auditLogs: [],
    scans: [],
    specialSeq: 1
  };
  saveDb(cachedDb);
  return cachedDb;
}
function saveDb(db) {
  cachedDb = db;
  try {
    ensureDataDir();
    const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.${Math.floor(Math.random() * 1e4)}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error("Unable to persist store to disk (kept in memory):", err);
  }
}
function isAdminInitialized() {
  const db = loadDb();
  return db.users.some(
    (u) => u.role === "superadmin" /* SUPERADMIN */ && u.isActive && Boolean(u.passwordSalt) && Boolean(u.passwordHash)
  );
}
function bootstrapAdminAccount(usernameInput, password, fullName) {
  if (isAdminInitialized()) {
    throw new Error("Admin account is already created. Please sign in.");
  }
  const username = usernameInput.trim().toLowerCase();
  if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw new Error("Username must be 3\u201340 characters (letters, numbers, ., _, -).");
  }
  const db = loadDb();
  const { algo, salt, hash } = hashPassword(password);
  const adminUser = {
    id: `user-root-${Date.now()}`,
    username,
    fullName: fullName && fullName.trim() || username,
    role: "superadmin" /* SUPERADMIN */,
    hotelIds: ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */, "AL_MANARA" /* AL_MANARA */],
    isActive: true,
    isSystemProtected: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    passwordAlgo: algo,
    passwordSalt: salt,
    passwordHash: hash
  };
  db.users = [adminUser];
  saveDb(db);
  return adminUser;
}
function authenticateUser(usernameInput, passwordInput) {
  const username = usernameInput.trim().toLowerCase();
  if (!username || !passwordInput) return null;
  const db = loadDb();
  const user = db.users.find((u) => u.username.toLowerCase() === username);
  if (!user || !user.isActive) return null;
  if (!verifyPassword(passwordInput, user.passwordSalt, user.passwordHash, user.passwordAlgo)) return null;
  return user;
}
function replaceSyncedUsers(syncedUsers) {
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
    role: u.isSystemProtected ? "superadmin" /* SUPERADMIN */ : u.role,
    isActive: u.isSystemProtected ? true : Boolean(u.isActive)
  }));
  saveDb(db);
}
function createSession(userId) {
  const now = Date.now();
  const payload = {
    uid: userId,
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto2.randomBytes(16).toString("base64url")
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signSessionPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}
function getSessionUser(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;
  const expectedSig = signSessionPayload(payloadB64);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto2.timingSafeEqual(a, b)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const now = Date.now();
  if (typeof payload.uid !== "string" || typeof payload.exp !== "number" || typeof payload.iat !== "number") {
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
function revokeSession(token) {
  if (!token) return;
  pruneRevocations();
  revokedTokenHashes.set(hashToken(token), Date.now() + SESSION_TTL_MS);
}
function revokeUserSessions(userId) {
  userRevokedBefore.set(userId, Date.now());
}
var SYSTEM_AUTO_ACTOR = {
  username: "system",
  fullName: "Auto Checkout (15:00 GMT+3)",
  role: "superadmin" /* SUPERADMIN */
};
function runAutoCheckoutExpired(db, nowMs = Date.now()) {
  let expiredCount = 0;
  const nowIso = new Date(nowMs).toISOString();
  for (const room of db.rooms) {
    if (room.status === "CHECKED_IN" /* CHECKED_IN */ && isStayExpiredAfter1500(room.checkOutDate, nowMs)) {
      const removedBarcodes = (room.guestBarcodes ?? []).map((g) => g.serial);
      const oldCheckOut = room.checkOutDate;
      const oldPax = room.paxCount;
      const oldNationality = room.nationality;
      if (room.printRecordId) {
        db.printRecords = db.printRecords.filter((p) => p.id !== room.printRecordId);
      }
      room.status = "VACANT" /* VACANT */;
      room.nationality = "";
      room.buffetType = "Arabic" /* ARABIC */;
      room.paxCount = 0;
      room.checkInDate = "";
      room.checkOutDate = "";
      room.reservationCode = "";
      room.barcodeSerial = null;
      room.guestBarcodes = [];
      room.printRecordId = null;
      room.serialVersion += 1;
      room.allowedShifts = [...REGULAR_SHIFTS];
      room.notes = "";
      room.updatedAt = nowIso;
      room.updatedBy = "system";
      appendAuditLog(db, {
        action: "CHECK_OUT" /* CHECK_OUT */,
        hotelId: room.hotelId,
        roomId: room.id,
        roomNumber: room.roomNumber,
        actor: SYSTEM_AUTO_ACTOR,
        target: `Room ${room.roomNumber}`,
        details: `Auto checkout after 15:00 GMT+3 (checkout date ${oldCheckOut}, ${oldPax} pax, ${oldNationality || "Guest"}). Room released to empty.`,
        snapshot: {
          paxCount: oldPax,
          nationality: oldNationality || "Guest",
          checkOutDate: oldCheckOut,
          deletedBarcodes: removedBarcodes
        }
      });
      expiredCount += 1;
    }
  }
  const remainingSpecials = [];
  for (const sp of db.specialBarcodes) {
    if (isStayExpiredAfter1500(sp.validUntil, nowMs)) {
      if (sp.printRecordId) {
        db.printRecords = db.printRecords.filter((p) => p.id !== sp.printRecordId);
      }
      appendAuditLog(db, {
        action: "DELETE_SPECIAL" /* DELETE_SPECIAL */,
        hotelId: sp.hotelId,
        actor: SYSTEM_AUTO_ACTOR,
        target: `${getSpecialCategoryLabel(sp.category)}`,
        details: `Auto-expired special pass after 15:00 GMT+3 (end date ${sp.validUntil}, ${sp.paxCount} pax).`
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
function getServerClockPayload() {
  const nowMs = Date.now();
  return {
    utcNowMs: nowMs,
    gmt3Date: getGmt3DateKey(nowMs),
    gmt3Time: getGmt3TimeString(nowMs),
    gmt3NowIso: new Date(nowMs).toISOString()
  };
}

// server/firebaseToken.ts
import crypto3 from "node:crypto";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "gen-lang-client-0676168052",
  appId: "1:229136891091:web:1fe79cd103be7b0c372826",
  apiKey: "AIzaSyCJo-ljgGq9vytMjgOtWe0VK2jSbJURdP8",
  authDomain: "gen-lang-client-0676168052.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-ewaabarcodeprogr-cb7f38e4-a18c-4d61-a96d-fbbadd793e46",
  storageBucket: "gen-lang-client-0676168052.firebasestorage.app",
  messagingSenderId: "229136891091",
  measurementId: "",
  oAuthClientId: "229136891091-sh36qm9lntrt8baoi0qmgsf8fmhflero.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// server/firebaseToken.ts
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var AUTHORIZED_OWNER_EMAIL = "junoor.saudi@gmail.com";
var certCache = null;
async function fetchGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public certificates (HTTP ${res.status}).`);
  }
  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Math.max(Number(maxAgeMatch[1]), 60), 86400) : 3600;
  certCache = {
    certs,
    expiresAtMs: now + maxAgeSec * 1e3
  };
  return certs;
}
function decodeBase64UrlJson(segment) {
  const json = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(json);
}
async function verifyFirebaseOwnerToken(idToken) {
  const projectId = firebase_applet_config_default.projectId;
  if (!projectId) {
    throw new Error("Firebase projectId is not configured.");
  }
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid Firebase ID token format.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error("Malformed Firebase ID token.");
  }
  let header;
  let payload;
  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    throw new Error("Unable to parse Firebase ID token payload.");
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Unsupported Firebase ID token algorithm.");
  }
  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Firebase ID token signing key not recognized.");
  }
  const verifier = crypto3.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(signatureB64, "base64url");
  if (!verifier.verify(certPem, signature)) {
    throw new Error("Invalid Firebase ID token signature.");
  }
  const nowSec = Math.floor(Date.now() / 1e3);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    throw new Error("Firebase ID token does not match this project.");
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error("Invalid Firebase user subject.");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Firebase ID token has expired.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    throw new Error("Invalid Firebase ID token issued-at timestamp.");
  }
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const emailVerified = payload.email_verified === true;
  if (!emailVerified || email !== AUTHORIZED_OWNER_EMAIL) {
    throw new Error("Only the verified owner Google account can sync Firebase users.");
  }
  return {
    uid: payload.sub,
    email,
    emailVerified
  };
}

// server/app.ts
var VALID_HOTELS = new Set(Object.values(HotelId));
var VALID_ROLES = new Set(Object.values(UserRole));
var VALID_BUFFETS = new Set(Object.values(BuffetType));
var VALID_SHIFTS = new Set(Object.values(ShiftId));
var VALID_CATEGORIES = new Set(Object.values(SpecialCategory));
function isDateKey(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
}
function sanitizeText(v, maxLen) {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, maxLen);
}
function parseShifts(input) {
  if (!Array.isArray(input)) return [...REGULAR_SHIFTS];
  const valid = input.filter((s) => typeof s === "string" && VALID_SHIFTS.has(s));
  return valid.length > 0 ? Array.from(new Set(valid)) : [...REGULAR_SHIFTS];
}
function parseGuestMeals(input, fallbackShifts) {
  if (!Array.isArray(input) || input.length === 0) return void 0;
  return input.map((entry) => {
    if (!Array.isArray(entry)) return [...fallbackShifts];
    const valid = entry.filter((s) => typeof s === "string" && VALID_SHIFTS.has(s));
    return valid.length > 0 ? Array.from(new Set(valid)) : [...fallbackShifts];
  });
}
var SETUP_MODE_USER = {
  id: "__setup__",
  username: "setup",
  fullName: "Initial Setup",
  role: "superadmin" /* SUPERADMIN */,
  hotelIds: ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */, "AL_MANARA" /* AL_MANARA */],
  isActive: true,
  isSystemProtected: false,
  createdAt: (/* @__PURE__ */ new Date(0)).toISOString(),
  passwordSalt: "",
  passwordHash: ""
};
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  const token = header && header.startsWith("Bearer ") ? header.slice(7).trim() : void 0;
  const user = getSessionUser(token);
  if (!user) {
    if (!isAdminInitialized()) {
      req.user = SETUP_MODE_USER;
      req.authToken = void 0;
      next();
      return;
    }
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}
function requireSuperAdmin(req, res, next) {
  if (!req.user || !canManageUsers(req.user)) {
    res.status(403).json({ error: "Super Admin permission required." });
    return;
  }
  next();
}
function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "512kb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  loadDb();
  app.get("/api/auth/status", (_req, res) => {
    res.json({
      initialized: isAdminInitialized(),
      clock: getServerClockPayload()
    });
  });
  app.post("/api/auth/firebase-sync", async (req, res) => {
    try {
      const header = req.headers.authorization;
      const bearerToken = header && header.startsWith("Bearer ") ? header.slice(7).trim() : "";
      const idToken = bearerToken || (typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "");
      if (!idToken) {
        res.status(401).json({ error: "Firebase ID token is required to sync accounts." });
        return;
      }
      await verifyFirebaseOwnerToken(idToken);
      const rawUsers = req.body?.users;
      if (!Array.isArray(rawUsers) || rawUsers.length > 200) {
        res.status(400).json({ error: "Invalid users list for sync." });
        return;
      }
      const validated = [];
      const seenUsernames = /* @__PURE__ */ new Set();
      const seenIds = /* @__PURE__ */ new Set();
      for (const item of rawUsers) {
        if (!item || typeof item !== "object") continue;
        const id = typeof item.id === "string" ? item.id.trim() : "";
        const username = typeof item.username === "string" ? item.username.trim().toLowerCase() : "";
        const fullName = sanitizeText(item.fullName, 80);
        const role = typeof item.role === "string" && VALID_ROLES.has(item.role) ? item.role : null;
        const rawHotels = Array.isArray(item.hotelIds) ? item.hotelIds : [];
        const hotelIds = Array.from(
          new Set(rawHotels.filter((h) => typeof h === "string" && VALID_HOTELS.has(h)))
        );
        const isActive = Boolean(item.isActive);
        const isSystemProtected = Boolean(item.isSystemProtected);
        const passwordAlgo = item.passwordAlgo === "pbkdf2_sha256" ? "pbkdf2_sha256" : null;
        const passwordSalt = typeof item.passwordSalt === "string" ? item.passwordSalt.trim().toLowerCase() : "";
        const passwordHash = typeof item.passwordHash === "string" ? item.passwordHash.trim().toLowerCase() : "";
        const createdAt = typeof item.createdAt === "string" && item.createdAt.length >= 10 && item.createdAt.length <= 40 ? item.createdAt : (/* @__PURE__ */ new Date()).toISOString();
        if (!/^[a-zA-Z0-9_\-]{3,128}$/.test(id) || seenIds.has(id)) continue;
        if (!/^[a-z0-9._\-]{3,40}$/.test(username) || seenUsernames.has(username)) continue;
        if (!fullName || !role || !passwordAlgo) continue;
        if (!/^[a-f0-9]{16,128}$/.test(passwordSalt) || !/^[a-f0-9]{32,256}$/.test(passwordHash)) continue;
        if (role === "superadmin" /* SUPERADMIN */ && hotelIds.length !== 2) continue;
        if (role === "admin" /* ADMIN */ && hotelIds.length !== 1) continue;
        if (role === "scanner" /* SCANNER */ && (hotelIds.length < 1 || hotelIds.length > 2)) continue;
        seenIds.add(id);
        seenUsernames.add(username);
        validated.push({
          id,
          username,
          fullName,
          role: isSystemProtected ? "superadmin" /* SUPERADMIN */ : role,
          hotelIds,
          isActive: isSystemProtected ? true : isActive,
          isSystemProtected,
          createdAt,
          passwordAlgo,
          passwordSalt,
          passwordHash
        });
      }
      replaceSyncedUsers(validated);
      res.json({
        initialized: isAdminInitialized(),
        userCount: validated.length,
        clock: getServerClockPayload()
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : "Firebase authentication verification failed."
      });
    }
  });
  app.post("/api/auth/setup", (req, res) => {
    try {
      if (isAdminInitialized()) {
        res.status(409).json({ error: "Admin account is already created. Please sign in." });
        return;
      }
      const username = sanitizeText(req.body?.username, 40).toLowerCase();
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      const fullName = sanitizeText(req.body?.fullName, 80) || username || "Super Admin";
      if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
        res.status(400).json({ error: "Username must be 3\u201340 characters (letters, numbers, ., _, -)." });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: "Password must be between 6 and 128 characters." });
        return;
      }
      const admin = bootstrapAdminAccount(username, password, fullName);
      const token = createSession(admin.id);
      res.status(201).json({
        token,
        user: toPublicUser(admin),
        clock: getServerClockPayload()
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Setup failed." });
    }
  });
  app.post("/api/auth/login", (req, res) => {
    const username = sanitizeText(req.body?.username, 64);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!username || !password) {
      res.status(400).json({ error: "Username and password are required." });
      return;
    }
    const user = authenticateUser(username, password);
    if (!user) {
      res.status(401).json({ error: "Invalid username or password." });
      return;
    }
    const token = createSession(user.id);
    res.json({
      token,
      user: toPublicUser(user),
      clock: getServerClockPayload()
    });
  });
  app.post("/api/auth/logout", (req, res) => {
    const header = req.headers.authorization;
    const token = header && header.startsWith("Bearer ") ? header.slice(7).trim() : void 0;
    revokeSession(token);
    res.json({ ok: true });
  });
  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({
      user: toPublicUser(req.user),
      clock: getServerClockPayload()
    });
  });
  app.get("/api/dashboard", requireAuth, (req, res) => {
    const db = loadDb();
    const user = req.user;
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const gmt3Date = getGmt3DateKey(nowMs);
    const gmt3Time = getGmt3TimeString(nowMs);
    const activeShift = getActiveShift(nowMs);
    const allowedHotels = ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */, "AL_MANARA" /* AL_MANARA */].filter(
      (hid) => canAccessHotel(user, hid)
    );
    const hotels = allowedHotels.map((hotelId) => {
      const cfg = HOTEL_CONFIGS[hotelId];
      const hRooms = db.rooms.filter((r) => r.hotelId === hotelId);
      const checkedIn = hRooms.filter((r) => r.status === "CHECKED_IN" /* CHECKED_IN */);
      const checkedOut = hRooms.filter((r) => r.status === "CHECKED_OUT" /* CHECKED_OUT */);
      const vacant = hRooms.filter((r) => r.status === "VACANT" /* VACANT */);
      let totalGuestsInHouse = 0;
      let indonesianGuests = 0;
      let arabicGuests = 0;
      for (const r of checkedIn) {
        totalGuestsInHouse += r.paxCount;
        if (r.buffetType === "Indonesian" /* INDONESIAN */) indonesianGuests += r.paxCount;
        else arabicGuests += r.paxCount;
      }
      const activeSpecialPasses = db.specialBarcodes.filter((b) => b.hotelId === hotelId && b.isActive && gmt3Date >= b.validFrom && gmt3Date <= b.validUntil).reduce((sum, b) => sum + b.paxCount, 0);
      const todayScans = db.scans.filter((s) => s.hotelId === hotelId && s.gmt3Date === gmt3Date);
      const approvedScans = todayScans.filter((s) => s.result === "APPROVED" /* APPROVED */);
      const shiftBreakdown = {
        ["BREAKFAST" /* BREAKFAST */]: { approved: 0, pax: 0 },
        ["LUNCH" /* LUNCH */]: { approved: 0, pax: 0 },
        ["DINNER" /* DINNER */]: { approved: 0, pax: 0 },
        ["IFTAR" /* IFTAR */]: { approved: 0, pax: 0 },
        ["SUHOOR" /* SUHOOR */]: { approved: 0, pax: 0 }
      };
      for (const s of approvedScans) {
        if (s.shift !== "OFF_SHIFT" && shiftBreakdown[s.shift]) {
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
        duplicateScansToday: todayScans.filter((s) => s.result === "DUPLICATE" /* DUPLICATE */).length,
        deniedScansToday: todayScans.filter((s) => s.result === "DENIED" /* DENIED */).length,
        shiftBreakdown
      };
    });
    const recentScans = db.scans.filter((s) => canAccessHotel(user, s.hotelId)).slice().reverse().slice(0, 12);
    const payload = {
      gmt3NowIso: new Date(nowMs).toISOString(),
      gmt3Date,
      gmt3Time,
      activeShift,
      hotels,
      recentScans
    };
    res.json(payload);
  });
  app.get("/api/rooms", requireAuth, (req, res) => {
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const user = req.user;
    const hotelIdParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "";
    const floorParam = typeof req.query.floor === "string" ? Number(req.query.floor) : NaN;
    const statusParam = typeof req.query.status === "string" ? req.query.status : "";
    const buffetParam = typeof req.query.buffet === "string" ? req.query.buffet : "";
    const searchParam = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    if (hotelIdParam && hotelIdParam !== "ALL") {
      if (!VALID_HOTELS.has(hotelIdParam)) {
        res.status(400).json({ error: "Invalid hotel ID." });
        return;
      }
      if (!canAccessHotel(user, hotelIdParam)) {
        res.status(403).json({ error: "Access to this hotel is not permitted for your account." });
        return;
      }
    }
    const filtered = db.rooms.filter((r) => {
      if (!canAccessHotel(user, r.hotelId)) return false;
      if (hotelIdParam && hotelIdParam !== "ALL" && r.hotelId !== hotelIdParam) return false;
      if (!Number.isNaN(floorParam) && floorParam > 0 && r.floor !== floorParam) return false;
      if (statusParam && statusParam !== "ALL" && r.status !== statusParam) return false;
      if (buffetParam && buffetParam !== "ALL" && r.buffetType !== buffetParam) return false;
      if (searchParam) {
        const serials = (r.guestBarcodes ?? []).map((g) => g.serial).join(" ");
        const hay = `${r.roomNumber} ${r.nationality} ${r.reservationCode} ${serials}`.toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      return true;
    });
    res.json({ rooms: filtered });
  });
  app.post("/api/rooms/:id/checkin", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: "Scanner accounts cannot modify room check-ins." });
      return;
    }
    const db = loadDb();
    const room = db.rooms.find((r) => r.id === req.params.id);
    if (!room) {
      res.status(404).json({ error: "Room not found." });
      return;
    }
    if (!canAccessHotel(user, room.hotelId)) {
      res.status(403).json({ error: "You cannot manage rooms for this hotel." });
      return;
    }
    const today = getGmt3DateKey();
    const nowTime = getGmt3TimeString();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nationality = sanitizeText(req.body?.nationality, 60);
    const buffetType = typeof req.body?.buffetType === "string" && VALID_BUFFETS.has(req.body.buffetType) ? req.body.buffetType : "Arabic" /* ARABIC */;
    const paxCount = Number(req.body?.paxCount);
    const checkInDate = isDateKey(req.body?.checkInDate) ? req.body.checkInDate : "";
    const checkOutDate = isDateKey(req.body?.checkOutDate) ? req.body.checkOutDate : "";
    const baseAllowedShifts = parseShifts(req.body?.allowedShifts);
    const guestMeals = parseGuestMeals(req.body?.guestMeals, baseAllowedShifts);
    const notes = sanitizeText(req.body?.notes, 240);
    if (!nationality) {
      res.status(400).json({ error: "Nationality is required." });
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
      res.status(400).json({ error: "Check-out date must be on or after check-in date." });
      return;
    }
    const guestBarcodes = generateRoomGuestBarcodes({
      roomNumber: room.roomNumber,
      checkOutDate,
      paxCount,
      defaultShifts: baseAllowedShifts,
      guestMeals
    });
    const allowedShifts = getUniqueShiftUnion(guestBarcodes, baseAllowedShifts);
    const mealSummary = formatHybridMealSummary(guestBarcodes, allowedShifts);
    if (room.printRecordId) {
      db.printRecords = db.printRecords.filter((pr) => pr.id !== room.printRecordId);
    }
    const printRecordId = `pr-${room.id}-${Date.now()}`;
    const printRecord = {
      id: printRecordId,
      hotelId: room.hotelId,
      sourceType: "ROOM",
      roomId: room.id,
      roomNumber: room.roomNumber,
      specialId: null,
      categoryLabel: `Room ${room.roomNumber}`,
      reservationCode: "",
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
      createdBy: user.username
    };
    room.serialVersion = (room.serialVersion || 0) + 1;
    room.status = "CHECKED_IN" /* CHECKED_IN */;
    room.nationality = nationality;
    room.buffetType = buffetType;
    room.paxCount = paxCount;
    room.checkInDate = checkInDate;
    room.checkOutDate = checkOutDate;
    room.reservationCode = "";
    room.guestBarcodes = guestBarcodes;
    room.barcodeSerial = guestBarcodes[0].serial;
    room.printRecordId = printRecordId;
    room.allowedShifts = allowedShifts;
    room.notes = notes;
    room.updatedAt = nowIso;
    room.updatedBy = user.username;
    db.printRecords.unshift(printRecord);
    appendAuditLog(db, {
      action: "CHECK_IN" /* CHECK_IN */,
      hotelId: room.hotelId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      actor: user,
      target: `Room ${room.roomNumber}`,
      details: `Created ${paxCount} barcode(s) [${guestBarcodes[0].serial}..${guestBarcodes[guestBarcodes.length - 1].serial}] \xB7 ${buffetType} \xB7 ${nationality} \xB7 Check-in ${formatDdMmYy(checkInDate)} \xB7 Check-out ${formatDdMmYy(checkOutDate)} \xB7 Meals: ${mealSummary}${notes ? ` \xB7 Notes: ${notes}` : ""}`,
      snapshot: {
        roomNumber: room.roomNumber,
        paxCount,
        buffetType,
        nationality,
        checkInDate: formatDdMmYy(checkInDate),
        checkOutDate: formatDdMmYy(checkOutDate),
        meals: mealSummary,
        barcodes: guestBarcodes.map((b) => b.serial),
        ...notes ? { notes } : {}
      }
    });
    saveDb(db);
    res.json({ room, printRecord });
  });
  app.post("/api/rooms/:id/copy", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: "Scanner accounts cannot copy room data." });
      return;
    }
    const db = loadDb();
    const source = db.rooms.find((r) => r.id === req.params.id);
    if (!source) {
      res.status(404).json({ error: "Source room not found." });
      return;
    }
    if (!canAccessHotel(user, source.hotelId)) {
      res.status(403).json({ error: "You cannot manage rooms for this hotel." });
      return;
    }
    if (source.status !== "CHECKED_IN" /* CHECKED_IN */) {
      res.status(400).json({ error: "Only checked-in rooms can be copied to other rooms." });
      return;
    }
    const rawTargets = Array.isArray(req.body?.targetRoomNumbers) ? req.body.targetRoomNumbers : [];
    const targetNumbers = Array.from(
      new Set(
        rawTargets.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0 && n !== source.roomNumber)
      )
    );
    if (targetNumbers.length === 0) {
      res.status(400).json({ error: "Select at least one valid destination room number." });
      return;
    }
    if (targetNumbers.length > 50) {
      res.status(400).json({ error: "You can copy to at most 50 rooms at once." });
      return;
    }
    const hotelCfg = HOTEL_CONFIGS[source.hotelId];
    const invalidTargets = targetNumbers.filter(
      (num) => !db.rooms.some((r) => r.hotelId === source.hotelId && r.roomNumber === num)
    );
    if (invalidTargets.length > 0) {
      res.status(400).json({
        error: `Room(s) ${invalidTargets.join(", ")} do not exist in ${hotelCfg.name}.`
      });
      return;
    }
    const overwriteOccupied = Boolean(req.body?.overwrite);
    const occupiedTargets = targetNumbers.filter((num) => {
      const r = db.rooms.find((rm) => rm.hotelId === source.hotelId && rm.roomNumber === num);
      return r?.status === "CHECKED_IN" /* CHECKED_IN */;
    });
    if (occupiedTargets.length > 0 && !overwriteOccupied) {
      res.status(409).json({
        error: `Room(s) ${occupiedTargets.join(", ")} are already checked in. Enable overwrite or pick empty rooms.`
      });
      return;
    }
    const today = getGmt3DateKey();
    const baseMs = Date.now();
    const copiedRooms = [];
    const createdPrintRecords = [];
    const sourceGuestMeals = source.guestBarcodes.map((g) => getGuestAllowedShifts(g, source.allowedShifts));
    const sourceMealSummary = formatHybridMealSummary(source.guestBarcodes, source.allowedShifts);
    targetNumbers.forEach((num, idx) => {
      const target = db.rooms.find((r) => r.hotelId === source.hotelId && r.roomNumber === num);
      if (!target) return;
      const stampMs = baseMs + idx;
      const nowIso = new Date(stampMs).toISOString();
      const nowTime = getGmt3TimeString(stampMs);
      const guestBarcodes = generateRoomGuestBarcodes({
        roomNumber: target.roomNumber,
        checkOutDate: source.checkOutDate,
        paxCount: source.paxCount,
        defaultShifts: source.allowedShifts,
        guestMeals: sourceGuestMeals
      });
      if (target.printRecordId) {
        db.printRecords = db.printRecords.filter((pr) => pr.id !== target.printRecordId);
      }
      const printRecordId = `pr-${target.id}-${stampMs}`;
      const printRecord = {
        id: printRecordId,
        hotelId: target.hotelId,
        sourceType: "ROOM",
        roomId: target.id,
        roomNumber: target.roomNumber,
        specialId: null,
        categoryLabel: `Room ${target.roomNumber}`,
        reservationCode: "",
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
        createdBy: user.username
      };
      target.serialVersion = (target.serialVersion || 0) + 1;
      target.status = "CHECKED_IN" /* CHECKED_IN */;
      target.nationality = source.nationality;
      target.buffetType = source.buffetType;
      target.paxCount = source.paxCount;
      target.checkInDate = source.checkInDate;
      target.checkOutDate = source.checkOutDate;
      target.reservationCode = "";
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
      action: "COPY_ROOM" /* COPY_ROOM */,
      hotelId: source.hotelId,
      roomId: source.id,
      roomNumber: source.roomNumber,
      actor: user,
      target: `Room ${source.roomNumber} \u2192 ${copiedRooms.map((r) => r.roomNumber).join(", ")}`,
      details: `Copied ${source.paxCount}pax \xB7 ${source.buffetType} \xB7 ${source.nationality} \xB7 In ${formatDdMmYy(source.checkInDate)} \u2192 Out ${formatDdMmYy(source.checkOutDate)} \xB7 Meals: ${sourceMealSummary} (${copiedRooms.length} room(s))`,
      snapshot: {
        copiedFrom: source.roomNumber,
        copiedTo: copiedRooms.map((r) => `Room ${r.roomNumber}`),
        paxCount: source.paxCount,
        buffetType: source.buffetType,
        nationality: source.nationality,
        checkInDate: formatDdMmYy(source.checkInDate),
        checkOutDate: formatDdMmYy(source.checkOutDate),
        meals: sourceMealSummary,
        ...source.notes ? { notes: source.notes } : {}
      }
    });
    saveDb(db);
    res.status(201).json({ rooms: copiedRooms, printRecords: createdPrintRecords });
  });
  app.post("/api/rooms/:id/checkout", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: "Scanner accounts cannot modify room check-outs." });
      return;
    }
    const db = loadDb();
    const room = db.rooms.find((r) => r.id === req.params.id);
    if (!room) {
      res.status(404).json({ error: "Room not found." });
      return;
    }
    if (!canAccessHotel(user, room.hotelId)) {
      res.status(403).json({ error: "You cannot manage rooms for this hotel." });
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
    room.status = "VACANT" /* VACANT */;
    room.nationality = "";
    room.barcodeSerial = null;
    room.guestBarcodes = [];
    room.printRecordId = null;
    room.paxCount = 0;
    room.checkInDate = "";
    room.checkOutDate = "";
    room.reservationCode = "";
    room.notes = "";
    room.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    room.updatedBy = user.username;
    appendAuditLog(db, {
      action: "CHECK_OUT" /* CHECK_OUT */,
      hotelId: room.hotelId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      actor: user,
      target: `Room ${room.roomNumber}`,
      details: `Checked out (${prevPax}pax \xB7 ${prevBuffet} \xB7 ${prevNat || "Guest"} \xB7 ${formatDdMmYy(prevIn)}\u2192${formatDdMmYy(prevOut)}) \u2014 barcodes deleted and room reset to empty`,
      snapshot: {
        roomNumber: room.roomNumber,
        paxCount: prevPax,
        buffetType: prevBuffet,
        nationality: prevNat || "Guest",
        checkInDate: formatDdMmYy(prevIn),
        checkOutDate: formatDdMmYy(prevOut),
        deletedBarcodes: prevBarcodes
      }
    });
    saveDb(db);
    res.json({ room });
  });
  app.patch("/api/rooms/:id", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageRooms(user)) {
      res.status(403).json({ error: "Scanner accounts cannot update rooms." });
      return;
    }
    const db = loadDb();
    const room = db.rooms.find((r) => r.id === req.params.id);
    if (!room) {
      res.status(404).json({ error: "Room not found." });
      return;
    }
    if (!canAccessHotel(user, room.hotelId)) {
      res.status(403).json({ error: "You cannot manage rooms for this hotel." });
      return;
    }
    const today = getGmt3DateKey();
    const prevSummary = `${room.paxCount}pax \xB7 ${room.buffetType} \xB7 ${room.nationality} \xB7 ${formatDdMmYy(room.checkInDate)}\u2192${formatDdMmYy(room.checkOutDate)}`;
    if (req.body?.nationality !== void 0) {
      const nat = sanitizeText(req.body.nationality, 60);
      if (!nat) {
        res.status(400).json({ error: "Nationality cannot be empty." });
        return;
      }
      room.nationality = nat;
    }
    if (typeof req.body?.buffetType === "string" && VALID_BUFFETS.has(req.body.buffetType)) {
      room.buffetType = req.body.buffetType;
    }
    if (req.body?.paxCount !== void 0) {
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
      res.status(400).json({ error: "Check-out date cannot be before check-in date." });
      return;
    }
    const baseAllowedShifts = req.body?.allowedShifts !== void 0 ? parseShifts(req.body.allowedShifts) : room.allowedShifts;
    const guestMeals = parseGuestMeals(req.body?.guestMeals, baseAllowedShifts);
    if (req.body?.allowedShifts !== void 0) {
      room.allowedShifts = baseAllowedShifts;
    }
    if (req.body?.notes !== void 0) {
      room.notes = sanitizeText(req.body.notes, 240);
    }
    if (room.status === "CHECKED_IN" /* CHECKED_IN */) {
      room.serialVersion = (room.serialVersion || 0) + 1;
      room.reservationCode = "";
      const existingMeals = (room.guestBarcodes ?? []).map((g) => getGuestAllowedShifts(g, baseAllowedShifts));
      room.guestBarcodes = generateRoomGuestBarcodes({
        roomNumber: room.roomNumber,
        checkOutDate: room.checkOutDate || today,
        paxCount: room.paxCount,
        defaultShifts: baseAllowedShifts,
        guestMeals: guestMeals ?? (req.body?.allowedShifts !== void 0 ? void 0 : existingMeals)
      });
      room.allowedShifts = getUniqueShiftUnion(room.guestBarcodes, baseAllowedShifts);
      room.barcodeSerial = room.guestBarcodes[0].serial;
      const pr = db.printRecords.find((p) => p.id === room.printRecordId);
      const nowTime = getGmt3TimeString();
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      if (pr) {
        pr.reservationCode = "";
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
          sourceType: "ROOM",
          roomId: room.id,
          roomNumber: room.roomNumber,
          specialId: null,
          categoryLabel: `Room ${room.roomNumber}`,
          reservationCode: "",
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
          createdBy: user.username
        });
      }
    }
    room.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    room.updatedBy = user.username;
    const mealSummary = formatHybridMealSummary(room.guestBarcodes, room.allowedShifts);
    appendAuditLog(db, {
      action: "EDIT_BARCODE" /* EDIT_BARCODE */,
      hotelId: room.hotelId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      actor: user,
      target: `Room ${room.roomNumber}`,
      details: `Before: [${prevSummary}] \u2192 After: [${room.paxCount}pax \xB7 ${room.buffetType} \xB7 ${room.nationality} \xB7 ${formatDdMmYy(room.checkInDate)}\u2192${formatDdMmYy(room.checkOutDate)} \xB7 Meals: ${mealSummary}]`,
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
        ...room.notes ? { notes: room.notes } : {}
      }
    });
    saveDb(db);
    res.json({ room });
  });
  app.get("/api/special-barcodes", requireAuth, (req, res) => {
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const user = req.user;
    const hotelIdParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "";
    const categoryParam = typeof req.query.category === "string" ? req.query.category : "";
    if (hotelIdParam && hotelIdParam !== "ALL" && VALID_HOTELS.has(hotelIdParam)) {
      if (!canAccessHotel(user, hotelIdParam)) {
        res.status(403).json({ error: "Access to this hotel is not permitted." });
        return;
      }
    }
    const list = db.specialBarcodes.filter((b) => {
      if (!canAccessHotel(user, b.hotelId)) return false;
      if (hotelIdParam && hotelIdParam !== "ALL" && b.hotelId !== hotelIdParam) return false;
      if (categoryParam && categoryParam !== "ALL" && b.category !== categoryParam) return false;
      return true;
    }).slice().reverse();
    res.json({ barcodes: list });
  });
  app.post("/api/special-barcodes", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageSpecialBarcodes(user)) {
      res.status(403).json({ error: "Scanner accounts cannot generate special barcodes." });
      return;
    }
    const hotelId = typeof req.body?.hotelId === "string" && VALID_HOTELS.has(req.body.hotelId) ? req.body.hotelId : null;
    if (!hotelId || !canAccessHotel(user, hotelId)) {
      res.status(403).json({ error: "Please select a valid hotel assigned to your account." });
      return;
    }
    const category = typeof req.body?.category === "string" && VALID_CATEGORIES.has(req.body.category) ? req.body.category : null;
    if (!category) {
      res.status(400).json({ error: "Valid pass category is required." });
      return;
    }
    const today = getGmt3DateKey();
    const nowTime = getGmt3TimeString();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nationality = sanitizeText(req.body?.nationality, 60);
    const organization = typeof req.body?.organization === "string" ? sanitizeText(req.body.organization, 120) : "";
    const buffetType = typeof req.body?.buffetType === "string" && VALID_BUFFETS.has(req.body.buffetType) ? req.body.buffetType : "Arabic" /* ARABIC */;
    const paxCount = Number(req.body?.paxCount);
    const validFrom = isDateKey(req.body?.validFrom) ? req.body.validFrom : "";
    const validUntil = isDateKey(req.body?.validUntil) ? req.body.validUntil : "";
    if (!nationality) {
      res.status(400).json({ error: "Nationality is required." });
      return;
    }
    if (!Number.isInteger(paxCount) || paxCount < 1 || paxCount > 200) {
      res.status(400).json({ error: "Guest count must be between 1 and 200." });
      return;
    }
    if (!validFrom || validFrom < today) {
      res.status(400).json({ error: `Start date cannot be older than today (${formatDdMmYy(today)} GMT+3).` });
      return;
    }
    if (!validUntil || validUntil < validFrom) {
      res.status(400).json({ error: "Valid until date cannot be before start date." });
      return;
    }
    const allowedShifts = parseShifts(req.body?.allowedShifts);
    const notes = sanitizeText(req.body?.notes, 240);
    const db = loadDb();
    const seq = db.specialSeq++;
    const existingMax = db.specialBarcodes.filter((sp) => sp.hotelId === hotelId && sp.category === category && sp.validUntil === validUntil).reduce((max, sp) => {
      const localMax = (sp.guestBarcodes ?? []).reduce((m, g) => Math.max(m, g.guestNumber), 0);
      return Math.max(max, localMax);
    }, 0);
    const guestBarcodes = generateSpecialGuestBarcodes({
      category,
      validUntil,
      paxCount,
      startGuestNumber: existingMax + 1,
      defaultShifts: allowedShifts
    });
    const specialId = `sp-${Date.now()}-${seq}`;
    const printRecordId = `pr-${specialId}`;
    const record = {
      id: specialId,
      hotelId,
      category,
      reservationCode: "",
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
      createdBy: user.username
    };
    const printRecord = {
      id: printRecordId,
      hotelId,
      sourceType: "SPECIAL",
      roomId: null,
      roomNumber: null,
      specialId,
      categoryLabel: getSpecialCategoryLabel(category),
      reservationCode: "",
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
      createdBy: user.username
    };
    db.specialBarcodes.push(record);
    db.printRecords.unshift(printRecord);
    appendAuditLog(db, {
      action: "CREATE_SPECIAL" /* CREATE_SPECIAL */,
      hotelId,
      actor: user,
      target: getSpecialCategoryLabel(category),
      details: `Created ${paxCount} barcode(s) [${guestBarcodes[0].serial}${guestBarcodes.length > 1 ? `..${guestBarcodes[guestBarcodes.length - 1].serial}` : ""}] \xB7 ${buffetType} \xB7 ${nationality}`
    });
    saveDb(db);
    res.status(201).json({ barcode: record, printRecord });
  });
  app.patch("/api/special-barcodes/:id", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageSpecialBarcodes(user)) {
      res.status(403).json({ error: "Scanner accounts cannot modify special barcodes." });
      return;
    }
    const db = loadDb();
    const record = db.specialBarcodes.find((b) => b.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: "Special barcode not found." });
      return;
    }
    if (!canAccessHotel(user, record.hotelId)) {
      res.status(403).json({ error: "You cannot modify barcodes for this hotel." });
      return;
    }
    if (typeof req.body?.isActive === "boolean") record.isActive = req.body.isActive;
    if (req.body?.notes !== void 0) record.notes = sanitizeText(req.body.notes, 240);
    appendAuditLog(db, {
      action: "EDIT_SPECIAL" /* EDIT_SPECIAL */,
      hotelId: record.hotelId,
      actor: user,
      target: `${getSpecialCategoryLabel(record.category)} \xB7 ${record.reservationCode}`,
      details: `Status changed to ${record.isActive ? "Active" : "Revoked"}`
    });
    saveDb(db);
    res.json({ barcode: record });
  });
  app.delete("/api/special-barcodes/:id", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManageSpecialBarcodes(user)) {
      res.status(403).json({ error: "Scanner accounts cannot delete special barcodes." });
      return;
    }
    const db = loadDb();
    const idx = db.specialBarcodes.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Special barcode not found." });
      return;
    }
    const target = db.specialBarcodes[idx];
    if (!canAccessHotel(user, target.hotelId)) {
      res.status(403).json({ error: "You cannot delete barcodes for this hotel." });
      return;
    }
    db.specialBarcodes.splice(idx, 1);
    if (target.printRecordId) {
      db.printRecords = db.printRecords.filter((p) => p.id !== target.printRecordId);
    }
    appendAuditLog(db, {
      action: "DELETE_SPECIAL" /* DELETE_SPECIAL */,
      hotelId: target.hotelId,
      actor: user,
      target: `${getSpecialCategoryLabel(target.category)} \xB7 ${target.reservationCode}`,
      details: `Deleted special barcode pass (${target.paxCount} guest barcode(s))`
    });
    saveDb(db);
    res.json({ ok: true });
  });
  app.get("/api/print-records", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: "Print queue requires Admin or Super Admin access." });
      return;
    }
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const hotelParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "ALL";
    const sourceParam = typeof req.query.sourceType === "string" ? req.query.sourceType : "ALL";
    const printedParam = typeof req.query.printed === "string" ? req.query.printed : "ALL";
    const searchParam = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    if (hotelParam !== "ALL" && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam)) {
      res.status(403).json({ error: "Access to this hotel print records is not permitted." });
      return;
    }
    const records = db.printRecords.filter((pr) => {
      if (!canAccessHotel(user, pr.hotelId)) return false;
      if (hotelParam !== "ALL" && pr.hotelId !== hotelParam) return false;
      if (sourceParam !== "ALL" && pr.sourceType !== sourceParam) return false;
      if (printedParam === "PRINTED" && pr.printCount === 0) return false;
      if (printedParam === "UNPRINTED" && pr.printCount > 0) return false;
      if (searchParam) {
        const serials = pr.barcodes.map((b) => b.serial).join(" ");
        const hay = `${pr.categoryLabel} ${pr.nationality} ${pr.buffetType} ${serials}`.toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      return true;
    }).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    res.json({ records });
  });
  app.post("/api/print-records/mark-printed", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: "Print action requires Admin or Super Admin access." });
      return;
    }
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((id) => typeof id === "string") : [];
    if (ids.length === 0) {
      res.status(400).json({ error: "Select at least one print record." });
      return;
    }
    const db = loadDb();
    const nowMs = Date.now();
    const stamp = `${formatDdMmYy(getGmt3DateKey(nowMs))} ${getGmt3TimeString(nowMs)}`;
    const nowIso = new Date(nowMs).toISOString();
    const updated = [];
    const targets = [];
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
        action: "PRINT_BULK" /* PRINT_BULK */,
        hotelId: updated.length === 1 ? updated[0].hotelId : null,
        actor: user,
        target: `${updated.length} record(s) \xB7 ${totalLabels} sticker(s)`,
        details: `Bulk printed (75\xD750mm): ${targets.slice(0, 8).join(", ")}${targets.length > 8 ? "..." : ""}`
      });
      saveDb(db);
    }
    res.json({ records: updated });
  });
  app.delete("/api/print-records/:id", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: "Deleting print records requires Admin or Super Admin access." });
      return;
    }
    const db = loadDb();
    const idx = db.printRecords.findIndex((pr) => pr.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Print record not found." });
      return;
    }
    const record = db.printRecords[idx];
    if (!canAccessHotel(user, record.hotelId)) {
      res.status(403).json({ error: "You cannot delete print records for this hotel." });
      return;
    }
    db.printRecords.splice(idx, 1);
    let resetDescription = "";
    if (record.sourceType === "ROOM" && record.roomId) {
      const room = db.rooms.find((r) => r.id === record.roomId);
      if (room) {
        room.status = "VACANT" /* VACANT */;
        room.nationality = "";
        room.buffetType = "Arabic" /* ARABIC */;
        room.paxCount = 0;
        room.checkInDate = "";
        room.checkOutDate = "";
        room.reservationCode = "";
        room.barcodeSerial = null;
        room.guestBarcodes = [];
        room.printRecordId = null;
        room.notes = "";
        room.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
        room.updatedBy = user.username;
        resetDescription = `Room ${room.roomNumber} automatically reset to EMPTY (VACANT) and ${record.barcodes.length} barcode(s) deleted.`;
      }
    } else if (record.sourceType === "SPECIAL" && record.specialId) {
      db.specialBarcodes = db.specialBarcodes.filter((sp) => sp.id !== record.specialId);
      resetDescription = `Special barcode batch ${record.categoryLabel} (${record.barcodes.length} barcode(s)) deleted.`;
    }
    appendAuditLog(db, {
      action: "DELETE_PRINT_RECORD" /* DELETE_PRINT_RECORD */,
      hotelId: record.hotelId,
      roomId: record.roomId ?? null,
      roomNumber: record.roomNumber ?? null,
      actor: user,
      target: record.categoryLabel,
      details: resetDescription || "Print record and barcodes deleted.",
      snapshot: {
        paxCount: record.paxCount,
        buffetType: record.buffetType,
        nationality: record.nationality,
        checkInDate: formatDdMmYy(record.checkInDate),
        checkOutDate: formatDdMmYy(record.checkOutDate),
        meals: formatHybridMealSummary(record.barcodes, record.allowedShifts),
        deletedBarcodes: record.barcodes.map((b) => b.serial)
      }
    });
    saveDb(db);
    res.json({ ok: true, message: resetDescription });
  });
  const PRINT_JOB_TTL_MS = 15 * 60 * 1e3;
  const MAX_PRINT_JOBS = 200;
  const printJobs = /* @__PURE__ */ new Map();
  function prunePrintJobs(nowMs = Date.now()) {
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
  app.post("/api/print-jobs", requireAuth, (req, res) => {
    const user = req.user;
    if (!canManagePrintRecords(user)) {
      res.status(403).json({ error: "Only Admin or Super Admin accounts can print barcode labels." });
      return;
    }
    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 500) {
      res.status(400).json({ error: "Provide between 1 and 500 barcode labels to print." });
      return;
    }
    const validated = [];
    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      if (!item || typeof item !== "object") {
        res.status(400).json({ error: "Invalid label item format." });
        return;
      }
      const hotelId = typeof item.hotelId === "string" && VALID_HOTELS.has(item.hotelId) ? item.hotelId : null;
      if (!hotelId || !canAccessHotel(user, hotelId)) {
        res.status(403).json({ error: "You do not have permission to print labels for this hotel." });
        return;
      }
      const barcodeSerial = sanitizeText(item.barcodeSerial, 48).replace(/[^\x20-\x7E]/g, "");
      if (!barcodeSerial) {
        res.status(400).json({ error: "Each label must include a valid barcode serial." });
        return;
      }
      const buffetType = typeof item.buffetType === "string" && VALID_BUFFETS.has(item.buffetType) ? item.buffetType : "Arabic" /* ARABIC */;
      const checkInDate = isDateKey(item.checkInDate) ? item.checkInDate : getGmt3DateKey();
      const allowedShifts = parseShifts(item.allowedShifts);
      const guestNumber = Number.isInteger(Number(item.guestNumber)) && Number(item.guestNumber) >= 1 ? Math.min(999, Number(item.guestNumber)) : 1;
      const totalGuests = Number.isInteger(Number(item.totalGuests)) && Number(item.totalGuests) >= 1 ? Math.min(999, Number(item.totalGuests)) : 1;
      validated.push({
        id: sanitizeText(item.id, 80) || `${i + 1}`,
        hotelId,
        categoryLabel: sanitizeText(item.categoryLabel, 60) || "Guest",
        guestNumber,
        totalGuests,
        nationality: sanitizeText(item.nationality, 60) || "Guest",
        buffetType,
        checkInDate,
        allowedShifts,
        barcodeSerial
      });
    }
    const lang = "en";
    const title = sanitizeText(req.body?.title, 100) || `Barcode Labels (${validated.length} x 75x50mm)`;
    const nowMs = Date.now();
    prunePrintJobs(nowMs);
    const jobId = crypto4.randomBytes(24).toString("base64url");
    printJobs.set(jobId, {
      title,
      items: validated,
      lang,
      createdAt: nowMs,
      createdBy: user.username
    });
    res.status(201).json({
      jobId,
      printUrl: `/api/print-jobs/${jobId}`,
      expiresInSeconds: Math.floor(PRINT_JOB_TTL_MS / 1e3)
    });
  });
  app.get("/api/print-jobs/:jobId", (req, res) => {
    const jobId = typeof req.params.jobId === "string" ? req.params.jobId : "";
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(jobId)) {
      res.status(404).type("html").send('<!doctype html><title>Not Found</title><body style="font-family:system-ui;padding:32px">Print job not found. Please click Print again from the app.</body>');
      return;
    }
    prunePrintJobs();
    const job = printJobs.get(jobId);
    if (!job) {
      res.status(404).type("html").send(
        `<!doctype html><title>Print Job Expired</title><body style="font-family:system-ui;padding:32px;color:#0F172A"><h2>Print preview expired</h2><p>${escapeHtml(
          "Please return to the EWAA Barcode Program and click Print again."
        )}</p></body>`
      );
      return;
    }
    const nonce = crypto4.randomBytes(16).toString("base64");
    const autoPrint = req.query.auto !== "0";
    const html = buildPrintableStickersHtml(job.items, {
      title: job.title,
      nonce,
      autoPrint,
      lang: job.lang
    });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src data:; base-uri 'none'; form-action 'none';`
    );
    res.send(html);
  });
  app.get("/api/audit-logs", requireAuth, (req, res) => {
    const user = req.user;
    if (!canViewAuditLogs(user)) {
      res.status(403).json({ error: "Audit trail requires Admin or Super Admin access." });
      return;
    }
    const db = loadDb();
    const nowMs = Date.now();
    const pruned = pruneAuditLogsByRetention(db.auditLogs, nowMs, AUDIT_RETENTION_DAYS);
    if (pruned.length !== db.auditLogs.length) {
      db.auditLogs = pruned;
      saveDb(db);
    }
    const actionParam = typeof req.query.action === "string" ? req.query.action : "ALL";
    const hotelParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "ALL";
    const roomOnlyParam = req.query.roomOnly === "true";
    const roomNumberParam = typeof req.query.roomNumber === "string" ? Number(req.query.roomNumber) : NaN;
    const startDateParam = typeof req.query.startDate === "string" && isDateKey(req.query.startDate) ? req.query.startDate : "";
    const endDateParam = typeof req.query.endDate === "string" && isDateKey(req.query.endDate) ? req.query.endDate : "";
    const searchParam = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const roomActions = /* @__PURE__ */ new Set([
      "CHECK_IN" /* CHECK_IN */,
      "EDIT_BARCODE" /* EDIT_BARCODE */,
      "COPY_ROOM" /* COPY_ROOM */,
      "CHECK_OUT" /* CHECK_OUT */,
      "DELETE_PRINT_RECORD" /* DELETE_PRINT_RECORD */,
      "PRINT_BULK" /* PRINT_BULK */
    ]);
    const logs = db.auditLogs.filter((log) => {
      if (log.hotelId && !canAccessHotel(user, log.hotelId)) return false;
      if (hotelParam !== "ALL" && log.hotelId !== hotelParam) return false;
      if (actionParam !== "ALL" && log.action !== actionParam) return false;
      if (roomOnlyParam && !roomActions.has(log.action) && !log.roomNumber) return false;
      if (!Number.isNaN(roomNumberParam) && roomNumberParam > 0) {
        const matchesTarget = log.target.includes(`Room ${roomNumberParam}`);
        const matchesField = log.roomNumber === roomNumberParam;
        const copiedList = Array.isArray(log.snapshot?.copiedTo) ? log.snapshot.copiedTo : [];
        const matchesCopied = copiedList.includes(`Room ${roomNumberParam}`);
        if (!matchesTarget && !matchesField && !matchesCopied) return false;
      }
      if (startDateParam && log.gmt3Date < startDateParam) return false;
      if (endDateParam && log.gmt3Date > endDateParam) return false;
      if (searchParam) {
        const snapStr = log.snapshot ? JSON.stringify(log.snapshot) : "";
        const hay = `${log.actorUsername} ${log.actorName} ${log.target} ${log.details} ${snapStr}`.toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      return true;
    }).slice().reverse().slice(0, 1500);
    res.json({ logs, retentionDays: AUDIT_RETENTION_DAYS });
  });
  app.post("/api/scans/verify", requireAuth, (req, res) => {
    const user = req.user;
    const db = loadDb();
    runAutoCheckoutExpired(db);
    const barcodeSerial = sanitizeText(req.body?.barcodeSerial, 80);
    const shiftParam = typeof req.body?.selectedShift === "string" ? req.body.selectedShift : "AUTO";
    const selectedShift = shiftParam === "AUTO" || VALID_SHIFTS.has(shiftParam) ? shiftParam : "AUTO";
    const hotelParam = typeof req.body?.selectedHotelId === "string" ? req.body.selectedHotelId : "ALL";
    const selectedHotelId = hotelParam === "ALL" || VALID_HOTELS.has(hotelParam) ? hotelParam : "ALL";
    if (selectedHotelId !== "ALL" && !canAccessHotel(user, selectedHotelId)) {
      res.status(403).json({ error: "You cannot scan for this hotel." });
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
      referenceUtcMs: nowMs
    });
    const logRecord = {
      id: `scan-${nowMs}-${Math.floor(Math.random() * 1e4)}`,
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
      scannedByName: user.fullName
    };
    db.scans.push(logRecord);
    if (db.scans.length > 1e4) {
      db.scans = db.scans.slice(-1e4);
    }
    saveDb(db);
    res.json({ scan: logRecord, clock: getServerClockPayload() });
  });
  app.get("/api/reports/scans", requireAuth, (req, res) => {
    const user = req.user;
    const db = loadDb();
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const dateParam = typeof req.query.date === "string" && isDateKey(req.query.date) ? req.query.date : getGmt3DateKey(nowMs);
    const hotelParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "ALL";
    const shiftParam = typeof req.query.shift === "string" ? req.query.shift : "ALL";
    const buffetParam = typeof req.query.buffet === "string" ? req.query.buffet : "ALL";
    const resultParam = typeof req.query.result === "string" ? req.query.result : "ALL";
    const sourceParam = typeof req.query.source === "string" ? req.query.source : "ALL";
    const searchParam = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    if (hotelParam !== "ALL" && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam)) {
      res.status(403).json({ error: "Access to this hotel report is not permitted." });
      return;
    }
    const scopedRooms = db.rooms.filter(
      (r) => canAccessHotel(user, r.hotelId) && (hotelParam === "ALL" || r.hotelId === hotelParam)
    );
    const scopedSpecials = db.specialBarcodes.filter(
      (sp) => canAccessHotel(user, sp.hotelId) && (hotelParam === "ALL" || sp.hotelId === hotelParam)
    );
    const scopedDayScans = db.scans.filter(
      (s) => canAccessHotel(user, s.hotelId) && (hotelParam === "ALL" || s.hotelId === hotelParam) && s.gmt3Date === dateParam
    );
    const shiftBreakdown = computeShiftReportBreakdown({
      reportDate: dateParam,
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
      scans: scopedDayScans,
      referenceUtcMs: nowMs
    });
    const filtered = scopedDayScans.filter((s) => {
      if (shiftParam !== "ALL" && s.shift !== shiftParam) return false;
      if (buffetParam !== "ALL" && s.buffetType !== buffetParam) return false;
      if (resultParam !== "ALL" && s.result !== resultParam) return false;
      if (sourceParam === "ROOM" && s.sourceType !== "ROOM") return false;
      if (sourceParam === "SPECIAL" && s.sourceType !== "SPECIAL") return false;
      if (searchParam) {
        const hay = `${s.barcodeSerial} ${s.sourceCategory} ${s.reservationCode} ${s.nationality} ${s.scannedByName}`.toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      return true;
    }).slice().reverse();
    const approved = filtered.filter((s) => s.result === "APPROVED" /* APPROVED */);
    const totalEligibleAllShifts = shiftBreakdown.reduce((sum, m) => sum + m.eligibleGuests, 0);
    const totalServedAllShifts = shiftBreakdown.reduce((sum, m) => sum + m.servedGuests, 0);
    const totalIndonesianEligible = shiftBreakdown.reduce((sum, m) => sum + m.eligibleIndonesian, 0);
    const totalArabicEligible = shiftBreakdown.reduce((sum, m) => sum + m.eligibleArabic, 0);
    const eligReport = computeEligibleGuestsReport({
      reportDate: dateParam,
      mealFilter: "ALL",
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials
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
      duplicateScans: filtered.filter((s) => s.result === "DUPLICATE" /* DUPLICATE */).length,
      deniedScans: filtered.filter((s) => s.result === "DENIED" /* DENIED */).length,
      indonesianPax: approved.filter((s) => s.buffetType === "Indonesian" /* INDONESIAN */).reduce((sum, s) => sum + s.paxCount, 0),
      indonesianEligibleSlots: totalIndonesianEligible,
      arabicPax: approved.filter((s) => s.buffetType === "Arabic" /* ARABIC */).reduce((sum, s) => sum + s.paxCount, 0),
      arabicEligibleSlots: totalArabicEligible
    };
    res.json({
      scans: filtered,
      summary,
      shiftBreakdown,
      clock: getServerClockPayload()
    });
  });
  app.get("/api/reports/eligible-guests", requireAuth, (req, res) => {
    const user = req.user;
    const db = loadDb();
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const dateParam = typeof req.query.date === "string" && isDateKey(req.query.date) ? req.query.date : getGmt3DateKey(nowMs);
    const hotelParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "ALL";
    const mealParam = typeof req.query.meal === "string" ? req.query.meal : "ALL";
    const buffetParam = typeof req.query.buffet === "string" ? req.query.buffet : "ALL";
    const sourceParam = typeof req.query.source === "string" ? req.query.source : "ALL";
    if (hotelParam !== "ALL" && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam)) {
      res.status(403).json({ error: "Access to this hotel report is not permitted." });
      return;
    }
    const mealFilter = mealParam === "ALL" || VALID_SHIFTS.has(mealParam) ? mealParam : "ALL";
    const buffetFilter = buffetParam !== "ALL" && VALID_BUFFETS.has(buffetParam) ? buffetParam : "ALL";
    const sourceFilter = sourceParam === "ROOM" || sourceParam === "SPECIAL" ? sourceParam : "ALL";
    const scopedRooms = db.rooms.filter(
      (r) => canAccessHotel(user, r.hotelId) && (hotelParam === "ALL" || r.hotelId === hotelParam)
    );
    const scopedSpecials = db.specialBarcodes.filter(
      (sp) => canAccessHotel(user, sp.hotelId) && (hotelParam === "ALL" || sp.hotelId === hotelParam)
    );
    const payload = computeEligibleGuestsReport({
      reportDate: dateParam,
      mealFilter,
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
      buffetFilter,
      sourceFilter
    });
    res.json({ ...payload, clock: getServerClockPayload() });
  });
  app.get("/api/reports/daily-summary", requireAuth, (req, res) => {
    const user = req.user;
    const db = loadDb();
    const nowMs = Date.now();
    runAutoCheckoutExpired(db, nowMs);
    const today = getGmt3DateKey(nowMs);
    const startParam = typeof req.query.startDate === "string" && isDateKey(req.query.startDate) ? req.query.startDate : addDaysToDateKey(today, -6);
    const endParam = typeof req.query.endDate === "string" && isDateKey(req.query.endDate) ? req.query.endDate : addDaysToDateKey(today, 6);
    const hotelParam = typeof req.query.hotelId === "string" ? req.query.hotelId : "ALL";
    if (hotelParam !== "ALL" && VALID_HOTELS.has(hotelParam) && !canAccessHotel(user, hotelParam)) {
      res.status(403).json({ error: "Access to this hotel report is not permitted." });
      return;
    }
    if (startParam > endParam) {
      res.status(400).json({ error: "Start date must be on or before end date." });
      return;
    }
    const scopedRooms = db.rooms.filter(
      (r) => canAccessHotel(user, r.hotelId) && (hotelParam === "ALL" || r.hotelId === hotelParam)
    );
    const scopedSpecials = db.specialBarcodes.filter(
      (sp) => canAccessHotel(user, sp.hotelId) && (hotelParam === "ALL" || sp.hotelId === hotelParam)
    );
    const scopedScans = db.scans.filter(
      (s) => canAccessHotel(user, s.hotelId) && (hotelParam === "ALL" || s.hotelId === hotelParam)
    );
    const payload = computeDailyGuestSummary({
      startDate: startParam,
      endDate: endParam,
      rooms: scopedRooms,
      specialBarcodes: scopedSpecials,
      scans: scopedScans,
      referenceUtcMs: nowMs
    });
    res.json({ ...payload, clock: getServerClockPayload() });
  });
  app.get("/api/users", requireAuth, requireSuperAdmin, (_req, res) => {
    res.json({ users: listAllowedPublicUsers() });
  });
  app.post("/api/users", requireAuth, requireSuperAdmin, (req, res) => {
    const isFirstUser = !isAdminInitialized();
    const username = sanitizeText(req.body?.username, 40).toLowerCase();
    const fullName = sanitizeText(req.body?.fullName, 80) || (isFirstUser ? username : "");
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const requestedRole = typeof req.body?.role === "string" && VALID_ROLES.has(req.body.role) ? req.body.role : null;
    const role = isFirstUser ? "superadmin" /* SUPERADMIN */ : requestedRole;
    if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
      res.status(400).json({ error: "Username must be 3\u201340 characters (letters, numbers, ., _, -)." });
      return;
    }
    if (!fullName) {
      res.status(400).json({ error: "Full name is required." });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: "Password must be between 6 and 128 characters." });
      return;
    }
    if (!role) {
      res.status(400).json({ error: "Valid role is required (superadmin, admin, or scanner)." });
      return;
    }
    const db = loadDb();
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: `Username "${username}" already exists.` });
      return;
    }
    let hotelIds = [];
    if (role === "superadmin" /* SUPERADMIN */) {
      hotelIds = ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */, "AL_MANARA" /* AL_MANARA */];
    } else if (role === "admin" /* ADMIN */) {
      const requested = Array.isArray(req.body?.hotelIds) ? req.body.hotelIds : [];
      const valid = requested.filter((h) => typeof h === "string" && VALID_HOTELS.has(h));
      if (valid.length !== 1) {
        res.status(400).json({ error: "Hotel Admin must be assigned to exactly one hotel." });
        return;
      }
      hotelIds = [valid[0]];
    } else {
      const requested = Array.isArray(req.body?.hotelIds) ? req.body.hotelIds : [];
      const valid = requested.filter((h) => typeof h === "string" && VALID_HOTELS.has(h));
      if (valid.length === 0) {
        res.status(400).json({ error: "Scanner user must be assigned to at least one hotel." });
        return;
      }
      hotelIds = Array.from(new Set(valid));
    }
    const requestedSalt = typeof req.body?.passwordSalt === "string" && /^[a-fA-F0-9]{16,128}$/.test(req.body.passwordSalt) ? req.body.passwordSalt : void 0;
    const requestedId = typeof req.body?.id === "string" && /^[a-zA-Z0-9_\-]{3,128}$/.test(req.body.id) ? req.body.id : null;
    const requestedCreatedAt = typeof req.body?.createdAt === "string" && req.body.createdAt.length >= 10 && req.body.createdAt.length <= 40 ? req.body.createdAt : null;
    const { algo, salt, hash } = hashPassword(password, requestedSalt);
    const newUser = {
      id: requestedId || (isFirstUser ? `user-root-${Date.now()}` : `user-${Date.now()}-${Math.floor(Math.random() * 1e3)}`),
      username,
      fullName,
      role,
      hotelIds,
      isActive: true,
      isSystemProtected: isFirstUser,
      createdAt: requestedCreatedAt || (/* @__PURE__ */ new Date()).toISOString(),
      passwordAlgo: algo,
      passwordSalt: salt,
      passwordHash: hash
    };
    db.users.push(newUser);
    appendAuditLog(db, {
      action: "USER_CREATE" /* USER_CREATE */,
      hotelId: hotelIds.length === 1 ? hotelIds[0] : null,
      actor: isFirstUser ? newUser : req.user,
      target: `User ${username}`,
      details: isFirstUser ? "Created initial protected Super Admin account" : `Created ${role} account (${hotelIds.join(", ")})`
    });
    saveDb(db);
    res.status(201).json({ user: toPublicUser(newUser), firstUserCreated: isFirstUser });
  });
  app.patch("/api/users/:id", requireAuth, requireSuperAdmin, (req, res) => {
    const db = loadDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const isProtected = target.isSystemProtected || isProtectedAdminUsername(target.username);
    if (req.body?.fullName !== void 0) {
      const fn = sanitizeText(req.body.fullName, 80);
      if (fn) target.fullName = fn;
    }
    if (typeof req.body?.isActive === "boolean") {
      if (isProtected && !req.body.isActive) {
        res.status(403).json({ error: "The primary admin user cannot be deactivated." });
        return;
      }
      target.isActive = req.body.isActive;
      if (!target.isActive) revokeUserSessions(target.id);
    }
    if (typeof req.body?.role === "string" && VALID_ROLES.has(req.body.role)) {
      const newRole = req.body.role;
      if (isProtected && newRole !== "superadmin" /* SUPERADMIN */) {
        res.status(403).json({ error: "The primary admin user must remain a Super Admin." });
        return;
      }
      target.role = newRole;
      if (newRole === "superadmin" /* SUPERADMIN */) {
        target.hotelIds = ["ROYAL_MAJESTIC" /* ROYAL_MAJESTIC */, "AL_MANARA" /* AL_MANARA */];
      }
    }
    if (Array.isArray(req.body?.hotelIds) && target.role !== "superadmin" /* SUPERADMIN */) {
      const valid = req.body.hotelIds.filter((h) => typeof h === "string" && VALID_HOTELS.has(h));
      if (target.role === "admin" /* ADMIN */ && valid.length !== 1) {
        res.status(400).json({ error: "Hotel Admin must be assigned to exactly one hotel." });
        return;
      }
      if (valid.length === 0) {
        res.status(400).json({ error: "User must be assigned to at least one hotel." });
        return;
      }
      target.hotelIds = Array.from(new Set(valid));
    }
    if (typeof req.body?.newPassword === "string" && req.body.newPassword.length > 0) {
      if (req.body.newPassword.length < 6 || req.body.newPassword.length > 128) {
        res.status(400).json({ error: "New password must be between 6 and 128 characters." });
        return;
      }
      const requestedSalt = typeof req.body?.passwordSalt === "string" && /^[a-fA-F0-9]{16,128}$/.test(req.body.passwordSalt) ? req.body.passwordSalt : void 0;
      const { algo, salt, hash } = hashPassword(req.body.newPassword, requestedSalt);
      target.passwordAlgo = algo;
      target.passwordSalt = salt;
      target.passwordHash = hash;
      revokeUserSessions(target.id);
    }
    appendAuditLog(db, {
      action: "USER_EDIT" /* USER_EDIT */,
      hotelId: null,
      actor: req.user,
      target: `User ${target.username}`,
      details: `Updated user account settings / credentials`
    });
    saveDb(db);
    res.json({ user: toPublicUser(target) });
  });
  app.delete("/api/users/:id", requireAuth, requireSuperAdmin, (req, res) => {
    const db = loadDb();
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const target = db.users[idx];
    const check = canDeleteUser(target, req.user.id, target.id);
    if (!check.allowed) {
      res.status(403).json({ error: check.reason || "Deletion prohibited." });
      return;
    }
    db.users.splice(idx, 1);
    revokeUserSessions(target.id);
    appendAuditLog(db, {
      action: "USER_DELETE" /* USER_DELETE */,
      hotelId: null,
      actor: req.user,
      target: `User ${target.username}`,
      details: `Deleted ${target.role} account`
    });
    saveDb(db);
    res.json({ ok: true });
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use((err, _req, res, _next) => {
    console.error("Unhandled API error:", err);
    if (res.headersSent) return;
    res.status(500).json({
      error: err instanceof Error ? err.message : "Internal server error."
    });
  });
  return app;
}

// server.ts
async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express2.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path2.join(distDir, "index.html");
      if (fs2.existsSync(indexFile)) res.sendFile(indexFile);
      else res.status(404).send("Build output not found.");
    });
  }
  const port = Number(process.env.PORT) || 3e3;
  app.listen(port, "0.0.0.0", () => {
    console.log(`EWAA Barcode Program listening on http://localhost:${port}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
