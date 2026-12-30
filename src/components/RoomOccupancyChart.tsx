import { useI18n } from '../lib/i18n';

interface RoomOccupancyChartProps {
  totalRooms: number;
  indonesianRooms: number;
  arabicRooms: number;
  outTodayRooms: number;
  vacantRooms: number;
}

export function RoomOccupancyChart({
  totalRooms,
  indonesianRooms,
  arabicRooms,
  outTodayRooms,
  vacantRooms,
}: RoomOccupancyChartProps) {
  const { t } = useI18n();
  const safeTotal = Math.max(totalRooms, 1);
  const filledRooms = indonesianRooms + arabicRooms;
  const pctFilled = Math.round((filledRooms / safeTotal) * 100);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  // Separate non-overlapping segments for the donut:
  // Indonesian (staying), Arabic (staying), Checking out today, Remaining (empty)
  // Note: outTodayRooms is tracked separately for clarity in legend;
  // for the ring slices we show Filled-Indo (emerald), Filled-Arabic (blue), Vacant (slate).
  const indoLen = (indonesianRooms / safeTotal) * circumference;
  const arabicLen = (arabicRooms / safeTotal) * circumference;
  const vacantLen = Math.max(circumference - indoLen - arabicLen, 0);

  return (
    <section
      aria-label={t('roomStatusOverview')}
      className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 sm:p-5 flex flex-col md:flex-row items-center gap-6"
    >
      {/* Donut / Pie Chart */}
      <div className="relative w-32 h-32 shrink-0">
        <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90" role="img" aria-label={`${pctFilled}% ${t('filledRooms')}`}>
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="#BAE6FD"
            strokeWidth="16"
          />
          {indonesianRooms > 0 && (
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke="#10B981"
              strokeWidth="16"
              strokeDasharray={`${indoLen} ${circumference}`}
              strokeDashoffset={0}
              className="transition-all duration-500"
            >
              <title>{`${t('indonesianBuffet')}: ${indonesianRooms}`}</title>
            </circle>
          )}
          {arabicRooms > 0 && (
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke="#2563EB"
              strokeWidth="16"
              strokeDasharray={`${arabicLen} ${circumference}`}
              strokeDashoffset={-indoLen}
              className="transition-all duration-500"
            >
              <title>{`${t('arabicBuffet')}: ${arabicRooms}`}</title>
            </circle>
          )}
          {vacantRooms > 0 && filledRooms > 0 && (
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke="#7DD3FC"
              strokeWidth="16"
              strokeDasharray={`${vacantLen} ${circumference}`}
              strokeDashoffset={-(indoLen + arabicLen)}
              className="transition-all duration-500"
            >
              <title>{`${t('remainingRooms')}: ${vacantRooms}`}</title>
            </circle>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-bold text-[#9F1239] tabular-nums leading-none">
            {pctFilled}%
          </span>
          <span className="mt-1 text-[10px] font-semibold text-[#881337]">
            {t('occupancyRate')}
          </span>
        </div>
      </div>

      {/* Clear Numeric Breakdown */}
      <div className="flex-1 w-full space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold text-[#1C1917]">{t('roomStatusOverview')}</h3>
          <p className="text-xs font-semibold text-[#9F1239] tabular-nums">
            {filledRooms} / {totalRooms} {t('filledRooms')}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#A7F3D0]/80 border border-[#34D399] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#065F46] truncate">{t('indonesianBuffet')}</p>
            <p className="mt-1 text-2xl font-bold text-[#064E3B] tabular-nums">{indonesianRooms}</p>
          </div>

          <div className="rounded-xl bg-gradient-to-br from-[#DBEAFE] to-[#BFDBFE]/80 border border-[#60A5FA] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#1E40AF] truncate">{t('arabicBuffet')}</p>
            <p className="mt-1 text-2xl font-bold text-[#1E3A8A] tabular-nums">{arabicRooms}</p>
          </div>

          <div className="rounded-xl bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A]/85 border border-[#F59E0B] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#92400E] truncate">{t('outToday')}</p>
            <p className="mt-1 text-2xl font-bold text-[#78350F] tabular-nums">{outTodayRooms}</p>
          </div>

          <div className="rounded-xl bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD]/80 border border-[#38BDF8] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#0369A1] truncate">{t('remainingRooms')}</p>
            <p className="mt-1 text-2xl font-bold text-[#0C4A6E] tabular-nums">{vacantRooms}</p>
          </div>
        </div>

        <p className="text-[11px] text-[#475569] leading-relaxed">
          {t('mealRuleNote')}
        </p>
      </div>
    </section>
  );
}
