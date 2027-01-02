import {
  AuditLogRecord,
  BuffetType,
  DailyGuestSummaryPayload,
  DashboardSummary,
  EligibleGuestsReportPayload,
  HotelId,
  MealSelectionFilter,
  PrintRecord,
  RoomRecord,
  ScanLogRecord,
  ShiftId,
  ShiftReportMetrics,
  SpecialBarcodeRecord,
  SpecialCategory,
  UserPublic,
  UserRole,
} from './types';
import type { FirestoreUserRecord } from './firebase';

// Bearer session token is kept strictly in JS memory (never localStorage/sessionStorage).
let authToken: string | null = null;
let serverOffsetMs = 0;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function syncServerClock(utcNowMs?: number): void {
  if (typeof utcNowMs === 'number' && Number.isFinite(utcNowMs)) {
    serverOffsetMs = utcNowMs - Date.now();
  }
}

export function getSyncedNowMs(): number {
  return Date.now() + serverOffsetMs;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  const hasAuthHeader = Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');
  if (authToken && !hasAuthHeader) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();
  let data: unknown = null;
  let parsedJson = false;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
      parsedJson = true;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const snippet = rawText
      ? rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
      : '';
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status}) for ${path}${contentType ? ` [${contentType}]` : ''}${snippet ? `: ${snippet}` : ''}`;
    throw new ApiError(msg, res.status);
  }

  if (!parsedJson) {
    throw new ApiError(
      `API endpoint returned non-JSON response (HTTP ${res.status}, ${contentType || 'unknown content type'}) for ${path}.`,
      502
    );
  }

  return data as T;
}

export interface ServerClockPayload {
  utcNowMs: number;
  gmt3Date: string;
  gmt3Time: string;
  gmt3NowIso: string;
}

export interface ReportSummaryPayload {
  reportDate: string;
  uniqueEligibleGuests: number;
  totalMealSlotsEligible: number;
  totalMealSlotsServed: number;
  totalMealSlotsRemaining: number;
  totalScans: number;
  approvedScans: number;
  approvedPax: number;
  duplicateScans: number;
  deniedScans: number;
  indonesianPax: number;
  indonesianEligibleSlots: number;
  arabicPax: number;
  arabicEligibleSlots: number;
}

export const api = {
  async authStatus() {
    const res = await request<{
      initialized: boolean;
      storageMode?: 'postgres' | 'file';
      clock: ServerClockPayload;
    }>('/api/auth/status');
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async syncFirebaseUsers(idToken: string, users: FirestoreUserRecord[]) {
    const res = await request<{ initialized: boolean; userCount: number; clock: ServerClockPayload }>(
      '/api/auth/firebase-sync',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ users }),
      }
    );
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async setupAdmin(username: string, password: string, fullName: string) {
    const res = await request<{ token: string; user: UserPublic; clock: ServerClockPayload }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ username, password, fullName }),
    });
    setAuthToken(res.token);
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async login(username: string, password: string) {
    const res = await request<{ token: string; user: UserPublic; clock: ServerClockPayload }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(res.token);
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async logout() {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } catch {
      // Session may already be expired or cleared on the server; always complete client sign-out.
    } finally {
      setAuthToken(null);
    }
  },

  dashboard() {
    return request<DashboardSummary>('/api/dashboard');
  },

  getRooms(params: { hotelId?: string; floor?: number; status?: string; buffet?: string; search?: string } = {}) {
    const q = new URLSearchParams();
    if (params.hotelId) q.set('hotelId', params.hotelId);
    if (params.floor) q.set('floor', String(params.floor));
    if (params.status) q.set('status', params.status);
    if (params.buffet) q.set('buffet', params.buffet);
    if (params.search) q.set('search', params.search);
    return request<{ rooms: RoomRecord[] }>(`/api/rooms?${q.toString()}`);
  },

  checkInRoom(
    id: string,
    payload: {
      reservationCode?: string;
      nationality: string;
      buffetType: BuffetType;
      paxCount: number;
      checkInDate: string;
      checkOutDate: string;
      allowedShifts: ShiftId[];
      guestMeals?: ShiftId[][];
      notes?: string;
    }
  ) {
    return request<{ room: RoomRecord; printRecord: PrintRecord }>(`/api/rooms/${encodeURIComponent(id)}/checkin`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  copyRoom(id: string, payload: { targetRoomNumbers: number[]; overwrite?: boolean }) {
    return request<{ rooms: RoomRecord[]; printRecords: PrintRecord[] }>(`/api/rooms/${encodeURIComponent(id)}/copy`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  checkOutRoom(id: string) {
    return request<{ room: RoomRecord }>(`/api/rooms/${encodeURIComponent(id)}/checkout`, {
      method: 'POST',
    });
  },

  updateRoom(
    id: string,
    payload: {
      reservationCode?: string;
      nationality?: string;
      buffetType?: BuffetType;
      paxCount?: number;
      checkInDate?: string;
      checkOutDate?: string;
      allowedShifts?: ShiftId[];
      guestMeals?: ShiftId[][];
      notes?: string;
    }
  ) {
    return request<{ room: RoomRecord }>(`/api/rooms/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getSpecialBarcodes(params: { hotelId?: string; category?: string } = {}) {
    const q = new URLSearchParams();
    if (params.hotelId) q.set('hotelId', params.hotelId);
    if (params.category) q.set('category', params.category);
    return request<{ barcodes: SpecialBarcodeRecord[] }>(`/api/special-barcodes?${q.toString()}`);
  },

  createSpecialBarcode(payload: {
    hotelId: HotelId;
    category: SpecialCategory;
    reservationCode?: string;
    nationality: string;
    organization?: string;
    buffetType: BuffetType;
    paxCount: number;
    validFrom: string;
    validUntil: string;
    allowedShifts: ShiftId[];
    notes?: string;
  }) {
    return request<{ barcode: SpecialBarcodeRecord; printRecord: PrintRecord }>('/api/special-barcodes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSpecialBarcode(id: string, payload: Partial<{ isActive: boolean; notes: string }>) {
    return request<{ barcode: SpecialBarcodeRecord }>(`/api/special-barcodes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteSpecialBarcode(id: string) {
    return request<{ ok: boolean }>(`/api/special-barcodes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getPrintRecords(params: { hotelId?: string; sourceType?: string; printed?: string; search?: string } = {}) {
    const q = new URLSearchParams();
    if (params.hotelId) q.set('hotelId', params.hotelId);
    if (params.sourceType) q.set('sourceType', params.sourceType);
    if (params.printed) q.set('printed', params.printed);
    if (params.search) q.set('search', params.search);
    return request<{ records: PrintRecord[] }>(`/api/print-records?${q.toString()}`);
  },

  markPrintRecordsPrinted(ids: string[]) {
    return request<{ records: PrintRecord[] }>('/api/print-records/mark-printed', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  deletePrintRecord(id: string) {
    return request<{ ok: boolean; message: string }>(`/api/print-records/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  createPrintJob(payload: {
    lang?: 'en' | 'ar';
    title?: string;
    items: Array<{
      id: string;
      hotelId: string;
      categoryLabel: string;
      guestNumber: number;
      totalGuests: number;
      nationality: string;
      buffetType: BuffetType;
      checkInDate: string;
      allowedShifts: ShiftId[];
      barcodeSerial: string;
    }>;
  }) {
    return request<{ jobId: string; printUrl: string; expiresInSeconds: number }>('/api/print-jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAuditLogs(params: {
    hotelId?: string;
    action?: string;
    search?: string;
    roomOnly?: boolean;
    roomNumber?: number;
    startDate?: string;
    endDate?: string;
  } = {}) {
    const q = new URLSearchParams();
    if (params.hotelId) q.set('hotelId', params.hotelId);
    if (params.action) q.set('action', params.action);
    if (params.search) q.set('search', params.search);
    if (params.roomOnly) q.set('roomOnly', 'true');
    if (params.roomNumber) q.set('roomNumber', String(params.roomNumber));
    if (params.startDate) q.set('startDate', params.startDate);
    if (params.endDate) q.set('endDate', params.endDate);
    return request<{ logs: AuditLogRecord[]; retentionDays?: number }>(`/api/audit-logs?${q.toString()}`);
  },

  async verifyScan(payload: { barcodeSerial: string; selectedShift: ShiftId | 'AUTO'; selectedHotelId: HotelId | 'ALL' }) {
    const res = await request<{ scan: ScanLogRecord; clock: ServerClockPayload }>('/api/scans/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async getScanReport(params: {
    date?: string;
    hotelId?: string;
    shift?: string;
    buffet?: string;
    result?: string;
    source?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    const res = await request<{
      scans: ScanLogRecord[];
      summary: ReportSummaryPayload;
      shiftBreakdown: ShiftReportMetrics[];
      clock: ServerClockPayload;
    }>(`/api/reports/scans?${q.toString()}`);
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async getEligibleGuestsReport(params: {
    date?: string;
    hotelId?: string;
    meal?: MealSelectionFilter;
    buffet?: string;
    source?: string;
  }) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    const res = await request<EligibleGuestsReportPayload & { clock: ServerClockPayload }>(
      `/api/reports/eligible-guests?${q.toString()}`
    );
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  async getDailyGuestSummary(params: {
    startDate?: string;
    endDate?: string;
    hotelId?: string;
  }) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    const res = await request<DailyGuestSummaryPayload & { clock: ServerClockPayload }>(
      `/api/reports/daily-summary?${q.toString()}`
    );
    syncServerClock(res.clock.utcNowMs);
    return res;
  },

  getUsers() {
    return request<{ users: UserPublic[] }>('/api/users');
  },

  createUser(payload: {
    id?: string;
    username: string;
    fullName: string;
    password: string;
    passwordSalt?: string;
    createdAt?: string;
    role: UserRole;
    hotelIds: HotelId[];
  }) {
    return request<{ user: UserPublic; firstUserCreated?: boolean }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser(
    id: string,
    payload: Partial<{
      fullName: string;
      isActive: boolean;
      role: UserRole;
      hotelIds: HotelId[];
      newPassword: string;
      passwordSalt: string;
    }>
  ) {
    return request<{ user: UserPublic }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteUser(id: string) {
    return request<{ ok: boolean }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
