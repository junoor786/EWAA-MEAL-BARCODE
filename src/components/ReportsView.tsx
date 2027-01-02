import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Download, FileDown, Printer, RefreshCw, Search } from 'lucide-react';
import { api, ReportSummaryPayload } from '../lib/api';
import { formatDdMmYy, getGmt3DateKey, getHotelConfig, getShiftLabel, HOTEL_LIST, SHIFTS } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import {
  BuffetType,
  HotelId,
  ScanLogRecord,
  ScanResultStatus,
  ShiftReportMetrics,
  UserPublic,
  UserRole,
} from '../lib/types';
import { DailyGuestSummaryPanel } from './DailyGuestSummaryPanel';
import { DatePickerDdMmYy } from './DatePickerDdMmYy';
import { EligibleGuestsReportPanel } from './EligibleGuestsReportPanel';

interface ReportsViewProps {
  user: UserPublic;
  clockMs: number;
}

function escapeCsvCell(val: string | number | null): string {
  const s = val === null ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function ReportsView({ user, clockMs }: ReportsViewProps) {
  const {
    t,
    hotelShortName,
    shiftLabel,
    buffetLabel,
    nationalityLabel,
  } = useI18n();

  const allowedHotels = useMemo(
    () => (user.role === UserRole.SUPERADMIN ? HOTEL_LIST.map((h) => h.id) : user.hotelIds),
    [user]
  );

  const today = getGmt3DateKey(clockMs);
  const [activeTab, setActiveTab] = useState<'todayEligible' | 'shifts' | 'eligible' | 'daily'>('todayEligible');
  const [dateFilter, setDateFilter] = useState(today);
  const [hotelFilter, setHotelFilter] = useState<'ALL' | HotelId>(
    allowedHotels.length === 1 ? allowedHotels[0] : 'ALL'
  );
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [buffetFilter, setBuffetFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [resultFilter, setResultFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [scans, setScans] = useState<ScanLogRecord[]>([]);
  const [shiftBreakdown, setShiftBreakdown] = useState<ShiftReportMetrics[]>([]);
  const [summary, setSummary] = useState<ReportSummaryPayload>({
    reportDate: today,
    uniqueEligibleGuests: 0,
    totalMealSlotsEligible: 0,
    totalMealSlotsServed: 0,
    totalMealSlotsRemaining: 0,
    totalScans: 0,
    approvedScans: 0,
    approvedPax: 0,
    duplicateScans: 0,
    deniedScans: 0,
    indonesianPax: 0,
    indonesianEligibleSlots: 0,
    arabicPax: 0,
    arabicEligibleSlots: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.getScanReport({
        date: dateFilter || today,
        hotelId: hotelFilter,
        shift: shiftFilter,
        buffet: buffetFilter,
        source: sourceFilter,
        result: resultFilter,
        search,
      });
      setScans(res.scans);
      setSummary(res.summary);
      setShiftBreakdown(res.shiftBreakdown);
      setError('');
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : t('noScanEntriesFilter'));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadReport(false);
    const interval = window.setInterval(() => loadReport(true), 8000);
    return () => window.clearInterval(interval);
  }, [dateFilter, hotelFilter, shiftFilter, buffetFilter, sourceFilter, resultFilter, search]);

  const handleExportCsv = () => {
    const header = [
      'Date (GMT+3)',
      'Time (GMT+3)',
      'Hotel',
      'Pass / Guest #',
      'Nationality',
      'Buffet',
      'Shift',
      'Barcode Serial',
      'Result',
      'Reason',
      'Scanned By',
    ];
    const rows = scans.map((s) => [
      formatDdMmYy(s.gmt3Date),
      s.gmt3Time,
      getHotelConfig(s.hotelId).name,
      s.sourceCategory,
      s.nationality,
      s.buffetType ?? '',
      getShiftLabel(s.shift),
      s.barcodeSerial,
      s.result,
      s.reason,
      s.scannedByName,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ewaa-full-day-report-${formatDdMmYy(dateFilter)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const shiftStatusLabel = (s: ShiftReportMetrics['status']) =>
    s === 'LIVE' ? t('statusLive') : s === 'COMPLETED' ? t('statusCompleted') : t('statusUpcoming');

  return (
    <div className="space-y-5">
      {/* Reports Submenu Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white drop-shadow-xs">{t('reportsHeading')}</h2>
          <p className="text-xs text-rose-100/85">{t('reportsSubtitle')}</p>
        </div>

        <div role="tablist" aria-label={t('navReports')} className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white/95 border border-white/70 p-1 shadow-md">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'todayEligible'}
            onClick={() => {
              setDateFilter(today);
              setActiveTab('todayEligible');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'todayEligible'
                ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                : 'text-[#7F1426] hover:bg-white/80'
            }`}
          >
            {t('todaysEligibleTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shifts'}
            onClick={() => setActiveTab('shifts')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'shifts'
                ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                : 'text-[#7F1426] hover:bg-white/80'
            }`}
          >
            {t('shiftwiseLiveTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'eligible'}
            onClick={() => setActiveTab('eligible')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'eligible'
                ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                : 'text-[#7F1426] hover:bg-white/80'
            }`}
          >
            <FileDown className="w-3.5 h-3.5" />
            {t('eligibleGuestsTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'daily'}
            onClick={() => setActiveTab('daily')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'daily'
                ? 'bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                : 'text-[#7F1426] hover:bg-white/80'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            {t('dailySummaryTab')}
          </button>
        </div>
      </div>

      {activeTab === 'todayEligible' ? (
        <div className="space-y-4">
          {/* Today's Exact Meal & Restaurant Matrix */}
          <section className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#1C1917]">
                  {t('todaysEligibleTitle')} · <span className="font-mono text-sm text-[#9F1239]" dir="ltr">{formatDdMmYy(today)}</span>
                </h3>
                <p className="text-xs text-[#57534E] mt-0.5">{t('todaysEligibleDesc')}</p>
              </div>
              <button
                type="button"
                onClick={() => loadReport(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FDA4AF] bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('refresh')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
              {shiftBreakdown.map((row) => {
                const isLive = row.status === 'LIVE';
                const cardTheme =
                  row.shift === 'BREAKFAST'
                    ? 'bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/75 to-[#FDE68A]/45 border-[#F59E0B]'
                    : row.shift === 'LUNCH'
                    ? 'bg-gradient-to-br from-[#ECFDF5] via-[#D1FAE5]/75 to-[#A7F3D0]/45 border-[#10B981]'
                    : row.shift === 'IFTAR'
                    ? 'bg-gradient-to-br from-[#FFF7ED] via-[#FFEDD5]/85 to-[#FED7AA]/55 border-[#F97316]'
                    : row.shift === 'SUHOOR'
                    ? 'bg-gradient-to-br from-[#EEF2FF] via-[#E0E7FF]/85 to-[#C7D2FE]/55 border-[#6366F1]'
                    : 'bg-gradient-to-br from-[#EFF6FF] via-[#DBEAFE]/75 to-[#BFDBFE]/45 border-[#3B82F6]';
                const titleColor =
                  row.shift === 'BREAKFAST'
                    ? 'text-[#78350F]'
                    : row.shift === 'LUNCH'
                    ? 'text-[#064E3B]'
                    : row.shift === 'IFTAR'
                    ? 'text-[#9A3412]'
                    : row.shift === 'SUHOOR'
                    ? 'text-[#312E81]'
                    : 'text-[#1E3A8A]';
                return (
                  <div
                    key={row.shift}
                    className={`rounded-xl border p-4 space-y-3 shadow-xs transition-all ${cardTheme} ${
                      isLive ? 'ring-2 ring-[#9F1239]/35 shadow-md' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className={`text-sm font-bold ${titleColor}`}>{shiftLabel(row.shift)}</p>
                        <p className="font-mono text-[11px] font-medium text-[#475569]" dir="ltr">{row.displayRange}</p>
                      </div>
                      <span
                        className={`text-[11px] font-bold ${
                          isLive ? 'text-[#047857]' : row.status === 'COMPLETED' ? 'text-[#475569]' : 'text-[#92400E]'
                        }`}
                      >
                        {shiftStatusLabel(row.status)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-lg bg-white/85 border border-[#34D399] px-3 py-2.5 shadow-xs">
                        <p className="text-[10px] font-bold text-[#065F46]">{t('indonesianBuffet')}</p>
                        <p className="mt-0.5 text-2xl font-bold text-[#064E3B] tabular-nums">{row.eligibleIndonesian}</p>
                        <p className="text-[10px] font-semibold text-[#047857] tabular-nums">
                          {t('served')}: {row.servedIndonesian}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white/85 border border-[#60A5FA] px-3 py-2.5 shadow-xs">
                        <p className="text-[10px] font-bold text-[#1E40AF]">{t('arabicBuffet')}</p>
                        <p className="mt-0.5 text-2xl font-bold text-[#1E3A8A] tabular-nums">{row.eligibleArabic}</p>
                        <p className="text-[10px] font-semibold text-[#1D4ED8] tabular-nums">
                          {t('served')}: {row.servedArabic}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-black/10 text-xs">
                      <span className={`font-semibold ${titleColor}`}>{t('totalEligible')}</span>
                      <span className={`text-base font-bold tabular-nums ${titleColor}`}>{row.eligibleGuests}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <EligibleGuestsReportPanel
            allowedHotels={allowedHotels}
            defaultHotel={hotelFilter}
            dateFilter={today}
            onDateChange={setDateFilter}
            clockMs={clockMs}
          />
        </div>
      ) : activeTab === 'eligible' ? (
        <EligibleGuestsReportPanel
          allowedHotels={allowedHotels}
          defaultHotel={hotelFilter}
          dateFilter={dateFilter}
          onDateChange={setDateFilter}
          clockMs={clockMs}
        />
      ) : activeTab === 'daily' ? (
        <DailyGuestSummaryPanel
          allowedHotels={allowedHotels}
          defaultHotel={hotelFilter}
          clockMs={clockMs}
          onSelectDay={(selectedDate) => {
            setDateFilter(selectedDate);
            setActiveTab('eligible');
          }}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">{t('liveShiftwiseTitle')}</h3>
              <p className="text-xs text-[#64748B]">{t('liveShiftwiseDesc')}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadReport(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t('refresh')}
              </button>
              <button
                type="button"
                disabled={scans.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {t('exportCsv')}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                {t('printReport')}
              </button>
            </div>
          </div>

          {/* Filter Bar (clickable buttons, no dropdowns) */}
          <div className="no-print rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <DatePickerDdMmYy
                aria-label={t('dateDdMmYy')}
                value={dateFilter}
                onChange={(val) => {
                  if (val) setDateFilter(val);
                }}
              />

              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#9F1239] absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('reportsSearchPlaceholder')}
                  className="w-full rounded-lg border border-[#E8CFD2] bg-[#FFF8F8] ps-9 pe-3 py-2 text-xs text-[#1C1917] focus:border-[#A31D2B] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F5E6E8]">
              {allowedHotels.length > 1 && (
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] p-1" role="group" aria-label={t('hotel')}>
                  <button
                    type="button"
                    onClick={() => setHotelFilter('ALL')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      hotelFilter === 'ALL' ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                    }`}
                  >
                    {t('bothHotels')}
                  </button>
                  {allowedHotels.map((hid) => (
                    <button
                      key={hid}
                      type="button"
                      onClick={() => setHotelFilter(hid)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                        hotelFilter === hid ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                      }`}
                    >
                      {hotelShortName(hid)}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] p-1" role="group" aria-label={t('shift')}>
                <button
                  type="button"
                  onClick={() => setShiftFilter('ALL')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                    shiftFilter === 'ALL' ? 'bg-white text-[#881337] shadow-xs font-semibold' : 'text-[#7F1426] hover:bg-white/80'
                  }`}
                >
                  {t('fullDayAllShifts')}
                </button>
                {SHIFTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setShiftFilter(s.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      shiftFilter === s.id ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                    }`}
                  >
                    {shiftLabel(s.id)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1" role="group" aria-label={t('buffet')}>
                {(
                  [
                    { id: 'ALL', label: t('allBuffets') },
                    { id: BuffetType.INDONESIAN, label: buffetLabel(BuffetType.INDONESIAN) },
                    { id: BuffetType.ARABIC, label: buffetLabel(BuffetType.ARABIC) },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBuffetFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      buffetFilter === opt.id
                        ? opt.id === BuffetType.INDONESIAN
                          ? 'bg-[#16A34A] text-white'
                          : opt.id === BuffetType.ARABIC
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1" role="group" aria-label={t('source')}>
                {(
                  [
                    { id: 'ALL', label: t('roomsAndSpecial') },
                    { id: 'ROOM', label: t('roomGuests') },
                    { id: 'SPECIAL', label: t('specialPasses') },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      sourceFilter === opt.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1" role="group" aria-label={t('result')}>
                {(
                  [
                    { id: 'ALL', label: t('allResults') },
                    { id: ScanResultStatus.APPROVED, label: t('approvedServed') },
                    { id: ScanResultStatus.DUPLICATE, label: t('duplicateRejected') },
                    { id: ScanResultStatus.DENIED, label: t('illegalRejected') },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setResultFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      resultFilter === opt.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}

          {/* Full-Day Eligible vs Served KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="rounded-xl bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-[#FCE7F3]/70 border border-[#FDA4AF] p-4 shadow-xs">
              <p className="text-xs font-semibold text-[#9F1239]">{t('eligibleGuestsDay')}</p>
              <p className="mt-1 text-2xl font-bold text-[#4C0519] tabular-nums">
                {summary.uniqueEligibleGuests}
              </p>
              <p className="text-[11px] font-medium text-[#881337] tabular-nums">
                {t('totalMealSlots', { n: summary.totalMealSlotsEligible })}
              </p>
            </div>

            <div className="rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0]/70 border border-[#34D399] p-4 shadow-xs">
              <p className="text-xs font-semibold text-[#065F46]">{t('servedGuests')}</p>
              <p className="mt-1 text-2xl font-bold text-[#064E3B] tabular-nums">
                {summary.totalMealSlotsServed}
              </p>
              <p className="text-[11px] font-medium text-[#047857]">{t('validatedApprovals')}</p>
            </div>

            <div className="rounded-xl bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD]/70 border border-[#38BDF8] p-4 shadow-xs">
              <p className="text-xs font-semibold text-[#0369A1]">{t('remainingSlots')}</p>
              <p className="mt-1 text-2xl font-bold text-[#0C4A6E] tabular-nums">
                {summary.totalMealSlotsRemaining}
              </p>
              <p className="text-[11px] font-medium text-[#0284C7]">{t('notYetServed')}</p>
            </div>

            <div className="rounded-xl bg-gradient-to-br from-[#DCFCE7] to-[#86EFAC]/55 border border-[#4ADE80] p-4 shadow-xs">
              <p className="text-xs font-semibold text-[#166534]">{t('indoSE')}</p>
              <p className="mt-1 text-xl font-bold text-[#14532D] tabular-nums" dir="ltr">
                {summary.indonesianPax} / {summary.indonesianEligibleSlots}
              </p>
              <p className="text-[11px] font-medium text-[#15803D]">{t('servedEligible')}</p>
            </div>

            <div className="rounded-xl bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE]/75 border border-[#60A5FA] p-4 shadow-xs">
              <p className="text-xs font-semibold text-[#1E40AF]">{t('arabicSE')}</p>
              <p className="mt-1 text-xl font-bold text-[#1E3A8A] tabular-nums" dir="ltr">
                {summary.arabicPax} / {summary.arabicEligibleSlots}
              </p>
              <p className="text-[11px] font-medium text-[#1D4ED8]">{t('servedEligible')}</p>
            </div>

            <div className="rounded-xl bg-gradient-to-br from-[#FEF2F2] to-[#FECACA]/70 border border-[#F87171] p-4 shadow-xs">
              <p className="text-xs font-semibold text-[#991B1B]">{t('rejectedScans')}</p>
              <p className="mt-1 text-2xl font-bold text-[#B91C1C] tabular-nums">
                {summary.duplicateScans + summary.deniedScans}
              </p>
              <p className="text-[11px] font-medium text-[#991B1B] tabular-nums">
                {t('dupIllegal', { dup: summary.duplicateScans, denied: summary.deniedScans })}
              </p>
            </div>
          </div>

          {/* Shiftwise Breakdown Report */}
          <section className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8CFD2] bg-gradient-to-r from-[#FFF1F2] via-[#FFFFFF] to-[#FDF6EC]">
              <h3 className="text-sm font-bold text-[#1C1917]">
                {t('shiftwiseBreakdownTitle', { d: formatDdMmYy(dateFilter) })}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                  <tr>
                    <th className="py-2.5 px-5 font-semibold text-start">{t('shiftGmt3Col')}</th>
                    <th className="py-2.5 px-4 font-semibold text-start">{t('status')}</th>
                    <th className="py-2.5 px-4 font-semibold text-end">{t('eligible')}</th>
                    <th className="py-2.5 px-4 font-semibold text-end">{t('served')}</th>
                    <th className="py-2.5 px-4 font-semibold text-end">{t('remaining')}</th>
                    <th className="py-2.5 px-4 font-semibold text-end">{t('indoSE')}</th>
                    <th className="py-2.5 px-4 font-semibold text-end">{t('arabicSE')}</th>
                    <th className="py-2.5 px-5 font-semibold text-end">{t('rejectedDupCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5E6E8]">
                  {shiftBreakdown.map((row) => (
                    <tr
                      key={row.shift}
                      className={`transition-colors ${
                        row.shift === 'BREAKFAST'
                          ? 'bg-[#FFFBEB]/55 hover:bg-[#FEF3C7]/65'
                          : row.shift === 'LUNCH'
                          ? 'bg-[#ECFDF5]/55 hover:bg-[#D1FAE5]/65'
                          : row.shift === 'IFTAR'
                          ? 'bg-[#FFF7ED]/65 hover:bg-[#FFEDD5]/75'
                          : row.shift === 'SUHOOR'
                          ? 'bg-[#EEF2FF]/65 hover:bg-[#E0E7FF]/75'
                          : 'bg-[#EFF6FF]/55 hover:bg-[#DBEAFE]/65'
                      }`}
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span className="font-bold text-[#0F172A]">{shiftLabel(row.shift)}</span>
                          <span className="font-mono text-[11px] text-[#475569] tabular-nums" dir="ltr">
                            {row.displayRange}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            row.status === 'LIVE'
                              ? 'text-[#047857]'
                              : row.status === 'COMPLETED'
                              ? 'text-[#475569]'
                              : 'text-[#B45309]'
                          }`}
                        >
                          {shiftStatusLabel(row.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-end font-bold tabular-nums text-[#0F172A]">{row.eligibleGuests}</td>
                      <td className="py-3 px-4 text-end font-bold tabular-nums text-[#047857]">{row.servedGuests}</td>
                      <td className="py-3 px-4 text-end tabular-nums text-[#0369A1] font-semibold">{row.remainingGuests}</td>
                      <td className="py-3 px-4 text-end tabular-nums font-semibold text-[#065F46]" dir="ltr">
                        {row.servedIndonesian} / {row.eligibleIndonesian}
                      </td>
                      <td className="py-3 px-4 text-end tabular-nums font-semibold text-[#1D4ED8]" dir="ltr">
                        {row.servedArabic} / {row.eligibleArabic}
                      </td>
                      <td className="py-3 px-5 text-end tabular-nums font-semibold text-[#DC2626]" dir="ltr">
                        {row.rejectedScans} / {row.duplicateScans}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Full-Day Live Entry Log */}
          <section className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8CFD2] bg-gradient-to-r from-[#FFF1F2] via-[#FFFFFF] to-[#FDF6EC] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1C1917]">
                {t('liveEntryLogTitle', { n: scans.length })}
              </h3>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingReport')}</div>
            ) : scans.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#78716C]">
                {t('noScanEntriesFilter')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('timeGmt3')}</th>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('hotel')}</th>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('passGuestCol')}</th>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('serialCol')}</th>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('natBuffetCol')}</th>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('shift')}</th>
                      <th className="py-2.5 px-4 font-semibold text-start">{t('scannedBy')}</th>
                      <th className="py-2.5 px-4 font-semibold text-end">{t('result')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5E6E8]">
                    {scans.map((s, idx) => (
                      <tr
                        key={s.id}
                        className={`transition-colors ${
                          s.result !== ScanResultStatus.APPROVED
                            ? 'bg-[#FEF2F2]/75 hover:bg-[#FEE2E2]/80'
                            : idx % 2 === 0
                            ? 'bg-white hover:bg-[#FFF1F2]/60'
                            : 'bg-[#FDF8F8] hover:bg-[#FFF1F2]/80'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono tabular-nums text-[#334155] whitespace-nowrap" dir="ltr">
                          {s.gmt3Time}
                        </td>
                        <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                          {hotelShortName(s.hotelId)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                          {s.sourceCategory}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-[#0F172A] whitespace-nowrap" dir="ltr">
                          {s.barcodeSerial || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                          {s.nationality ? nationalityLabel(s.nationality) : '—'} ·{' '}
                          {s.buffetType ? buffetLabel(s.buffetType) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                          {s.shift === 'OFF_SHIFT' ? t('offShift') : shiftLabel(s.shift)}
                        </td>
                        <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">{s.scannedByName}</td>
                        <td className="py-2.5 px-4 text-end whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              s.result === ScanResultStatus.APPROVED ? 'text-[#065F46]' : 'text-[#DC2626]'
                            }`}
                          >
                            {s.result === ScanResultStatus.APPROVED
                              ? t('served')
                              : s.result === ScanResultStatus.DUPLICATE
                              ? t('duplicate')
                              : t('rejected')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
