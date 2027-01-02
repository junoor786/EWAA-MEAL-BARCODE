import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ScanLine, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import {
  formatDdMmYy,
  getActiveShift,
  getGmt3DateKey,
  HOTEL_LIST,
  SHIFTS,
} from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import {
  HotelId,
  ScanLogRecord,
  ScanResultStatus,
  ShiftId,
  UserPublic,
  UserRole,
} from '../lib/types';

interface ScannerViewProps {
  user: UserPublic;
  initialHotelId?: HotelId;
  clockMs: number;
}

export function ScannerView({ user, initialHotelId, clockMs }: ScannerViewProps) {
  const {
    t,
    hotelName,
    hotelShortName,
    shiftLabel,
    buffetLabel,
    nationalityLabel,
    scanResultLabel,
  } = useI18n();

  const allowedHotels = useMemo(
    () => (user.role === UserRole.SUPERADMIN ? HOTEL_LIST.map((h) => h.id) : user.hotelIds),
    [user]
  );

  const [selectedHotel, setSelectedHotel] = useState<'ALL' | HotelId>(
    allowedHotels.length === 1
      ? allowedHotels[0]
      : initialHotelId && allowedHotels.includes(initialHotelId)
      ? initialHotelId
      : 'ALL'
  );
  const [selectedShift, setSelectedShift] = useState<'AUTO' | ShiftId>('AUTO');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [lastScan, setLastScan] = useState<ScanLogRecord | null>(null);
  const [todayEntries, setTodayEntries] = useState<ScanLogRecord[]>([]);
  const [summary, setSummary] = useState({ served: 0, eligible: 0, duplicate: 0, rejected: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  const liveShift = getActiveShift(clockMs);
  const today = getGmt3DateKey(clockMs);

  const loadTodayEntries = async () => {
    try {
      const res = await api.getScanReport({
        date: today,
        hotelId: selectedHotel,
      });
      setTodayEntries(res.scans);
      const activeShiftKey = selectedShift === 'AUTO' ? liveShift : selectedShift;
      const shiftRow = activeShiftKey
        ? res.shiftBreakdown.find((s) => s.shift === activeShiftKey)
        : null;
      setSummary({
        served: shiftRow ? shiftRow.servedGuests : res.summary.totalMealSlotsServed,
        eligible: shiftRow ? shiftRow.eligibleGuests : res.summary.totalMealSlotsEligible,
        duplicate: res.summary.duplicateScans,
        rejected: res.summary.deniedScans,
      });
    } catch {
      // Quietly handle transient refresh error
    }
  };

  useEffect(() => {
    loadTodayEntries();
    inputRef.current?.focus();
    const timer = window.setInterval(loadTodayEntries, 10000);
    return () => window.clearInterval(timer);
  }, [selectedHotel, selectedShift, today]);

  const submitBarcode = async (serial: string) => {
    const trimmed = serial.trim();
    if (!trimmed) return;
    setVerifying(true);
    setError('');
    try {
      const res = await api.verifyScan({
        barcodeSerial: trimmed,
        selectedShift,
        selectedHotelId: selectedHotel,
      });
      setLastScan(res.scan);
      setBarcodeInput('');
      setTodayEntries((prev) => [res.scan, ...prev]);
      setSummary((prev) => ({
        served: prev.served + (res.scan.result === ScanResultStatus.APPROVED ? res.scan.paxCount : 0),
        eligible: prev.eligible,
        duplicate: prev.duplicate + (res.scan.result === ScanResultStatus.DUPLICATE ? 1 : 0),
        rejected: prev.rejected + (res.scan.result === ScanResultStatus.DENIED ? 1 : 0),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('verdictRejected'));
    } finally {
      setVerifying(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitBarcode(barcodeInput);
  };

  const isApproved = lastScan?.result === ScanResultStatus.APPROVED;

  return (
    <div className="space-y-6">
      {/* Scanner Input Card */}
      <section className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5E6E8] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#1C1917]">{t('scannerConsoleTitle')}</h2>
            <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
              {t('scannerLiveStatus', {
                shift: liveShift ? shiftLabel(liveShift) : t('betweenShifts'),
                date: formatDdMmYy(today),
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allowedHotels.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('restaurantHotel')}>
                <button
                  type="button"
                  onClick={() => setSelectedHotel('ALL')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedHotel === 'ALL' ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                  }`}
                >
                  {t('allHotels')}
                </button>
                {allowedHotels.map((hid) => (
                  <button
                    key={hid}
                    type="button"
                    onClick={() => setSelectedHotel(hid)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      selectedHotel === hid ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                    }`}
                  >
                    {hotelShortName(hid)}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('shift')}>
              <button
                type="button"
                onClick={() => setSelectedShift('AUTO')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedShift === 'AUTO' ? 'bg-white text-[#881337] shadow-xs font-semibold' : 'text-[#7F1426] hover:bg-white/80'
                }`}
              >
                {t('autoShift', { shift: liveShift ? shiftLabel(liveShift) : t('offShift') })}
              </button>
              {SHIFTS.map((s) => {
                const isRamadan = s.id === ShiftId.IFTAR || s.id === ShiftId.SUHOOR;
                const active = selectedShift === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedShift(s.id)}
                    title={s.displayRange}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? isRamadan
                          ? 'bg-[#D97706] text-white shadow-xs font-semibold'
                          : 'bg-[#9F1239] text-white shadow-xs font-semibold'
                        : 'text-[#7F1426] hover:bg-white/80'
                    }`}
                  >
                    {shiftLabel(s.id)} <span className="font-mono text-[10px] opacity-80" dir="ltr">{s.displayRange.replace(' – ', '–')}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {selectedShift !== 'AUTO' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#92400E]">
            <span className="font-semibold">
              {t('manualShiftActive', {
                shift: shiftLabel(selectedShift),
                range: SHIFTS.find((s) => s.id === selectedShift)?.displayRange ?? '',
              })}
            </span>
            <button
              type="button"
              onClick={() => setSelectedShift('AUTO')}
              className="font-bold text-[#9F1239] hover:underline whitespace-nowrap"
            >
              {t('backToAuto')}
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-[#78716C]">{t('manualShiftHint')}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="scanner-input" className="block text-xs font-medium text-[#334155]">
            {t('scanInputLabel')}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <ScanLine className="w-4 h-4 text-[#9F1239] absolute start-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                id="scanner-input"
                type="text"
                dir="ltr"
                autoFocus
                autoComplete="off"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="101-1-301226"
                className="w-full rounded-lg border border-[#E8CFD2] bg-white ps-10 pe-4 py-3 font-mono text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/20"
              />
            </div>
            <button
              type="submit"
              disabled={verifying || !barcodeInput.trim()}
              className="rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-6 py-3 text-sm font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-50 whitespace-nowrap"
            >
              {verifying ? t('checking') : t('validatePass')}
            </button>
          </div>
        </form>

        {error && (
          <div role="alert" className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}
      </section>

      {/* Bold Verdict Alert */}
      {lastScan && (
        <section
          aria-live="assertive"
          role="alert"
          className={`rounded-xl border-2 p-6 ${
            isApproved
              ? 'border-[#16A34A] bg-[#F0FDF4]'
              : 'border-[#DC2626] bg-[#FEF2F2]'
          }`}
        >
          <div className="flex items-start gap-4">
            <div className="shrink-0 mt-0.5">
              {isApproved ? (
                <CheckCircle2 className="w-9 h-9 text-[#15803D]" />
              ) : (
                <XCircle className="w-9 h-9 text-[#DC2626]" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className={`text-2xl font-bold tracking-tight ${isApproved ? 'text-[#14532D]' : 'text-[#991B1B]'}`}>
                {isApproved
                  ? t('verdictApproved')
                  : lastScan.result === ScanResultStatus.DUPLICATE
                  ? t('verdictDuplicate')
                  : t('verdictRejected')}
              </p>
              <p className={`mt-1 text-sm font-medium ${isApproved ? 'text-[#166534]' : 'text-[#7F1D1D]'}`}>
                {lastScan.reason}
              </p>

              <div className="mt-4 pt-4 border-t border-black/10 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <p className="text-[#475569]">{t('serialCol')}</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F172A] truncate" dir="ltr">
                    {lastScan.barcodeSerial}
                  </p>
                </div>
                <div>
                  <p className="text-[#475569]">{t('passGuestCol')}</p>
                  <p className="mt-0.5 font-semibold text-[#0F172A]">{lastScan.sourceCategory}</p>
                </div>
                <div>
                  <p className="text-[#475569]">{t('nationality')}</p>
                  <p className="mt-0.5 font-semibold text-[#0F172A]">
                    {lastScan.nationality ? nationalityLabel(lastScan.nationality) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[#475569]">{t('buffet')}</p>
                  <p className="mt-0.5 font-semibold text-[#0F172A]">
                    {lastScan.buffetType ? buffetLabel(lastScan.buffetType) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[#475569]">{t('timeGmt3')}</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F172A] tabular-nums" dir="ltr">
                    {lastScan.gmt3Time}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Live Shift Counters */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0]/60 border border-[#34D399] p-4 shadow-xs">
          <p className="text-xs font-semibold text-[#065F46]">{t('servedGuests')}</p>
          <p className="mt-1 text-2xl font-bold text-[#064E3B] tabular-nums">{summary.served}</p>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-[#FCE7F3]/70 border border-[#FDA4AF] p-4 shadow-xs">
          <p className="text-xs font-semibold text-[#9F1239]">{t('eligibleGuests')}</p>
          <p className="mt-1 text-2xl font-bold text-[#4C0519] tabular-nums">{summary.eligible}</p>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A]/70 border border-[#F59E0B] p-4 shadow-xs">
          <p className="text-xs font-semibold text-[#92400E]">{t('duplicateRejected')}</p>
          <p className="mt-1 text-2xl font-bold text-[#78350F] tabular-nums">{summary.duplicate}</p>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-[#FEF2F2] to-[#FECACA]/70 border border-[#F87171] p-4 shadow-xs">
          <p className="text-xs font-semibold text-[#991B1B]">{t('illegalDenied')}</p>
          <p className="mt-1 text-2xl font-bold text-[#B91C1C] tabular-nums">{summary.rejected}</p>
        </div>
      </section>

      {/* Today's All Entries Table */}
      <section className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8CFD2] bg-gradient-to-r from-[#FFF1F2] via-[#FFFFFF] to-[#FDF6EC] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1C1917]">
            {t('todaysAllEntries', { d: formatDdMmYy(today) })}
          </h3>
          <span className="text-xs font-semibold text-[#9F1239] tabular-nums">
            {t('totalEntriesCount', { n: todayEntries.length })}
          </span>
        </div>

        {todayEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">
            {t('noScansYet')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">{t('timeGmt3')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('passGuestCol')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('barcodeSerial')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('natBuffetCol')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('shift')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('statusReasonCol')}</th>
                  <th className="py-3 px-4 font-semibold text-end">{t('scannedBy')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {todayEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={
                      entry.result === ScanResultStatus.APPROVED
                        ? 'bg-[#ECFDF5]/45 hover:bg-[#D1FAE5]/65 transition-colors'
                        : 'bg-[#FEF2F2]/65 hover:bg-[#FEE2E2]/80 transition-colors'
                    }
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#334155] whitespace-nowrap" dir="ltr">
                      {entry.gmt3Time}
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                      {hotelShortName(entry.hotelId)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#0F172A] whitespace-nowrap">
                      {entry.sourceCategory}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#0F172A] whitespace-nowrap" dir="ltr">
                      {entry.barcodeSerial}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#334155]">
                      {entry.nationality ? nationalityLabel(entry.nationality) : '—'} ·{' '}
                      {entry.buffetType ? buffetLabel(entry.buffetType) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                      {entry.shift === 'OFF_SHIFT' ? t('offShift') : shiftLabel(entry.shift)}
                    </td>
                    <td className="py-2.5 px-4 max-w-[260px]">
                      <span
                        className={`font-semibold ${
                          entry.result === ScanResultStatus.APPROVED ? 'text-[#065F46]' : 'text-[#DC2626]'
                        }`}
                      >
                        {scanResultLabel(entry.result)}
                      </span>
                      {entry.result !== ScanResultStatus.APPROVED && (
                        <p className="text-[11px] text-[#991B1B] truncate">{entry.reason}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-end text-[#475569] whitespace-nowrap">
                      {entry.scannedByName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
