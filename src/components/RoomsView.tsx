import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Copy, Grid3X3, History, List, Printer, Search, UserCheck, UserMinus, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  ALL_SHIFTS,
  buildGuestBarcodeSerial,
  COMMON_NATIONALITIES,
  formatDdMmYy,
  getFloorRowChunks,
  getGmt3DateKey,
  getGuestAllowedShifts,
  getHotelConfig,
  getUniqueShiftUnion,
  HOTEL_LIST,
  isHybridGuestMeals,
  MAX_GUESTS_PER_ROOM,
  RAMADAN_SHIFTS,
  REGULAR_SHIFTS,
  ROOMS_PER_FLOOR_ROW,
} from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import {
  BuffetType,
  HotelId,
  RoomRecord,
  RoomStatus,
  ShiftId,
  UserPublic,
  UserRole,
} from '../lib/types';
import { BarcodeSvg } from './BarcodeSvg';
import { DatePickerDdMmYy } from './DatePickerDdMmYy';
import { PrintBarcodeModal, PrintableStickerItem } from './PrintBarcodeModal';
import { RoomActivityPanel } from './RoomActivityPanel';
import { RoomOccupancyChart } from './RoomOccupancyChart';

interface RoomsViewProps {
  user: UserPublic;
  initialHotelId?: HotelId;
  clockMs: number;
}

