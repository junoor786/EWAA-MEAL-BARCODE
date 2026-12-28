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
  const [activeTab, setActiveTab] = useState<'shifts' | 'eligible' | 'daily'>('shifts');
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
          <h2 className="text-lg font-semibold text-[#0F172A]">{t('reportsHeading')}</h2>
          <p className="text-xs text-[#64748B]">{t('reportsSubtitle')}</p>
        </div>

        <div role="tablist" aria-label={t('navReports')} className="inline-flex items-center gap-1 rounded-lg bg-[#E2E8F0]/70 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shifts'}
            onClick={() => setActiveTab('shifts')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'shifts' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {t('shiftwiseLiveTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'eligible'}
            onClick={() => setActiveTab('eligible')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'eligible' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === 'daily' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            {t('dailySummaryTab')}
          </button>
        </div>
      </div>

      {activeTab === 'eligible' ? (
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#047857]"
              >
                <Printer className="w-3.5 h-3.5" />
                {t('printReport')}
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="no-print rounded-xl bg-white border border-[#E2E8F0] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <DatePickerDdMmYy
              aria-label={t('dateDdMmYy')}
              value={dateFilter}
              onChange={(val) => {
                if (val) setDateFilter(val);
              }}
            />

            {allowedHotels.length > 1 && (
              <select
                aria-label={t('hotel')}
                value={hotelFilter}
                onChange={(e) => setHotelFilter(e.target.value as 'ALL' | HotelId)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
              >
                <option value="ALL">{t('bothHotels')}</option>
                {allowedHotels.map((hid) => (
                  <option key={hid} value={hid}>{hotelShortName(hid)}</option>
                ))}
              </select>
            )}

            <select
              aria-label={t('shift')}
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
            >
              <option value="ALL">{t('fullDayAllShifts')}</option>
              {SHIFTS.map((s) => (
                <option key={s.id} value={s.id}>{shiftLabel(s.id)}</option>
              ))}
            </select>

            <select
              aria-label={t('buffet')}
              value={buffetFilter}
              onChange={(e) => setBuffetFilter(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
            >
              <option value="ALL">{t('allBuffets')}</option>
              <option value={BuffetType.INDONESIAN}>{buffetLabel(BuffetType.INDONESIAN)}</option>
              <option value={BuffetType.ARABIC}>{buffetLabel(BuffetType.ARABIC)}</option>
            </select>

            <select
              aria-label={t('source')}
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
            >
              <option value="ALL">{t('roomsAndSpecial')}</option>
              <option value="ROOM">{t('roomGuests')}</option>
              <option value="SPECIAL">{t('specialPasses')}</option>
            </select>

            <select
              aria-label={t('result')}
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
            >
              <option value="ALL">{t('allResults')}</option>
              <option value={ScanResultStatus.APPROVED}>{t('approvedServed')}</option>
              <option value={ScanResultStatus.DUPLICATE}>{t('duplicateRejected')}</option>
              <option value={ScanResultStatus.DENIED}>{t('illegalRejected')}</option>
            </select>

            <div className="relative col-span-2 sm:col-span-3 lg:col-span-6">
              <Search className="w-4 h-4 text-[#94A3B8] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('reportsSearchPlaceholder')}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white ps-9 pe-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}

          {/* Full-Day Eligible vs Served KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">{t('eligibleGuestsDay')}</p>
              <p className="mt-1 text-2xl font-semibold text-[#0F172A] tabular-nums">
                {summary.uniqueEligibleGuests}
              </p>
              <p className="text-[11px] text-[#64748B] tabular-nums">
                {t('totalMealSlots', { n: summary.totalMealSlotsEligible })}
              </p>
            </div>

            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">{t('servedGuests')}</p>
              <p className="mt-1 text-2xl font-semibold text-[#065F46] tabular-nums">
                {summary.totalMealSlotsServed}
              </p>
              <p className="text-[11px] text-[#64748B]">{t('validatedApprovals')}</p>
            </div>

            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">{t('remainingSlots')}</p>
              <p className="mt-1 text-2xl font-semibold text-[#334155] tabular-nums">
                {summary.totalMealSlotsRemaining}
              </p>
              <p className="text-[11px] text-[#64748B]">{t('notYetServed')}</p>
            </div>

            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">{t('indoSE')}</p>
              <p className="mt-1 text-xl font-semibold text-[#0F766E] tabular-nums" dir="ltr">
                {summary.indonesianPax} / {summary.indonesianEligibleSlots}
              </p>
              <p className="text-[11px] text-[#64748B]">{t('servedEligible')}</p>
            </div>

            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">{t('arabicSE')}</p>
              <p className="mt-1 text-xl font-semibold text-[#92400E] tabular-nums" dir="ltr">
                {summary.arabicPax} / {summary.arabicEligibleSlots}
              </p>
              <p className="text-[11px] text-[#64748B]">{t('servedEligible')}</p>
            </div>

            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4">
              <p className="text-xs text-[#64748B]">{t('rejectedScans')}</p>
              <p className="mt-1 text-2xl font-semibold text-[#DC2626] tabular-nums">
                {summary.duplicateScans + summary.deniedScans}
              </p>
              <p className="text-[11px] text-[#64748B] tabular-nums">
                {t('dupIllegal', { dup: summary.duplicateScans, denied: summary.deniedScans })}
              </p>
            </div>
          </div>

          {/* Shiftwise Breakdown Report */}
          <section className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {t('shiftwiseBreakdownTitle', { d: formatDdMmYy(dateFilter) })}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 px-5 font-medium text-start">{t('shiftGmt3Col')}</th>
                    <th className="py-2.5 px-4 font-medium text-start">{t('status')}</th>
                    <th className="py-2.5 px-4 font-medium text-end">{t('eligible')}</th>
                    <th className="py-2.5 px-4 font-medium text-end">{t('served')}</th>
                    <th className="py-2.5 px-4 font-medium text-end">{t('remaining')}</th>
                    <th className="py-2.5 px-4 font-medium text-end">{t('indoSE')}</th>
                    <th className="py-2.5 px-4 font-medium text-end">{t('arabicSE')}</th>
                    <th className="py-2.5 px-5 font-medium text-end">{t('rejectedDupCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {shiftBreakdown.map((row) => (
                    <tr key={row.shift} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span className="font-semibold text-[#0F172A]">{shiftLabel(row.shift)}</span>
                          <span className="font-mono text-[11px] text-[#64748B] tabular-nums" dir="ltr">
                            {row.displayRange}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            row.status === 'LIVE'
                              ? 'text-[#065F46]'
                              : row.status === 'COMPLETED'
                              ? 'text-[#475569]'
                              : 'text-[#92400E]'
                          }`}
                        >
                          {shiftStatusLabel(row.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-end font-semibold tabular-nums text-[#0F172A]">{row.eligibleGuests}</td>
                      <td className="py-3 px-4 text-end font-semibold tabular-nums text-[#065F46]">{row.servedGuests}</td>
                      <td className="py-3 px-4 text-end tabular-nums text-[#334155]">{row.remainingGuests}</td>
                      <td className="py-3 px-4 text-end tabular-nums text-[#0F766E]" dir="ltr">
                        {row.servedIndonesian} / {row.eligibleIndonesian}
                      </td>
                      <td className="py-3 px-4 text-end tabular-nums text-[#92400E]" dir="ltr">
                        {row.servedArabic} / {row.eligibleArabic}
                      </td>
                      <td className="py-3 px-5 text-end tabular-nums text-[#DC2626]" dir="ltr">
                        {row.rejectedScans} / {row.duplicateScans}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Full-Day Live Entry Log */}
          <section className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {t('liveEntryLogTitle', { n: scans.length })}
              </h3>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-[#64748B]">{t('loadingReport')}</div>
            ) : scans.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#64748B]">
                {t('noScanEntriesFilter')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium text-start">{t('timeGmt3')}</th>
                      <th className="py-2.5 px-4 font-medium text-start">{t('hotel')}</th>
                      <th className="py-2.5 px-4 font-medium text-start">{t('passGuestCol')}</th>
                      <th className="py-2.5 px-4 font-medium text-start">{t('serialCol')}</th>
                      <th className="py-2.5 px-4 font-medium text-start">{t('natBuffetCol')}</th>
                      <th className="py-2.5 px-4 font-medium text-start">{t('shift')}</th>
                      <th className="py-2.5 px-4 font-medium text-start">{t('scannedBy')}</th>
                      <th className="py-2.5 px-4 font-medium text-end">{t('result')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {scans.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F8FAFC]">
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
