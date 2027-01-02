import { useEffect, useState } from 'react';
import { Download, FileDown, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { addDaysToDateKey, formatDdMmYy, getGmt3DateKey, getHotelConfig } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { downloadDailyGuestSummaryPdf } from '../lib/pdfReports';
import { DailyGuestSummaryPayload, HotelId } from '../lib/types';
import { DatePickerDdMmYy } from './DatePickerDdMmYy';

interface DailyGuestSummaryPanelProps {
  allowedHotels: HotelId[];
  defaultHotel: 'ALL' | HotelId;
  clockMs: number;
  onSelectDay?: (date: string) => void;
}

function escapeCsvCell(val: string | number | null): string {
  const s = val === null ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function DailyGuestSummaryPanel({
  allowedHotels,
  defaultHotel,
  clockMs,
  onSelectDay,
}: DailyGuestSummaryPanelProps) {
  const { t, hotelShortName } = useI18n();
  const today = getGmt3DateKey(clockMs);
  const [startDate, setStartDate] = useState(addDaysToDateKey(today, -3));
  const [endDate, setEndDate] = useState(addDaysToDateKey(today, 6));
  const [hotelFilter, setHotelFilter] = useState<'ALL' | HotelId>(defaultHotel);

  const [data, setData] = useState<DailyGuestSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getDailyGuestSummary({
        startDate,
        endDate,
        hotelId: hotelFilter,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noDailySummary'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, [startDate, endDate, hotelFilter]);

  const applyPreset = (fromOffset: number, toOffset: number) => {
    setStartDate(addDaysToDateKey(today, fromOffset));
    setEndDate(addDaysToDateKey(today, toOffset));
  };

  const pdfHotelLabel =
    hotelFilter === 'ALL' ? 'Both Hotels (Royal Majestic & Al Manara)' : getHotelConfig(hotelFilter).name;

  const handleDownloadPdf = () => {
    if (!data) return;
    downloadDailyGuestSummaryPdf(data, { hotelLabel: pdfHotelLabel, clockMs });
  };

  const handleExportCsv = () => {
    if (!data) return;
    const header = [
      'Date (ddmmyy GMT+3)',
      'Active Rooms',
      'Room Pax',
      'Special Pax',
      'Total Eligible Pax',
      'Indonesian Eligible',
      'Arabic Eligible',
      'Breakfast Served',
      'Breakfast Eligible',
      'Lunch Served',
      'Lunch Eligible',
      'Dinner Served',
      'Dinner Eligible',
      'Iftar Served',
      'Iftar Eligible',
      'Suhoor Served',
      'Suhoor Eligible',
      'Total Served',
      'Total Remaining',
      'Rejected Scans',
      'Duplicate Scans',
    ];
    const rows = data.days.map((d) => [
      formatDdMmYy(d.date),
      d.activeRoomsCount,
      d.roomGuests,
      d.specialGuests,
      d.totalEligibleGuests,
      d.indonesianEligible,
      d.arabicEligible,
      d.breakfastServed,
      d.breakfastEligible,
      d.lunchServed,
      d.lunchEligible,
      d.dinnerServed,
      d.dinnerEligible,
      d.iftarServed,
      d.iftarEligible,
      d.suhoorServed,
      d.suhoorEligible,
      d.totalServed,
      d.totalRemaining,
      d.rejectedScans,
      d.duplicateScans,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ewaa-daily-guest-summary-${formatDdMmYy(startDate)}-to-${formatDdMmYy(endDate)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const totals = data?.totals;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1917]">{t('dailySummaryHeading')}</h3>
            <p className="text-xs text-[#78716C]">{t('dailySummaryDesc')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadSummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('refresh')}
            </button>
            <button
              type="button"
              disabled={!data || data.days.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {t('exportCsv')}
            </button>
            <button
              type="button"
              disabled={!data || data.days.length === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {t('downloadPdf')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F5F9]">
          <span className="text-[11px] font-medium text-[#64748B] me-1">{t('quickRange')}</span>
          <button
            type="button"
            onClick={() => applyPreset(0, 6)}
            className="px-2.5 py-1 rounded-md border border-[#CBD5E1] text-xs text-[#334155] hover:bg-[#F8FAFC]"
          >
            {t('next7Days')}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(-6, 0)}
            className="px-2.5 py-1 rounded-md border border-[#CBD5E1] text-xs text-[#334155] hover:bg-[#F8FAFC]"
          >
            {t('last7Days')}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(-19, 0)}
            className="px-2.5 py-1 rounded-md border border-[#CBD5E1] text-xs text-[#334155] hover:bg-[#F8FAFC]"
          >
            {t('last20Days')}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(-3, 10)}
            className="px-2.5 py-1 rounded-md border border-[#CBD5E1] text-xs text-[#334155] hover:bg-[#F8FAFC]"
          >
            {t('window14Days')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="daily-start" className="block text-[11px] font-medium text-[#64748B] mb-1">
              {t('startDateGmt3')}
            </label>
            <DatePickerDdMmYy
              id="daily-start"
              value={startDate}
              onChange={(val) => {
                if (val) setStartDate(val);
              }}
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="daily-end" className="block text-[11px] font-medium text-[#64748B] mb-1">
              {t('endDateGmt3')}
            </label>
            <DatePickerDdMmYy
              id="daily-end"
              value={endDate}
              min={startDate}
              onChange={(val) => {
                if (val) setEndDate(val);
              }}
              className="w-full"
            />
          </div>
          {allowedHotels.length > 1 && (
            <div>
              <span className="block text-[11px] font-medium text-[#64748B] mb-1">
                {t('hotel')}
              </span>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] p-1" role="group" aria-label={t('hotel')}>
                <button
                  type="button"
                  onClick={() => setHotelFilter('ALL')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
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
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      hotelFilter === hid ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                    }`}
                  >
                    {hotelShortName(hid)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-[#FCE7F3]/70 border border-[#FDA4AF] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#9F1239]">{t('daysInSummary')}</p>
            <p className="mt-1 text-2xl font-bold text-[#4C0519] tabular-nums">{totals.totalDays}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD]/65 border border-[#38BDF8] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#0369A1]">{t('eligibleGuestDays')}</p>
            <p className="mt-1 text-2xl font-bold text-[#0C4A6E] tabular-nums">{totals.sumEligibleGuestDays}</p>
            <p className="text-[11px] font-medium text-[#0284C7] tabular-nums">
              {t('roomSpecialSplit', { room: totals.sumRoomGuestDays, special: totals.sumSpecialGuestDays })}
            </p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#EEF2FF] to-[#DBEAFE]/75 border border-[#60A5FA] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#1E40AF]">{t('totalMealSlotsLabel')}</p>
            <p className="mt-1 text-2xl font-bold text-[#1E3A8A] tabular-nums">{totals.sumMealSlotsEligible}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0]/70 border border-[#34D399] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#065F46]">{t('totalServedLabel')}</p>
            <p className="mt-1 text-2xl font-bold text-[#064E3B] tabular-nums">{totals.sumServed}</p>
            <p className="text-[11px] font-medium text-[#047857] tabular-nums">{t('remainingLower', { n: totals.sumRemaining })}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#FEF2F2] to-[#FECACA]/70 border border-[#F87171] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#991B1B]">{t('rejectedDuplicate')}</p>
            <p className="mt-1 text-2xl font-bold text-[#B91C1C] tabular-nums" dir="ltr">
              {totals.sumRejected} / {totals.sumDuplicates}
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingDaily')}</div>
        ) : !data || data.days.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">{t('noDatesInRange')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-2.5 px-4 font-semibold whitespace-nowrap text-start">{t('dateDdMmYy')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('roomsCol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('roomPaxCol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('specialPasses')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('eligible')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('indoArabicCol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('breakfastSECol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('lunchSECol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('dinnerSECol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('iftarSECol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('suhoorSECol')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('served')}</th>
                  <th className="py-2.5 px-3 font-semibold text-end whitespace-nowrap">{t('remaining')}</th>
                  <th className="py-2.5 px-4 font-semibold text-end whitespace-nowrap">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {data.days.map((d, idx) => {
                  const isToday = d.date === today;
                  return (
                    <tr
                      key={d.date}
                      className={
                        isToday
                          ? 'bg-[#FFE4E6]/65 hover:bg-[#FECDD3]/65 font-medium'
                          : idx % 2 === 0
                          ? 'bg-white hover:bg-[#FFF1F2]/60'
                          : 'bg-[#FDF8F8] hover:bg-[#FFF1F2]/80'
                      }
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono font-semibold text-[#1C1917]">
                        <span dir="ltr" className="inline-block">{formatDdMmYy(d.date)}</span>
                        {isToday && (
                          <span className="ms-2 font-sans text-[10px] font-bold text-[#9F1239]">{t('todayTag')}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#475569]">{d.activeRoomsCount}</td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#0F172A]">{d.roomGuests}</td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#475569]">{d.specialGuests}</td>
                      <td className="py-2.5 px-3 text-end font-bold tabular-nums text-[#0F172A]">
                        {d.totalEligibleGuests}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums font-semibold whitespace-nowrap" dir="ltr">
                        <span className="text-[#047857]">{d.indonesianEligible}</span> /{' '}
                        <span className="text-[#1D4ED8]">{d.arabicEligible}</span>
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#92400E] whitespace-nowrap" dir="ltr">
                        {d.breakfastServed} / {d.breakfastEligible}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#065F46] whitespace-nowrap" dir="ltr">
                        {d.lunchServed} / {d.lunchEligible}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#1E40AF] whitespace-nowrap" dir="ltr">
                        {d.dinnerServed} / {d.dinnerEligible}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#9A3412] whitespace-nowrap" dir="ltr">
                        {d.iftarServed} / {d.iftarEligible}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#3730A3] whitespace-nowrap" dir="ltr">
                        {d.suhoorServed} / {d.suhoorEligible}
                      </td>
                      <td className="py-2.5 px-3 text-end font-bold tabular-nums text-[#047857]">
                        {d.totalServed}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#0369A1] font-medium">{d.totalRemaining}</td>
                      <td className="py-2.5 px-4 text-end whitespace-nowrap">
                        {onSelectDay && (
                          <button
                            type="button"
                            onClick={() => onSelectDay(d.date)}
                            className="text-xs font-semibold text-[#9F1239] hover:underline"
                          >
                            {t('guestListBtn')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {totals && (
                <tfoot className="bg-gradient-to-r from-[#FFE4E6] to-[#FEF3C7] border-t border-[#FDA4AF] font-bold text-[#4C0519]">
                  <tr>
                    <td className="py-2.5 px-4 whitespace-nowrap">{t('totalDaysRow', { n: totals.totalDays })}</td>
                    <td className="py-2.5 px-3 text-end tabular-nums">—</td>
                    <td className="py-2.5 px-3 text-end tabular-nums">{totals.sumRoomGuestDays}</td>
                    <td className="py-2.5 px-3 text-end tabular-nums">{totals.sumSpecialGuestDays}</td>
                    <td className="py-2.5 px-3 text-end tabular-nums">{totals.sumEligibleGuestDays}</td>
                    <td className="py-2.5 px-3 text-end tabular-nums whitespace-nowrap" dir="ltr">
                      {totals.sumIndonesianEligible} / {totals.sumArabicEligible}
                    </td>
                    <td className="py-2.5 px-3 text-end tabular-nums whitespace-nowrap" dir="ltr">
                      {totals.sumBreakfastServed} / {totals.sumBreakfastEligible}
                    </td>
                    <td className="py-2.5 px-3 text-end tabular-nums whitespace-nowrap" dir="ltr">
                      {totals.sumLunchServed} / {totals.sumLunchEligible}
                    </td>
                    <td className="py-2.5 px-3 text-end tabular-nums whitespace-nowrap" dir="ltr">
                      {totals.sumDinnerServed} / {totals.sumDinnerEligible}
                    </td>
                    <td className="py-2.5 px-3 text-end tabular-nums whitespace-nowrap text-[#9A3412]" dir="ltr">
                      {totals.sumIftarServed} / {totals.sumIftarEligible}
                    </td>
                    <td className="py-2.5 px-3 text-end tabular-nums whitespace-nowrap text-[#3730A3]" dir="ltr">
                      {totals.sumSuhoorServed} / {totals.sumSuhoorEligible}
                    </td>
                    <td className="py-2.5 px-3 text-end tabular-nums text-[#047857]">{totals.sumServed}</td>
                    <td className="py-2.5 px-3 text-end tabular-nums text-[#0369A1]">{totals.sumRemaining}</td>
                    <td className="py-2.5 px-4" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