function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function RoomsView({ user, initialHotelId, clockMs }: RoomsViewProps) {
  const {
    t,
    hotelName,
    hotelShortName,
    buffetLabel,
    shiftLabel,
    nationalityLabel,
    mealSummaryLabel,
  } = useI18n();

  const allowedHotels = useMemo(
    () => (user.role === UserRole.SUPERADMIN ? HOTEL_LIST.map((h) => h.id) : user.hotelIds),
    [user]
  );

  const [selectedHotel, setSelectedHotel] = useState<HotelId>(
    initialHotelId && allowedHotels.includes(initialHotelId) ? initialHotelId : allowedHotels[0]
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | RoomStatus>('ALL');
  const [buffetFilter, setBuffetFilter] = useState<'ALL' | BuffetType>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'floors' | 'table' | 'activity'>('floors');
  const [activityRoomFilter, setActivityRoomFilter] = useState('');

  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [activeRoom, setActiveRoom] = useState<RoomRecord | null>(null);
  const [printItems, setPrintItems] = useState<PrintableStickerItem[] | null>(null);
  const [printRecordIds, setPrintRecordIds] = useState<string[]>([]);

  // Copy Room modal state
  const [copySource, setCopySource] = useState<RoomRecord | null>(null);
  const [copyManualInput, setCopyManualInput] = useState('');
  const [copySelectedTargets, setCopySelectedTargets] = useState<Set<number>>(new Set());
  const [copySaving, setCopySaving] = useState(false);
  const [copyError, setCopyError] = useState('');

  const today = getGmt3DateKey(clockMs);
  const [nationality, setNationality] = useState('Indonesian');
  const [customNationality, setCustomNationality] = useState('');
  const [buffetType, setBuffetType] = useState<BuffetType>(BuffetType.INDONESIAN);
  const [paxCount, setPaxCount] = useState(2);
  const [checkInDate, setCheckInDate] = useState(today);
  const [checkOutDate, setCheckOutDate] = useState(addDays(today, 3));
  const [allowedShifts, setAllowedShifts] = useState<ShiftId[]>([...REGULAR_SHIFTS]);
  const [hybridMode, setHybridMode] = useState(false);
  const [guestMeals, setGuestMeals] = useState<ShiftId[][]>(
    Array.from({ length: MAX_GUESTS_PER_ROOM }, () => [...REGULAR_SHIFTS])
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const hotelCfg = getHotelConfig(selectedHotel);

  const loadRooms = async (hotelId: HotelId) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getRooms({ hotelId });
      setRooms(res.rooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noRoomsMatch'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms(selectedHotel);
  }, [selectedHotel]);

  const floorNumbers = useMemo(
    () => Array.from({ length: hotelCfg.totalFloors }, (_, i) => i + 1),
    [hotelCfg.totalFloors]
  );

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (buffetFilter !== 'ALL' && (r.status !== RoomStatus.CHECKED_IN || r.buffetType !== buffetFilter)) return false;
      if (q) {
        const serials = (r.guestBarcodes ?? []).map((g) => g.serial).join(' ');
        const hay = `${r.roomNumber} ${r.nationality} ${nationalityLabel(r.nationality)} ${r.buffetType} ${buffetLabel(r.buffetType)} ${serials}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rooms, statusFilter, buffetFilter, search, nationalityLabel, buffetLabel]);

  const floorSections = useMemo(() => {
    const hasFilter = search.trim() !== '' || statusFilter !== 'ALL' || buffetFilter !== 'ALL';
    return floorNumbers
      .map((floor) => {
        const floorRooms = filteredRooms
          .filter((r) => r.floor === floor)
          .sort((a, b) => a.roomNumber - b.roomNumber);
        const totalOnFloor = rooms.filter((r) => r.floor === floor).length;
        const checkedInOnFloor = rooms.filter((r) => r.floor === floor && r.status === RoomStatus.CHECKED_IN).length;
        const rows = getFloorRowChunks(floorRooms, ROOMS_PER_FLOOR_ROW);
        return {
          floor,
          totalOnFloor,
          checkedInOnFloor,
          roomCount: floorRooms.length,
          firstRoom: floorRooms[0]?.roomNumber,
          lastRoom: floorRooms[floorRooms.length - 1]?.roomNumber,
          rows,
        };
      })
      .filter((sec) => !hasFilter || sec.roomCount > 0);
  }, [floorNumbers, filteredRooms, rooms, search, statusFilter, buffetFilter]);

  const hotelStats = useMemo(() => {
    const checkedInRooms = rooms.filter((r) => r.status === RoomStatus.CHECKED_IN);
    const checkedIn = checkedInRooms.length;
    const vacant = rooms.filter((r) => r.status === RoomStatus.VACANT).length;
    const indonesianRooms = checkedInRooms.filter((r) => r.buffetType === BuffetType.INDONESIAN).length;
    const arabicRooms = checkedInRooms.filter((r) => r.buffetType === BuffetType.ARABIC).length;
    const outTodayRooms = checkedInRooms.filter((r) => r.checkOutDate === today).length;
    return { checkedIn, vacant, indonesianRooms, arabicRooms, outTodayRooms };
  }, [rooms, today]);

  const openRoomModal = (room: RoomRecord) => {
    setActiveRoom(room);
    setModalError('');
    const isCI = room.status === RoomStatus.CHECKED_IN;
    const savedNat = isCI && room.nationality ? room.nationality.trim() : 'Indonesian';
    const isPresetNat = COMMON_NATIONALITIES.some((n) => n !== 'Other' && n === savedNat);
    if (isPresetNat) {
      setNationality(savedNat);
      setCustomNationality('');
    } else {
      setNationality('Other');
      setCustomNationality(savedNat === 'Other' ? '' : savedNat);
    }
    setBuffetType(isCI ? room.buffetType : BuffetType.INDONESIAN);
    setPaxCount(isCI ? Math.min(Math.max(room.paxCount, 1), MAX_GUESTS_PER_ROOM) : 2);
    setCheckInDate(isCI && room.checkInDate ? room.checkInDate : today);
    setCheckOutDate(isCI && room.checkOutDate ? room.checkOutDate : addDays(today, 3));
    const fallbackShifts =
      isCI && room.allowedShifts.length > 0 ? [...room.allowedShifts] : [...REGULAR_SHIFTS];
    setAllowedShifts(fallbackShifts);
    const nextGuestMeals = Array.from({ length: MAX_GUESTS_PER_ROOM }, (_, idx) => {
      const existing = isCI ? room.guestBarcodes?.[idx] : undefined;
      return existing ? getGuestAllowedShifts(existing, fallbackShifts) : [...fallbackShifts];
    });
    setGuestMeals(nextGuestMeals);
    setHybridMode(isCI && isHybridGuestMeals(room.guestBarcodes, fallbackShifts));
    setNotes(isCI ? room.notes : '');
  };

  const openCopyModal = (source: RoomRecord) => {
    setCopySource(source);
    setCopyManualInput('');
    setCopySelectedTargets(new Set());
    setCopyError('');
  };

  const toggleCopyRoom = (roomNumber: number) => {
    setCopySelectedTargets((prev) => {
      const next = new Set(prev);
      if (next.has(roomNumber)) next.delete(roomNumber);
      else next.add(roomNumber);
      return next;
    });
  };

  const handleConfirmCopy = async (e: FormEvent) => {
    e.preventDefault();
    if (!copySource) return;
    setCopyError('');

    const manualNumbers = copyManualInput
      .split(/[\s,;]+/)
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

    const targets = Array.from(new Set([...Array.from(copySelectedTargets), ...manualNumbers])).filter(
      (n) => n !== copySource.roomNumber
    );

    if (targets.length === 0) {
      setCopyError(t('errCopySelectOne'));
      return;
    }

    setCopySaving(true);
    try {
      const res = await api.copyRoom(copySource.id, {
        targetRoomNumbers: targets,
        overwrite: false,
      });
      const updatedMap = new Map(res.rooms.map((r) => [r.id, r]));
      setRooms((prev) => prev.map((r) => updatedMap.get(r.id) ?? r));
      setCopySource(null);
      setActiveRoom(null);
      setFeedback(
        t('msgRoomCopied', {
          src: copySource.roomNumber,
          targets: res.rooms.map((r) => r.roomNumber).join(', '),
        })
      );
      setTimeout(() => setFeedback(''), 5500);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : t('errCopySelectOne'));
    } finally {
      setCopySaving(false);
    }
  };

  const toggleShift = (shift: ShiftId) => {
    setAllowedShifts((prev) => {
      const next = prev.includes(shift) ? (prev.length > 1 ? prev.filter((s) => s !== shift) : prev) : [...prev, shift];
      if (!hybridMode) {
        setGuestMeals(Array.from({ length: MAX_GUESTS_PER_ROOM }, () => [...next]));
      }
      return next;
    });
  };

  const toggleGuestShift = (guestIdx: number, shift: ShiftId) => {
    setGuestMeals((prev) =>
      prev.map((shifts, idx) => {
        if (idx !== guestIdx) return shifts;
        return shifts.includes(shift)
          ? shifts.length > 1
            ? shifts.filter((s) => s !== shift)
            : shifts
          : [...shifts, shift];
      })
    );
  };

  const roomToStickers = (room: RoomRecord): PrintableStickerItem[] =>
    (room.guestBarcodes ?? []).map((g) => ({
      id: `${room.id}-g${g.guestNumber}`,
      hotelId: room.hotelId,
      categoryLabel: `Room ${room.roomNumber}`,
      guestNumber: g.guestNumber,
      totalGuests: room.paxCount,
      nationality: room.nationality,
      buffetType: room.buffetType,
      checkInDate: room.checkInDate,
      checkOutDate: room.checkOutDate,
      allowedShifts: getGuestAllowedShifts(g, room.allowedShifts),
      barcodeSerial: g.serial,
    }));

  const handleSaveRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    setModalError('');

    const finalNationality = (nationality === 'Other' ? customNationality : nationality).trim();
    if (!finalNationality) {
      setModalError(t('errNationalityReq'));
      return;
    }
    if (activeRoom.status !== RoomStatus.CHECKED_IN && checkInDate < today) {
      setModalError(t('errCheckInOld', { d: formatDdMmYy(today) }));
      return;
    }
    if (checkOutDate < checkInDate) {
      setModalError(t('errCheckOutBefore'));
      return;
    }

    const effectiveGuestMeals = hybridMode
      ? guestMeals.slice(0, paxCount)
      : Array.from({ length: paxCount }, () => [...allowedShifts]);
    const effectiveAllowedShifts = getUniqueShiftUnion(
      effectiveGuestMeals.map((shifts, idx) => ({
        guestNumber: idx + 1,
        serial: '',
        allowedShifts: shifts,
      })),
      allowedShifts
    );

    setSaving(true);
    try {
      const updated =
        activeRoom.status === RoomStatus.CHECKED_IN
          ? (
              await api.updateRoom(activeRoom.id, {
                nationality: finalNationality,
                buffetType,
                paxCount,
                checkInDate,
                checkOutDate,
                allowedShifts: effectiveAllowedShifts,
                guestMeals: effectiveGuestMeals,
                notes: notes.trim(),
              })
            ).room
          : (
              await api.checkInRoom(activeRoom.id, {
                nationality: finalNationality,
                buffetType,
                paxCount,
                checkInDate,
                checkOutDate,
                allowedShifts: effectiveAllowedShifts,
                guestMeals: effectiveGuestMeals,
                notes: notes.trim(),
              })
            ).room;

      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setActiveRoom(updated);
      setFeedback(
        activeRoom.status === RoomStatus.CHECKED_IN
          ? t('msgRoomUpdated', { n: updated.roomNumber, pax: updated.paxCount })
          : t('msgRoomCheckedIn', { n: updated.roomNumber, pax: updated.paxCount })
      );
      setTimeout(() => setFeedback(''), 4500);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('errNationalityReq'));
    } finally {
      setSaving(false);
    }
  };

  const handleCheckOut = async () => {
    if (!activeRoom) return;
    setSaving(true);
    setModalError('');
    try {
      const res = await api.checkOutRoom(activeRoom.id);
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      setActiveRoom(null);
      setFeedback(t('msgRoomCheckedOut', { n: res.room.roomNumber }));
      setTimeout(() => setFeedback(''), 4500);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t('noRoomsMatch'));
    } finally {
      setSaving(false);
    }
  };

  const previewSerialExample =
    activeRoom && checkOutDate
      ? buildGuestBarcodeSerial({
          roomNumber: activeRoom.roomNumber,
          checkOutDate,
          guestNumber: 1,
        })
      : '';

  const vacantRoomsByFloor = useMemo(() => {
    if (!copySource) return [] as Array<{ floor: number; rooms: RoomRecord[] }>;
    const floorsMap = new Map<number, RoomRecord[]>();
    for (const r of rooms) {
      if (r.roomNumber === copySource.roomNumber) continue;
      if (r.status === RoomStatus.CHECKED_IN) continue;
      const list = floorsMap.get(r.floor) ?? [];
      list.push(r);
      floorsMap.set(r.floor, list);
    }
    return Array.from(floorsMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([floor, list]) => ({
        floor,
        rooms: list.sort((a, b) => a.roomNumber - b.roomNumber),
      }));
  }, [rooms, copySource]);

  const totalVacantForCopy = useMemo(
    () => vacantRoomsByFloor.reduce((sum, g) => sum + g.rooms.length, 0),
    [vacantRoomsByFloor]
  );

  return (
    <div className="space-y-5">
      {/* Real Uploaded Hotel Photo Banner */}
      <div className="relative h-44 rounded-2xl overflow-hidden border border-[#E8CFD2] bg-[#3B0A12] shadow-md">
        <img
          src={hotelCfg.imagePath}
          alt={hotelName(selectedHotel)}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#3B0A12]/90 via-[#5C0E1B]/35 to-transparent" />
        <div className="absolute bottom-4 start-5 end-5 flex flex-wrap items-end justify-between gap-3 text-white">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{hotelName(selectedHotel)}</h2>
            <p className="text-xs text-white/85 tabular-nums">
              {t('roomsBannerSummary', {
                floors: hotelCfg.totalFloors,
                last: hotelCfg.lastRoomNumber,
                total: hotelCfg.totalRooms,
                ci: hotelStats.checkedIn,
                empty: hotelStats.vacant,
              })}
            </p>
          </div>
          {allowedHotels.length > 1 && (
            <div className="flex items-center gap-1 rounded-lg bg-white/15 backdrop-blur-xs p-1 border border-white/20">
              {allowedHotels.map((hid) => {
                const cfg = getHotelConfig(hid);
                return (
                  <button
                    key={hid}
                    type="button"
                    onClick={() => {
                      setSelectedHotel(hid);
                      setActivityRoomFilter('');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      selectedHotel === hid
                        ? 'bg-white text-[#881337] shadow-sm'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {hotelShortName(hid)} ({cfg.totalRooms})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filled vs Remaining Pie / Donut Chart */}
      <RoomOccupancyChart
        totalRooms={hotelCfg.totalRooms}
        indonesianRooms={hotelStats.indonesianRooms}
        arabicRooms={hotelStats.arabicRooms}
        outTodayRooms={hotelStats.outTodayRooms}
        vacantRooms={hotelStats.vacant}
      />

      {feedback && (
        <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#065F46]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Section Submenu Tabs (All Floors / Table List / Activity Review) & Filters */}
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label={t('navRooms')} className="inline-flex items-center gap-1 rounded-xl bg-[#FDF2F3] border border-[#F3D5D8] p-1">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'floors'}
              onClick={() => setViewMode('floors')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'floors'
                  ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                  : 'text-[#7F1426] hover:bg-white/80'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              {t('allFloorsTab', { n: hotelCfg.totalFloors })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                  : 'text-[#7F1426] hover:bg-white/80'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              {t('tableListTab')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'activity'}
              onClick={() => setViewMode('activity')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'activity'
                  ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                  : 'text-[#7F1426] hover:bg-white/80'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              {t('activityReviewTab')}
            </button>
          </div>

          <p className="text-xs font-semibold text-[#9F1239] tabular-nums">
            {selectedHotel === HotelId.ROYAL_MAJESTIC ? t('rowsPerFloorRM') : t('rowsPerFloorAM')}
          </p>
        </div>

        {viewMode !== 'activity' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F5E6E8]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#9F1239] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('roomSearchPlaceholder')}
                className="w-full rounded-lg border border-[#E8CFD2] bg-[#FFF8F8] ps-9 pe-3 py-2 text-xs text-[#1C1917] focus:border-[#A31D2B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('allRoomStatuses')}>
              {(
                [
                  { id: 'ALL', label: t('all') },
                  { id: RoomStatus.CHECKED_IN, label: t('checkedIn') },
                  { id: RoomStatus.VACANT, label: t('emptyVacant') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                    statusFilter === opt.id
                      ? 'bg-[#9F1239] text-white shadow-xs'
                      : 'text-[#7F1426] hover:bg-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('allBuffetTypes')}>
              {(
                [
                  { id: 'ALL', label: t('allBuffets') },
                  { id: BuffetType.INDONESIAN, label: t('indonesianBuffet') },
                  { id: BuffetType.ARABIC, label: t('arabicBuffet') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBuffetFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                    buffetFilter === opt.id
                      ? opt.id === BuffetType.INDONESIAN
                        ? 'bg-[#059669] text-white shadow-xs'
                        : opt.id === BuffetType.ARABIC
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'bg-[#9F1239] text-white shadow-xs'
                      : 'text-[#7F1426] hover:bg-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Rooms View */}
      {viewMode === 'activity' ? (
        <RoomActivityPanel hotelId={selectedHotel} initialRoomFilter={activityRoomFilter} />
      ) : loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-44 rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
          ))}
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="rounded-xl bg-white border border-[#E2E8F0] p-10 text-center text-sm text-[#64748B]">
          {t('noRoomsMatch')}
        </div>
      ) : viewMode === 'floors' ? (
        <div className="space-y-4" data-testid="all-floors-list">
          {/* Compact Color Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-white/95 border border-[#E8CFD2] px-4 py-2.5 text-xs text-[#1C1917] shadow-xs">
            <span className="inline-flex items-center gap-2 font-semibold text-[#065F46]">
              <span className="w-3.5 h-3.5 rounded-sm bg-gradient-to-br from-[#D1FAE5] to-[#6EE7B7] border border-[#10B981]" />
              {t('indonesianBuffet')}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[#1E40AF]">
              <span className="w-3.5 h-3.5 rounded-sm bg-gradient-to-br from-[#DBEAFE] to-[#93C5FD] border border-[#3B82F6]" />
              {t('arabicBuffet')}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[#92400E]">
              <span className="w-3.5 h-3.5 rounded-sm bg-gradient-to-br from-[#FEF3C7] to-[#FCD34D] border border-[#F59E0B]" />
              {t('outToday')}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[#0369A1]">
              <span className="w-3.5 h-3.5 rounded-sm bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD] border border-[#38BDF8]" />
              {t('emptyVacant')}
            </span>
          </div>

          {floorSections.map((section) => (
            <section
              key={section.floor}
              data-testid={`floor-section-${section.floor}`}
              className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-bold text-white">{t('floorN', { n: section.floor })}</h3>
                  <span className="text-xs text-rose-100 tabular-nums">
                    <span className="font-mono inline-block" dir="ltr">
                      {section.firstRoom}–{section.lastRoom}
                    </span>{' '}
                    ({t('roomsCount', { n: section.totalOnFloor })})
                  </span>
                </div>
                <span className="text-xs font-semibold tabular-nums text-amber-100">
                  {t('floorCheckedInEmpty', {
                    ci: section.checkedInOnFloor,
                    empty: section.totalOnFloor - section.checkedInOnFloor,
                  })}
                </span>
              </div>

              <div className="p-3 space-y-2 overflow-x-auto bg-gradient-to-b from-[#FDF5F5] to-[#FFFFFF]">
                {section.rows.map((rowRooms, rowIdx) => (
                  <div
                    key={rowIdx}
                    data-testid={`floor-${section.floor}-row-${rowIdx + 1}`}
                    className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 min-w-[260px]"
                  >
                    {rowRooms.map((room) => {
                      const isCheckedIn = room.status === RoomStatus.CHECKED_IN;
                      const isOutToday = isCheckedIn && room.checkOutDate === today;
                      const isIndo = isCheckedIn && room.buffetType === BuffetType.INDONESIAN;
                      const cardColor = !isCheckedIn
                        ? 'bg-gradient-to-br from-[#F0F9FF] to-[#E0F2FE] border-[#7DD3FC] hover:from-[#E0F2FE] hover:to-[#BAE6FD] hover:border-[#0284C7]'
                        : isOutToday
                        ? 'bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] border-[#F59E0B] hover:border-[#B45309] shadow-xs'
                        : isIndo
                        ? 'bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0] border-[#10B981] hover:border-[#047857] shadow-xs'
                        : 'bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE] border-[#3B82F6] hover:border-[#1D4ED8] shadow-xs';
                      const numColor = !isCheckedIn
                        ? 'text-[#0C4A6E]'
                        : isOutToday
                        ? 'text-[#78350F]'
                        : isIndo
                        ? 'text-[#064E3B]'
                        : 'text-[#1E3A8A]';
                      const subColor = !isCheckedIn
                        ? 'text-[#0369A1]'
                        : isOutToday
                        ? 'text-[#92400E]'
                        : isIndo
                        ? 'text-[#065F46]'
                        : 'text-[#1D4ED8]';
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => openRoomModal(room)}
                          className={`text-start rounded-lg border px-2.5 py-2 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between min-h-[82px] ${cardColor}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className={`font-mono text-xs font-bold tabular-nums ${numColor}`} dir="ltr">
                              {room.roomNumber}
                            </span>
                            <span className={`text-[10px] font-bold tabular-nums whitespace-nowrap ${subColor}`}>
                              {isCheckedIn ? t('paxShort', { n: room.paxCount }) : t('empty')}
                            </span>
                          </div>

                          {isCheckedIn ? (
                            <div className="mt-1 space-y-0.5">
                              <p className={`text-[11px] font-semibold truncate ${numColor}`}>
                                {nationalityLabel(room.nationality)}
                              </p>
                              <p className={`text-[10px] font-semibold truncate ${subColor}`}>
                                {isOutToday
                                  ? t('outToday')
                                  : isIndo
                                  ? t('indoShort')
                                  : buffetLabel(BuffetType.ARABIC)}{' '}
                                · <span dir="ltr" className="font-mono inline-block">{formatDdMmYy(room.checkOutDate)}</span>
                              </p>
                            </div>
                          ) : (
                            <p className="mt-1 text-[10px] font-semibold text-[#0284C7]">{t('checkInAction')}</p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">{t('room')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('status')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('nationality')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('buffet')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('pax')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('checkInDdMmYy')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('primarySerial')}</th>
                  <th className="py-3 px-4 font-semibold text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {filteredRooms.map((room, idx) => {
                  const isCi = room.status === RoomStatus.CHECKED_IN;
                  const isOut = isCi && room.checkOutDate === today;
                  const isIndo = isCi && room.buffetType === BuffetType.INDONESIAN;
                  const rowBg = !isCi
                    ? idx % 2 === 0
                      ? 'bg-[#F0F9FF]/55 hover:bg-[#E0F2FE]/80'
                      : 'bg-white hover:bg-[#E0F2FE]/80'
                    : isOut
                    ? 'bg-[#FEF3C7]/65 hover:bg-[#FDE68A]/75'
                    : isIndo
                    ? 'bg-[#D1FAE5]/55 hover:bg-[#A7F3D0]/65'
                    : 'bg-[#DBEAFE]/55 hover:bg-[#BFDBFE]/65';
                  return (
                  <tr key={room.id} className={`transition-colors ${rowBg}`}>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#0F172A] tabular-nums" dir="ltr">
                      {room.roomNumber}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          isOut ? 'text-[#B45309]' : isIndo ? 'text-[#047857]' : isCi ? 'text-[#1D4ED8]' : 'text-[#0369A1]'
                        }`}
                      >
                        {isOut ? t('outToday') : isCi ? t('checkedIn') : t('empty')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-[#0F172A] font-medium">
                      {room.nationality ? nationalityLabel(room.nationality) : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#334155]">
                      {isCi ? buffetLabel(room.buffetType) : '—'}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-[#334155]" dir="ltr">
                      {room.status === RoomStatus.CHECKED_IN ? `${room.paxCount} / 5` : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] tabular-nums text-[#475569] whitespace-nowrap" dir="ltr">
                      {room.status === RoomStatus.CHECKED_IN ? formatDdMmYy(room.checkInDate) : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#334155] whitespace-nowrap" dir="ltr">
                      {room.guestBarcodes?.[0]?.serial || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {room.status === RoomStatus.CHECKED_IN && (
                          <button
                            type="button"
                            onClick={() => openCopyModal(room)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#334155] hover:text-[#0F172A] hover:underline"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {t('copy')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openRoomModal(room)}
                          className="text-xs font-bold text-[#9F1239] hover:text-[#7F1426] hover:underline"
                        >
                          {room.status === RoomStatus.CHECKED_IN ? t('manageAction') : t('checkInAction')}
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Room Check-In / Edit Modal */}
      {activeRoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('manageRoomTitle', { n: activeRoom.roomNumber })}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onClick={() => setActiveRoom(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A] tabular-nums">
                  {hotelName(selectedHotel)} · {t('room')} <span dir="ltr" className="inline-block">{activeRoom.roomNumber}</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  {t('roomModalSubtitle', { floor: activeRoom.floor })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const rn = String(activeRoom.roomNumber);
                    setActiveRoom(null);
                    setActivityRoomFilter(rn);
                    setViewMode('activity');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                >
                  <History className="w-3.5 h-3.5" />
                  {t('roomActivityTab')}
                </button>
                <button
                  type="button"
                  aria-label={t('close')}
                  onClick={() => setActiveRoom(null)}
                  className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {activeRoom.status === RoomStatus.CHECKED_IN && activeRoom.guestBarcodes.length > 0 && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      {t('generatedGuestBarcodes', { n: activeRoom.guestBarcodes.length })}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openCopyModal(activeRoom)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {t('copyToOtherRooms')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrintRecordIds(activeRoom.printRecordId ? [activeRoom.printRecordId] : []);
                          setPrintItems(roomToStickers(activeRoom));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#9F1239] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#881337]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {t('printLabelsBtn')}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeRoom.guestBarcodes.map((g) => (
                      <div key={g.guestNumber} className="rounded border border-[#E8CFD2] bg-white p-2.5 text-center">
                        <p className="text-[10px] font-semibold text-[#9F1239] mb-1">
                          {hotelShortName(selectedHotel)} · {t('guestOfTotal', { g: g.guestNumber, t: activeRoom.paxCount })} ·{' '}
                          {getGuestAllowedShifts(g, activeRoom.allowedShifts)
                            .map((s) => shiftLabel(s))
                            .join(' / ')}
                        </p>
                        <div dir="ltr">
                          <BarcodeSvg value={g.serial} height={38} className="w-full" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {modalError && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {modalError}
                </div>
              )}

              <form onSubmit={handleSaveRoom} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-xs font-medium text-[#334155] mb-1.5">
                      {t('guestsInRoom')}
                    </span>
                    <div className="grid grid-cols-5 gap-2" role="group" aria-label={t('guestsInRoom')}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setPaxCount(n)}
                          className={`rounded-lg border py-2 text-sm font-semibold tabular-nums transition-colors ${
                            paxCount === n
                              ? 'border-[#9F1239] bg-[#9F1239] text-white'
                              : 'border-[#E8CFD2] bg-white text-[#334155] hover:bg-[#FFF1F2]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#334155] mb-1.5">
                      {t('buffetType')}
                    </span>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('buffetType')}>
                      <button
                        type="button"
                        onClick={() => setBuffetType(BuffetType.INDONESIAN)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          buffetType === BuffetType.INDONESIAN
                            ? 'border-[#16A34A] bg-[#DCFCE7] text-[#14532D]'
                            : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {t('indonesianBuffet')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuffetType(BuffetType.ARABIC)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          buffetType === BuffetType.ARABIC
                            ? 'border-[#2563EB] bg-[#DBEAFE] text-[#1E3A8A]'
                            : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {t('arabicBuffet')}
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <span className="block text-xs font-medium text-[#334155] mb-1.5">
                      {t('nationality')}
                    </span>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('nationality')}>
                      {COMMON_NATIONALITIES.map((nat) => (
                        <button
                          key={nat}
                          type="button"
                          onClick={() => {
                            setNationality(nat);
                            if (nat !== 'Other') setCustomNationality('');
                          }}
                          className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            nationality === nat
                              ? 'border-[#9F1239] bg-[#9F1239] text-white'
                              : 'border-[#E8CFD2] bg-white text-[#334155] hover:bg-[#FFF1F2]'
                          }`}
                        >
                          {nationalityLabel(nat)}
                        </button>
                      ))}
                    </div>
                    {nationality === 'Other' && (
                      <div className="mt-2.5">
                        <label htmlFor="room-custom-nationality" className="block text-xs font-medium text-[#334155] mb-1">
                          {t('customNationalityLabel')}
                        </label>
                        <input
                          id="room-custom-nationality"
                          type="text"
                          required
                          autoFocus
                          maxLength={60}
                          value={customNationality}
                          onChange={(e) => setCustomNationality(e.target.value)}
                          placeholder={t('customNationalityPlaceholder')}
                          className="w-full rounded-lg border border-[#A31D2B]/60 bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="room-checkin" className="block text-xs font-medium text-[#334155]">
                      {t('checkInDateLabel')}
                    </label>
                    <DatePickerDdMmYy
                      id="room-checkin"
                      required
                      min={activeRoom.status === RoomStatus.CHECKED_IN && activeRoom.checkInDate < today ? activeRoom.checkInDate : today}
                      value={checkInDate}
                      onChange={(val) => {
                        if (!val) return;
                        setCheckInDate(val);
                        if (checkOutDate < val) setCheckOutDate(val);
                      }}
                      className="mt-1 w-full"
                    />
                  </div>

                  <div>
                    <label htmlFor="room-checkout" className="block text-xs font-medium text-[#334155]">
                      {t('checkOutDateLabel', { d: formatDdMmYy(checkOutDate) })}
                    </label>
                    <DatePickerDdMmYy
                      id="room-checkout"
                      required
                      min={checkInDate || today}
                      value={checkOutDate}
                      onChange={(val) => {
                        if (val) setCheckOutDate(val);
                      }}
                      className="mt-1 w-full"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#334155]">
                        {t('mealEligibleShifts')}
                      </span>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#9F1239] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={hybridMode}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setHybridMode(next);
                            if (next) {
                              setGuestMeals((prev) =>
                                prev.map((arr) => (arr.length > 0 ? arr : [...allowedShifts]))
                              );
                            } else {
                              setGuestMeals(Array.from({ length: MAX_GUESTS_PER_ROOM }, () => [...allowedShifts]));
                            }
                          }}
                          className="rounded border-[#E8CFD2] text-[#9F1239]"
                        />
                        {t('hybridModeLabel')}
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAllowedShifts([...REGULAR_SHIFTS]);
                          setGuestMeals(Array.from({ length: MAX_GUESTS_PER_ROOM }, () => [...REGULAR_SHIFTS]));
                        }}
                        className="rounded-md border border-[#E8CFD2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#57534E] hover:border-[#9F1239] hover:text-[#9F1239] transition-colors"
                      >
                        {t('regularMealsPreset')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAllowedShifts([...RAMADAN_SHIFTS]);
                          setGuestMeals(Array.from({ length: MAX_GUESTS_PER_ROOM }, () => [...RAMADAN_SHIFTS]));
                        }}
                        className="rounded-md border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7] transition-colors"
                      >
                        {t('ramadanMealsPreset')}
                      </button>
                    </div>

                    {!hybridMode ? (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {ALL_SHIFTS.map((shift) => {
                          const checked = allowedShifts.includes(shift);
                          const isRamadan = shift === ShiftId.IFTAR || shift === ShiftId.SUHOOR;
                          return (
                            <button
                              key={shift}
                              type="button"
                              onClick={() => toggleShift(shift)}
                              className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                                checked
                                  ? isRamadan
                                    ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                                    : 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                                  : 'border-[#E8CFD2] bg-white text-[#57534E] hover:bg-[#FAF7F7]'
                              }`}
                            >
                              {shiftLabel(shift)}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[#E8CFD2] bg-[#FDF8F8] p-3 space-y-2">
                        <p className="text-[11px] text-[#78716C]">{t('hybridModeHint')}</p>
                        {Array.from({ length: paxCount }, (_, idx) => {
                          const gNum = idx + 1;
                          const gShifts = guestMeals[idx] ?? [...allowedShifts];
                          const gSerial = checkOutDate
                            ? buildGuestBarcodeSerial({
                                roomNumber: activeRoom.roomNumber,
                                checkOutDate,
                                guestNumber: gNum,
                              })
                            : '';
                          return (
                            <div
                              key={gNum}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E8CFD2] bg-white px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#1C1917]">{t('guestLabelN', { n: gNum })}</p>
                                {gSerial && (
                                  <p className="font-mono text-[10px] text-[#78716C]" dir="ltr">{gSerial}</p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                {ALL_SHIFTS.map((shift) => {
                                  const active = gShifts.includes(shift);
                                  const isRamadan = shift === ShiftId.IFTAR || shift === ShiftId.SUHOOR;
                                  return (
                                    <button
                                      key={shift}
                                      type="button"
                                      data-testid={`guest-${gNum}-shift-${shift}`}
                                      onClick={() => toggleGuestShift(idx, shift)}
                                      className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                        active
                                          ? isRamadan
                                            ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                                            : 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                                          : 'border-[#E8CFD2] bg-white text-[#57534E] hover:border-[#FDA4AF]'
                                      }`}
                                    >
                                      {shiftLabel(shift)}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {previewSerialExample && (
                    <div className="sm:col-span-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-xs">
                      <span className="text-[#64748B]">{t('serialPreviewLabel')} </span>
                      <span className="font-mono font-semibold text-[#0F172A] inline-block" dir="ltr">
                        {previewSerialExample}
                        {paxCount > 1
                          ? ` … ${buildGuestBarcodeSerial({
                              roomNumber: activeRoom.roomNumber,
                              checkOutDate,
                              guestNumber: paxCount,
                            })}`
                          : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
                  {activeRoom.status === RoomStatus.CHECKED_IN ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleCheckOut}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      {t('checkOutResetEmpty')}
                    </button>
                  ) : (
                    <span className="text-xs text-[#64748B]">
                      {t('queuedPrintCenterHint')}
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {saving
                      ? t('saving')
                      : activeRoom.status === RoomStatus.CHECKED_IN
                      ? t('saveUpdateBarcodes')
                      : t('checkInCreateNBarcodes', { n: paxCount })}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Copy Room Data Modal */}
      {copySource && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('copyRoomHeader', { n: copySource.roomNumber })}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F172A]/50 p-4"
          onClick={() => setCopySource(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  {t('copyRoomHeader', { n: copySource.roomNumber })}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {buffetLabel(copySource.buffetType)} · {nationalityLabel(copySource.nationality)} ·{' '}
                  {t('paxCount', { n: copySource.paxCount })} · {t('checkIn')}{' '}
                  <span dir="ltr" className="font-mono inline-block">{formatDdMmYy(copySource.checkInDate)}</span> ·{' '}
                  {mealSummaryLabel(copySource.guestBarcodes, copySource.allowedShifts)}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setCopySource(null)}
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCopy} className="flex-1 overflow-y-auto p-6 space-y-4">
              {copyError && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {copyError}
                </div>
              )}

              <div>
                <label htmlFor="copy-rooms-input" className="block text-xs font-medium text-[#334155]">
                  {t('copyRoomInputLabel')}
                </label>
                <input
                  id="copy-rooms-input"
                  type="text"
                  dir="ltr"
                  value={copyManualInput}
                  onChange={(e) => setCopyManualInput(e.target.value)}
                  placeholder={t('copyRoomInputPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-medium text-[#334155]">
                    {t('copyRoomAvailable', { n: totalVacantForCopy })}
                  </p>
                  {copySelectedTargets.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setCopySelectedTargets(new Set())}
                      className="text-[11px] font-semibold text-[#9F1239] hover:underline"
                    >
                      {t('clearCount', { n: copySelectedTargets.size })}
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto p-3 rounded-lg border border-[#E8CFD2] bg-[#FDF8F8] space-y-3">
                  {vacantRoomsByFloor.length === 0 ? (
                    <p className="text-xs text-[#78716C] text-center py-4">
                      {t('allRoomsOccupied')}
                    </p>
                  ) : (
                    vacantRoomsByFloor.map((group) => (
                      <div key={group.floor} className="space-y-1.5" data-testid={`copy-floor-${group.floor}`}>
                        <p className="text-[11px] font-semibold text-[#881337]">
                          {t('floorEmptyCount', { floor: group.floor, n: group.rooms.length })}
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
                          {group.rooms.map((r) => {
                            const selected = copySelectedTargets.has(r.roomNumber);
                            return (
                              <button
                                key={r.id}
                                type="button"
                                dir="ltr"
                                data-testid={`copy-room-btn-${r.roomNumber}`}
                                onClick={() => toggleCopyRoom(r.roomNumber)}
                                className={`rounded-md border px-2 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                                  selected
                                    ? 'border-[#9F1239] bg-[#9F1239] text-white'
                                    : 'border-[#E8CFD2] bg-white text-[#1C1917] hover:border-[#A31D2B]'
                                }`}
                              >
                                {r.roomNumber}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E8CFD2]">
                <button
                  type="button"
                  onClick={() => setCopySource(null)}
                  className="rounded-lg border border-[#E8CFD2] px-4 py-2 text-xs font-medium text-[#57534E] hover:bg-[#FFF1F2]"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={copySaving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copySaving ? t('copying') : t('copyConfirmBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {printItems && (
        <PrintBarcodeModal
          items={printItems}
          onClose={() => setPrintItems(null)}
          onPrinted={async () => {
            if (printRecordIds.length > 0) {
              await api.markPrintRecordsPrinted(printRecordIds);
            }
          }}
          heading={t('printRoomLabelsHeading', { n: activeRoom?.roomNumber ?? '' })}
        />
      )}
    </div>
  );
}
