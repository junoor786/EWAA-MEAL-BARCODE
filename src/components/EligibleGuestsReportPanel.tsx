import { useEffect, useState } from 'react';
import { Download, FileDown, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { formatDdMmYy, getHotelConfig, getShiftLabel } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { downloadEligibleGuestsPdf } from '../lib/pdfReports';
import {
  BuffetType,
  EligibleGuestsReportPayload,
  HotelId,
  MealSelectionFilter,
  ShiftId,
} from '../lib/types';
import { DatePickerDdMmYy } from './DatePickerDdMmYy';

interface EligibleGuestsReportPanelProps {
  allowedHotels: HotelId[];
  defaultHotel: 'ALL' | HotelId;
  dateFilter: string;
  onDateChange: (date: string) => void;
  clockMs: number;
}

function escapeCsvCell(val: string | number | null): string {
  const s = val === null ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function EligibleGuestsReportPanel({
  allowedHotels,
  defaultHotel,
  dateFilter,
  onDateChange,
  clockMs,
}: EligibleGuestsReportPanelProps) {
  const { t, hotelShortName, buffetLabel, shiftLabel, nationalityLabel } = useI18n();
  const [hotelFilter, setHotelFilter] = useState<'ALL' | HotelId>(defaultHotel);
  const [mealFilter, setMealFilter] = useState<MealSelectionFilter>('ALL');
  const [buffetFilter, setBuffetFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');

  const [data, setData] = useState<EligibleGuestsReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const mealOptions: Array<{ id: MealSelectionFilter; label: string }> = [
    { id: 'ALL', label: t('allMeals') },
    { id: ShiftId.BREAKFAST, label: t('breakfastRange') },
    { id: ShiftId.LUNCH, label: t('lunchRange') },
    { id: ShiftId.DINNER, label: t('dinnerRange') },
    { id: ShiftId.IFTAR, label: t('iftarRange') },
    { id: ShiftId.SUHOOR, label: t('suhoorRange') },
  ];

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getEligibleGuestsReport({
        date: dateFilter,
        hotelId: hotelFilter,
        meal: mealFilter,
        buffet: buffetFilter,
        source: sourceFilter,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noEligibleRows'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [dateFilter, hotelFilter, mealFilter, buffetFilter, sourceFilter]);

  // Keep PDF export metadata in English ASCII because jsPDF standard fonts don't bundle Arabic glyphs
  const pdfHotelLabel =
    hotelFilter === 'ALL' ? 'Both Hotels (Royal Majestic & Al Manara)' : getHotelConfig(hotelFilter).name;
  const pdfBuffetLabel = buffetFilter === 'ALL' ? 'All Buffets' : buffetFilter;
  const pdfSourceLabel =
    sourceFilter === 'ALL'
      ? 'Rooms & Special Passes'
      : sourceFilter === 'ROOM'
      ? 'Room Guests'
      : 'Special Passes';

  const handleDownloadPdf = () => {
    if (!data) return;
    downloadEligibleGuestsPdf(data, {
      hotelLabel: pdfHotelLabel,
      buffetLabel: pdfBuffetLabel,
      sourceLabel: pdfSourceLabel,
      clockMs,
    });
  };

  const handleExportCsv = () => {
    if (!data) return;
    const header = ['Hotel', 'Room / Pass', 'Type', 'Buffet', 'Nationality', 'Pax', 'Check-In (ddmmyy)', 'Check-Out (ddmmyy)', 'Eligible Meals', 'Barcodes'];
    const rows = data.rows.map((r) => [
      r.hotelName,
      r.label,
      r.sourceType === 'ROOM' ? 'Room' : 'Special',
      r.buffetType,
      r.nationality,
      r.paxCount,
      formatDdMmYy(r.checkInDate),
      formatDdMmYy(r.checkOutDate),
      r.mealSummary ?? r.allowedShifts.map((s) => getShiftLabel(s)).join(' / '),
      r.barcodes.join(' | '),
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ewaa-eligible-guests-${formatDdMmYy(dateFilter)}-${mealFilter.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const summary = data?.summary;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1917]">{t('eligiblePdfTitle')}</h3>
            <p className="text-xs text-[#78716C]">{t('eligiblePdfDesc')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('refresh')}
            </button>
            <button
              type="button"
              disabled={!data || data.rows.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {t('exportCsv')}
            </button>
            <button
              type="button"
              disabled={!data || data.rows.length === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              {t('downloadPdf')}
            </button>
          </div>
        </div>

        {/* Meal Selection Buttons */}
        <div className="space-y-1.5 pt-2 border-t border-[#F5E6E8]">
          <span className="block text-[11px] font-medium text-[#78716C]">{t('mealSelection')}</span>
          <div className="flex flex-wrap gap-2">
            {mealOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMealFilter(opt.id)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-all ${
                  mealFilter === opt.id
                    ? 'border-[#9F1239] bg-gradient-to-r from-[#9F1239] to-[#B91C1C] text-white shadow-xs'
                    : 'border-[#E8CFD2] bg-[#FFF8F8] text-[#7F1426] hover:bg-[#FFF1F2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date, Hotel, Buffet, Source (clickable buttons, no dropdowns) */}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="elig-date" className="block text-[11px] font-medium text-[#64748B] mb-1">
              {t('reportDateLabel')}
            </label>
            <DatePickerDdMmYy
              id="elig-date"
              value={dateFilter}
              onChange={(val) => {
                if (val) onDateChange(val);
              }}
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

          <div>
            <span className="block text-[11px] font-medium text-[#64748B] mb-1">
              {t('buffetType')}
            </span>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1" role="group" aria-label={t('buffetType')}>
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
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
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
          </div>

          <div>
            <span className="block text-[11px] font-medium text-[#64748B] mb-1">
              {t('guestSourceLabel')}
            </span>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1" role="group" aria-label={t('guestSourceLabel')}>
              {(
                [
                  { id: 'ALL', label: t('roomsAndSpecial') },
                  { id: 'ROOM', label: t('roomsOnly') },
                  { id: 'SPECIAL', label: t('specialPassesOption') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSourceFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    sourceFilter === opt.id ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {/* KPI Row */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="rounded-xl bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-[#FCE7F3]/70 border border-[#FDA4AF] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#9F1239]">{t('totalEligible')}</p>
            <p className="mt-1 text-2xl font-bold text-[#4C0519] tabular-nums">{summary.totalEligibleGuests}</p>
            <p className="text-[11px] font-medium text-[#881337] tabular-nums">{t('entriesCount', { n: summary.totalRecords })}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD]/65 border border-[#38BDF8] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#0369A1]">{t('roomGuests')}</p>
            <p className="mt-1 text-xl font-bold text-[#0C4A6E] tabular-nums">{summary.roomGuests}</p>
            <p className="text-[11px] font-medium text-[#0284C7] tabular-nums">{t('roomsCountSmall', { n: summary.roomCount })}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A]/70 border border-[#F59E0B] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#92400E]">{t('specialPasses')}</p>
            <p className="mt-1 text-xl font-bold text-[#78350F] tabular-nums">{summary.specialGuests}</p>
            <p className="text-[11px] font-medium text-[#B45309] tabular-nums">{t('batchesCount', { n: summary.specialCount })}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0]/70 border border-[#34D399] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#065F46]">{t('indonesianBuffet')}</p>
            <p className="mt-1 text-xl font-bold text-[#064E3B] tabular-nums">{summary.indonesianGuests}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE]/75 border border-[#60A5FA] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#1E40AF]">{t('arabicBuffet')}</p>
            <p className="mt-1 text-xl font-bold text-[#1E3A8A] tabular-nums">{summary.arabicGuests}</p>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#EEF2FF] to-[#E0E7FF] border border-[#A5B4FC] p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold text-[#3730A3]">{t('byMealBLD')}</p>
            <p className="mt-1 text-xs font-bold text-[#1E1B4B] tabular-nums" dir="ltr">
              {summary.breakfastGuests} / {summary.lunchGuests} / {summary.dinnerGuests}
            </p>
            <p className="text-[11px] font-semibold text-[#9A3412] tabular-nums" dir="ltr">
              Iftar: {summary.iftarGuests} · Suhoor: {summary.suhoorGuests}
            </p>
          </div>
        </div>
      )}

      {/* Table Preview */}
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E8CFD2] bg-gradient-to-r from-[#FFF1F2] via-[#FFFFFF] to-[#FDF6EC] flex items-center justify-between">
          <h4 className="text-sm font-bold text-[#1C1917]">
            {t('eligibleListHeading', {
              meal: mealFilter === 'ALL' ? t('allMeals') : shiftLabel(mealFilter),
              d: formatDdMmYy(dateFilter),
            })}
          </h4>
          <span className="text-xs font-semibold text-[#9F1239] tabular-nums">
            {t('rowsCount', { n: data?.rows.length ?? 0 })}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingEligible')}</div>
        ) : !data || data.rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">
            {t('noEligibleRows')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('roomPassCol')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('buffet')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('nationality')}</th>
                  <th className="py-2.5 px-4 font-semibold text-end">{t('pax')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('checkIn')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('checkOut')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('mealEligible')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('barcodesCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {data.rows.map((r) => {
                  const isIndoRow = r.buffetType === BuffetType.INDONESIAN;
                  return (
                  <tr
                    key={r.id}
                    className={`transition-colors ${
                      isIndoRow
                        ? 'bg-[#ECFDF5]/55 hover:bg-[#D1FAE5]/65'
                        : 'bg-[#EFF6FF]/55 hover:bg-[#DBEAFE]/65'
                    }`}
                  >
                    <td className="py-2.5 px-4 text-[#334155] whitespace-nowrap">
                      {hotelShortName(r.hotelId)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-[#1C1917] whitespace-nowrap">{r.label}</td>
                    <td className={`py-2.5 px-4 font-semibold whitespace-nowrap ${isIndoRow ? 'text-[#047857]' : 'text-[#1D4ED8]'}`}>
                      {buffetLabel(r.buffetType)}
                    </td>
                    <td className="py-2.5 px-4 text-[#1C1917] font-medium whitespace-nowrap">{nationalityLabel(r.nationality)}</td>
                    <td className="py-2.5 px-4 text-end font-bold tabular-nums text-[#9F1239]">{r.paxCount}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] tabular-nums text-[#475569] whitespace-nowrap" dir="ltr">
                      {formatDdMmYy(r.checkInDate)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] tabular-nums text-[#475569] whitespace-nowrap" dir="ltr">
                      {formatDdMmYy(r.checkOutDate)}
                    </td>
                    <td className="py-2.5 px-4 text-[#334155]">
                      <span>{r.mealSummary ?? r.allowedShifts.map((s) => shiftLabel(s)).join(', ')}</span>
                      {r.isHybrid && (
                        <span className="ms-1.5 inline-block text-[10px] font-semibold text-[#92400E]">
                          ({t('hybridBadge')})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#475569] max-w-[260px] truncate" dir="ltr" title={r.barcodes.join(', ')}>
                      {r.barcodes.join(', ')}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
