import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BedDouble, QrCode, ScanLine } from 'lucide-react';
import { api } from '../lib/api';
import { getActiveShift, getHotelConfig, SHIFTS } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { DashboardSummary, HotelId, ScanResultStatus } from '../lib/types';
import { NavTab } from './SidebarLayout';

interface OverviewViewProps {
  clockMs: number;
  onNavigate: (tab: NavTab, hotelFilter?: HotelId) => void;
}

export function OverviewView({ clockMs, onNavigate }: OverviewViewProps) {
  const { t, isRtl, hotelName, hotelShortName, shiftLabel, buffetLabel, nationalityLabel } = useI18n();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .dashboard()
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : t('noDashboardData'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeShift = getActiveShift(clockMs);
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <div key={i} className="h-[260px] rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
          ))}
        </div>
        <div className="h-[180px] rounded-xl bg-white border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-sm text-[#991B1B]">
        {error || t('noDashboardData')}
      </div>
    );
  }

  const totalCheckedIn = data.hotels.reduce((s, h) => s + h.checkedInRooms, 0);
  const totalRooms = data.hotels.reduce((s, h) => s + h.totalRooms, 0);
  const totalIndonesian = data.hotels.reduce((s, h) => s + h.indonesianGuests, 0);
  const totalArabic = data.hotels.reduce((s, h) => s + h.arabicGuests, 0);
  const totalApprovedPax = data.hotels.reduce((s, h) => s + h.approvedPaxToday, 0);
  const totalSpecial = data.hotels.reduce((s, h) => s + h.activeSpecialPasses, 0);

  return (
    <div className="space-y-5">
      {/* Shift Schedule Strip */}
      <section className="rounded-xl bg-gradient-to-r from-[#064E3B] via-[#0F766E] to-[#0369A1] text-white p-5 shadow-md flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-100/90">{t('restaurantSchedule')}</p>
          <h2 className="mt-1 text-lg font-bold text-white">
            {activeShift ? t('shiftCurrentlyOpen', { shift: shiftLabel(activeShift) }) : t('betweenDiningShifts')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:gap-4">
          {SHIFTS.map((shift) => {
            const isCurrent = activeShift === shift.id;
            const approvedCount = data.hotels.reduce(
              (sum, h) => sum + (h.shiftBreakdown[shift.id]?.pax ?? 0),
              0
            );
            const shiftAccent =
              shift.id === 'BREAKFAST'
                ? isCurrent
                  ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#78350F] shadow-sm'
                  : 'bg-white/14 border-white/25 text-white'
                : shift.id === 'LUNCH'
                ? isCurrent
                  ? 'bg-[#D1FAE5] border-[#10B981] text-[#064E3B] shadow-sm'
                  : 'bg-white/14 border-white/25 text-white'
                : isCurrent
                ? 'bg-[#DBEAFE] border-[#3B82F6] text-[#1E3A8A] shadow-sm'
                : 'bg-white/14 border-white/25 text-white';
            return (
              <div
                key={shift.id}
                className={`rounded-xl px-4 py-2.5 border transition-all ${shiftAccent}`}
              >
                <p className="text-xs font-bold">
                  {shiftLabel(shift.id)}
                </p>
                <p dir="ltr" className={`mt-0.5 font-mono text-xs tabular-nums ${isCurrent ? 'opacity-80' : 'text-white/80'}`}>
                  {shift.displayRange}
                </p>
                <p className={`mt-1 text-[11px] font-medium tabular-nums ${isCurrent ? 'opacity-90' : 'text-emerald-100'}`}>
                  {t('guestsEnteredToday', { n: approvedCount })}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-gradient-to-br from-[#CCFBF1] to-[#E0F2FE] border border-[#5EEAD4] p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#0F766E]">{t('occupiedRooms')}</p>
          <p className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
            {totalCheckedIn} <span className="text-sm font-medium text-[#0F766E]">/ {totalRooms}</span>
          </p>
          <p className="mt-1 text-xs font-medium text-[#115E59] tabular-nums">
            {t('inHouseGuests', { n: totalIndonesian + totalArabic })}
          </p>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0]/70 border border-[#34D399] p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#065F46]">{t('indonesianBuffet')}</p>
          <p className="mt-2 text-2xl font-bold text-[#064E3B] tabular-nums">{totalIndonesian}</p>
          <p className="mt-1 text-xs font-medium text-[#047857]">{t('activeRoomGuests')}</p>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE]/75 border border-[#60A5FA] p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#1E40AF]">{t('arabicBuffet')}</p>
          <p className="mt-2 text-2xl font-bold text-[#1E3A8A] tabular-nums">{totalArabic}</p>
          <p className="mt-1 text-xs font-medium text-[#1D4ED8]">{t('activeRoomGuests')}</p>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A]/75 border border-[#F59E0B] p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#92400E]">{t('enteredToday')}</p>
          <p className="mt-2 text-2xl font-bold text-[#78350F] tabular-nums">{totalApprovedPax}</p>
          <p className="mt-1 text-xs font-medium text-[#B45309] tabular-nums">
            {t('activeSpecialPasses', { n: totalSpecial })}
          </p>
        </div>
      </section>

      {/* Hotel Cards */}
      <section className={`grid grid-cols-1 ${data.hotels.length > 1 ? 'lg:grid-cols-2' : ''} gap-6`}>
        {data.hotels.map((hotel) => {
          const cfg = getHotelConfig(hotel.hotelId);
          const displayName = hotelName(hotel.hotelId);
          const occupancyPct = Math.round((hotel.checkedInRooms / hotel.totalRooms) * 100);
          return (
            <article
              key={hotel.hotelId}
              className="rounded-xl bg-white border border-[#BBDAD8] shadow-sm overflow-hidden flex flex-col"
            >
              <div className="relative h-48 bg-[#0F241D]">
                {!brokenImages[hotel.hotelId] ? (
                  <img
                    src={cfg.imagePath}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [hotel.hotelId]: true }))}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#064E3B] to-[#0F172A] flex items-center justify-center text-white/80 text-sm font-medium">
                    {displayName}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/25 to-transparent" />
                <div className="absolute bottom-4 start-5 end-5 flex items-end justify-between text-white">
                  <div>
                    <h3 className="text-lg font-semibold">{displayName}</h3>
                    <p className="text-xs text-white/80 tabular-nums">
                      {t('floorsRoomsSummary', {
                        floors: cfg.totalFloors,
                        last: cfg.lastRoomNumber,
                        total: cfg.totalRooms,
                      })}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {t('pctFull', { pct: occupancyPct })}
                  </span>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="text-[#64748B]">{t('checkedIn')}</p>
                    <p className="mt-1 text-lg font-semibold text-[#0F172A] tabular-nums">{hotel.checkedInRooms}</p>
                    <p className="text-[#64748B] tabular-nums">
                      {t('checkedOutCount', { n: hotel.checkedOutRooms })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">{t('buffetSplit')}</p>
                    <p className="mt-1 text-sm font-semibold text-[#0F766E] tabular-nums">
                      {isRtl ? 'إندونيسي' : 'ID'}: {hotel.indonesianGuests}
                    </p>
                    <p className="text-sm font-semibold text-[#92400E] tabular-nums">
                      {isRtl ? 'عربي' : 'AR'}: {hotel.arabicGuests}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">{t('todayScans')}</p>
                    <p className="mt-1 text-lg font-semibold text-[#065F46] tabular-nums">
                      {hotel.approvedScansToday}
                    </p>
                    <p className="text-[#64748B] tabular-nums">
                      {t('dupDenied', { dup: hotel.duplicateScansToday, denied: hotel.deniedScansToday })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('rooms', hotel.hotelId)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#065F46] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#047857] transition-colors whitespace-nowrap"
                  >
                    <BedDouble className="w-3.5 h-3.5" />
                    {t('manageRooms')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('special', hotel.hotelId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    {t('specialPasses')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('scanner', hotel.hotelId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    {t('openScanner')}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Recent Scans Feed */}
      <section className="rounded-xl bg-white border border-[#BBDAD8] shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D6E4E2] bg-gradient-to-r from-[#F0F9FF] to-[#ECFDF5]">
          <h3 className="text-sm font-bold text-[#0F172A]">{t('recentEntries')}</h3>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:text-[#064E3B] hover:underline whitespace-nowrap"
          >
            {t('fullReport')}
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {data.recentScans.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">{t('noScansToday')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#0F766E] to-[#0369A1] text-white">
                <tr>
                  <th className="py-2.5 px-5 font-semibold text-start">{t('timeGmt3')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('pass')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('nationality')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('buffet')}</th>
                  <th className="py-2.5 px-4 font-semibold text-start">{t('shift')}</th>
                  <th className="py-2.5 px-5 font-semibold text-end">{t('result')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6F4F1]">
                {data.recentScans.map((scan, idx) => (
                  <tr
                    key={scan.id}
                    className={`transition-colors ${
                      scan.result !== ScanResultStatus.APPROVED
                        ? 'bg-[#FEF2F2]/60 hover:bg-[#FEE2E2]/70'
                        : idx % 2 === 0
                        ? 'bg-white hover:bg-[#F0FDFA]'
                        : 'bg-[#F0F9FF]/45 hover:bg-[#E0F2FE]/60'
                    }`}
                  >
                    <td dir="ltr" className="py-3 px-5 font-mono text-[#334155] tabular-nums whitespace-nowrap text-start">
                      {scan.gmt3Time}
                    </td>
                    <td className="py-3 px-4 text-[#334155] whitespace-nowrap">
                      {hotelShortName(scan.hotelId)}
                    </td>
                    <td className="py-3 px-4 text-[#0F172A] font-medium whitespace-nowrap">
                      {scan.sourceCategory}
                    </td>
                    <td className="py-3 px-4 text-[#334155] whitespace-nowrap">
                      {nationalityLabel(scan.nationality)}
                    </td>
                    <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                      {scan.buffetType ? buffetLabel(scan.buffetType) : '—'}
                    </td>
                    <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                      {scan.shift === 'OFF_SHIFT' ? t('offShift') : shiftLabel(scan.shift)}
                    </td>
                    <td className="py-3 px-5 text-end whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          scan.result === ScanResultStatus.APPROVED
                            ? 'text-[#065F46]'
                            : 'text-[#DC2626]'
                        }`}
                      >
                        {scan.result === ScanResultStatus.APPROVED
                          ? t('served')
                          : scan.result === ScanResultStatus.DUPLICATE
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
    </div>
  );
}
