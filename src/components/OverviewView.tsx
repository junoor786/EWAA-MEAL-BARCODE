import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  MoonStar,
  QrCode,
  ScanLine,
  Sparkles,
  Sun,
  Sunrise,
  UtensilsCrossed,
} from 'lucide-react';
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
  const [logoFailed, setLogoFailed] = useState(false);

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
      {/* EWAA Brand & Crystal Shift Schedule Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#5A0B17] via-[#961233] to-[#6E1220] text-white p-5 sm:p-6 shadow-xl border border-white/15 flex flex-col gap-5">
        {/* Ambient crystal light refraction orbs */}
        <div
          aria-hidden="true"
          className="crystal-orb pointer-events-none absolute -top-20 -end-16 h-64 w-64 rounded-full bg-rose-300/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="crystal-orb pointer-events-none absolute -bottom-24 start-1/4 h-56 w-56 rounded-full bg-amber-200/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="crystal-orb pointer-events-none absolute top-6 start-1/2 h-40 w-40 rounded-full bg-sky-200/15 blur-3xl"
        />

        {/* Top Header Row: EWAA Logo + Live Shift Status */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="shrink-0 w-fit rounded-xl bg-white/95 backdrop-blur-md px-4 py-2.5 shadow-lg ring-1 ring-white/60 flex items-center justify-center">
              {!logoFailed ? (
                <img
                  src="/assets/aistudio/logo_ea4102d1.jpg"
                  alt="EWAA Hotels"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-14 sm:h-16 w-auto object-contain"
                />
              ) : (
                <span className="text-xl font-bold tracking-tight text-[#A31D2B] whitespace-nowrap">
                  {t('brandShort')}
                </span>
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-100/90">
                {t('restaurantSchedule')}
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-bold text-white leading-tight drop-shadow-xs">
                {activeShift ? t('shiftCurrentlyOpen', { shift: shiftLabel(activeShift) }) : t('betweenDiningShifts')}
              </h2>
            </div>
          </div>

          {activeShift && (
            <div className="w-fit inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/15 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-80" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              </span>
              <span className="tracking-wide">{t('statusLive')}</span>
            </div>
          )}
        </div>

        {/* Single Balanced Row of 5 Crystal Meal Cards */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {SHIFTS.map((shift, idx) => {
            const isCurrent = activeShift === shift.id;
            const approvedCount = data.hotels.reduce(
              (sum, h) => sum + (h.shiftBreakdown[shift.id]?.pax ?? 0),
              0
            );

            const MealIcon =
              shift.id === 'BREAKFAST'
                ? Sunrise
                : shift.id === 'LUNCH'
                ? Sun
                : shift.id === 'IFTAR'
                ? MoonStar
                : shift.id === 'SUHOOR'
                ? Sparkles
                : UtensilsCrossed;

            const iconAnimClass =
              shift.id === 'LUNCH'
                ? 'meal-anim-spin'
                : shift.id === 'IFTAR' || shift.id === 'SUHOOR'
                ? 'meal-anim-twinkle'
                : 'meal-anim-float';

            const cardTheme =
              shift.id === 'BREAKFAST'
                ? isCurrent
                  ? 'bg-gradient-to-br from-[#FFFBEB]/95 via-[#FEF3C7]/90 to-[#FDE68A]/85 border-amber-200/95 text-[#78350F] shadow-[0_12px_32px_-8px_rgba(251,191,36,0.6),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'bg-gradient-to-br from-amber-300/22 via-amber-100/12 to-white/8 border-amber-200/40 text-white hover:border-amber-200/75 hover:shadow-[0_10px_28px_-8px_rgba(251,191,36,0.45)]'
                : shift.id === 'LUNCH'
                ? isCurrent
                  ? 'bg-gradient-to-br from-[#ECFDF5]/95 via-[#D1FAE5]/92 to-[#A7F3D0]/88 border-emerald-200/95 text-[#064E3B] shadow-[0_12px_32px_-8px_rgba(52,211,153,0.65),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'bg-gradient-to-br from-emerald-300/22 via-teal-100/12 to-white/8 border-emerald-200/40 text-white hover:border-emerald-200/75 hover:shadow-[0_10px_28px_-8px_rgba(52,211,153,0.45)]'
                : shift.id === 'IFTAR'
                ? isCurrent
                  ? 'bg-gradient-to-br from-[#FFF7ED]/95 via-[#FFEDD5]/92 to-[#FED7AA]/88 border-orange-200/95 text-[#9A3412] shadow-[0_12px_32px_-8px_rgba(251,146,60,0.65),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'bg-gradient-to-br from-orange-400/26 via-amber-200/14 to-white/8 border-orange-200/45 text-white hover:border-orange-200/80 hover:shadow-[0_10px_28px_-8px_rgba(251,146,60,0.5)]'
                : shift.id === 'SUHOOR'
                ? isCurrent
                  ? 'bg-gradient-to-br from-[#EEF2FF]/95 via-[#E0E7FF]/92 to-[#C7D2FE]/88 border-indigo-200/95 text-[#312E81] shadow-[0_12px_32px_-8px_rgba(129,140,248,0.65),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'bg-gradient-to-br from-indigo-300/26 via-violet-200/14 to-white/8 border-indigo-200/45 text-white hover:border-indigo-200/80 hover:shadow-[0_10px_28px_-8px_rgba(129,140,248,0.5)]'
                : isCurrent
                ? 'bg-gradient-to-br from-[#EFF6FF]/95 via-[#DBEAFE]/92 to-[#BFDBFE]/88 border-sky-200/95 text-[#1E3A8A] shadow-[0_12px_32px_-8px_rgba(96,165,250,0.65),inset_0_1px_0_rgba(255,255,255,0.95)]'
                : 'bg-gradient-to-br from-sky-300/22 via-blue-100/12 to-white/8 border-sky-200/40 text-white hover:border-sky-200/75 hover:shadow-[0_10px_28px_-8px_rgba(96,165,250,0.45)]';

            const iconOrbTheme =
              shift.id === 'BREAKFAST'
                ? isCurrent
                  ? 'bg-amber-400/25 border-amber-400/40 text-amber-700'
                  : 'bg-amber-300/20 border-amber-200/40 text-amber-200'
                : shift.id === 'LUNCH'
                ? isCurrent
                  ? 'bg-emerald-400/25 border-emerald-400/40 text-emerald-700'
                  : 'bg-emerald-300/20 border-emerald-200/40 text-emerald-200'
                : shift.id === 'IFTAR'
                ? isCurrent
                  ? 'bg-orange-400/25 border-orange-400/40 text-orange-700'
                  : 'bg-orange-300/22 border-orange-200/45 text-orange-200'
                : shift.id === 'SUHOOR'
                ? isCurrent
                  ? 'bg-indigo-400/25 border-indigo-400/40 text-indigo-700'
                  : 'bg-indigo-300/22 border-indigo-200/45 text-indigo-200'
                : isCurrent
                ? 'bg-sky-400/25 border-sky-400/40 text-blue-700'
                : 'bg-sky-300/20 border-sky-200/40 text-sky-200';

            const liveDotColor =
              shift.id === 'BREAKFAST'
                ? 'bg-amber-500'
                : shift.id === 'LUNCH'
                ? 'bg-emerald-500'
                : shift.id === 'IFTAR'
                ? 'bg-orange-500'
                : shift.id === 'SUHOOR'
                ? 'bg-indigo-500'
                : 'bg-blue-500';

            return (
              <button
                key={shift.id}
                type="button"
                onClick={() => onNavigate('reports')}
                style={{ animationDelay: `${idx * 70}ms` }}
                className={`crystal-meal-card group text-start rounded-2xl px-4 py-3.5 border hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-white/60 ${cardTheme} ${
                  isCurrent ? 'crystal-meal-card-live ring-1 ring-white/80' : ''
                }`}
              >
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border backdrop-blur-sm shadow-inner transition-transform duration-300 group-hover:scale-110 ${iconOrbTheme}`}
                  >
                    <MealIcon className={`w-4 h-4 ${iconAnimClass}`} />
                  </span>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider opacity-90">
                      <span className={`h-1.5 w-1.5 rounded-full animate-pulse ${liveDotColor}`} />
                      {t('statusLive')}
                    </span>
                  )}
                </div>

                <p className="relative z-10 mt-3 text-sm font-bold tracking-tight leading-none">
                  {shiftLabel(shift.id)}
                </p>
                <p
                  dir="ltr"
                  className={`relative z-10 mt-1.5 font-mono text-[11px] font-medium tabular-nums ${
                    isCurrent ? 'opacity-80' : 'text-white/85'
                  }`}
                >
                  {shift.displayRange}
                </p>
                <p
                  className={`relative z-10 mt-2 pt-2 border-t text-[11px] font-semibold tabular-nums ${
                    isCurrent
                      ? 'border-current/15 opacity-95'
                      : 'border-white/20 text-rose-50/95'
                  }`}
                >
                  {t('guestsEnteredToday', { n: approvedCount })}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-gradient-to-br from-[#FFE4E6] via-[#FFF1F2] to-[#FCE7F3]/70 border border-[#FDA4AF] p-5 shadow-xs">
          <p className="text-xs font-semibold text-[#9F1239]">{t('occupiedRooms')}</p>
          <p className="mt-2 text-2xl font-bold text-[#4C0519] tabular-nums">
            {totalCheckedIn} <span className="text-sm font-medium text-[#9F1239]">/ {totalRooms}</span>
          </p>
          <p className="mt-1 text-xs font-medium text-[#881337] tabular-nums">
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
              className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden flex flex-col"
            >
              <div className="relative h-52 bg-[#3B0A12]">
                {!brokenImages[hotel.hotelId] ? (
                  <img
                    src={cfg.imagePath}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [hotel.hotelId]: true }))}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#7F1426] to-[#1C1917] flex items-center justify-center text-white/85 text-sm font-medium">
                    {displayName}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#2A0A10]/85 via-[#2A0A10]/25 to-transparent" />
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
                    <p className="mt-1 text-sm font-semibold text-[#047857] tabular-nums">
                      {isRtl ? 'إندونيسي' : 'ID'}: {hotel.indonesianGuests}
                    </p>
                    <p className="text-sm font-semibold text-[#1D4ED8] tabular-nums">
                      {isRtl ? 'عربي' : 'AR'}: {hotel.arabicGuests}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">{t('todayScans')}</p>
                    <p className="mt-1 text-lg font-semibold text-[#9F1239] tabular-nums">
                      {hotel.approvedScansToday}
                    </p>
                    <p className="text-[#64748B] tabular-nums">
                      {t('dupDenied', { dup: hotel.duplicateScansToday, denied: hotel.deniedScansToday })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#F1E4E6] pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('rooms', hotel.hotelId)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs transition-all whitespace-nowrap"
                  >
                    <BedDouble className="w-3.5 h-3.5" />
                    {t('manageRooms')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('special', hotel.hotelId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3.5 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2] transition-colors whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    {t('specialPasses')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('scanner', hotel.hotelId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3.5 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2] transition-colors whitespace-nowrap"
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
      <section className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8CFD2] bg-gradient-to-r from-[#FFF1F2] via-[#FFFFFF] to-[#FDF6EC]">
          <h3 className="text-sm font-bold text-[#1C1917]">{t('recentEntries')}</h3>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#9F1239] hover:text-[#7F1426] hover:underline whitespace-nowrap"
          >
            {t('fullReport')}
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {data.recentScans.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('noScansToday')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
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
              <tbody className="divide-y divide-[#F5E6E8]">
                {data.recentScans.map((scan, idx) => (
                  <tr
                    key={scan.id}
                    className={`transition-colors ${
                      scan.result !== ScanResultStatus.APPROVED
                        ? 'bg-[#FEF2F2]/75 hover:bg-[#FEE2E2]/80'
                        : idx % 2 === 0
                        ? 'bg-white hover:bg-[#FFF1F2]/60'
                        : 'bg-[#FDF8F8] hover:bg-[#FFF1F2]/80'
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
