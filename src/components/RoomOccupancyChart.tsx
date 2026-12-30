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
      className="rounded-xl bg-white border border-[#E2E8F0] p-4 sm:p-5 flex flex-col md:flex-row items-center gap-6"
    >
      {/* Donut / Pie Chart */}
      <div className="relative w-32 h-32 shrink-0">
        <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90" role="img" aria-label={`${pctFilled}% ${t('filledRooms')}`}>
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="16"
          />
          {indonesianRooms > 0 && (
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke="#16A34A"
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
              stroke="#CBD5E1"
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
          <span className="text-xl font-bold text-[#0F172A] tabular-nums leading-none">
            {pctFilled}%
          </span>
          <span className="mt-1 text-[10px] font-medium text-[#64748B]">
            {t('occupancyRate')}
          </span>
        </div>
      </div>

      {/* Clear Numeric Breakdown */}
      <div className="flex-1 w-full space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#0F172A]">{t('roomStatusOverview')}</h3>
          <p className="text-xs text-[#64748B] tabular-nums">
            {filledRooms} / {totalRooms} {t('filledRooms')}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg bg-[#DCFCE7]/60 border border-[#86EFAC] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] shrink-0" />
              <span className="text-[11px] font-medium text-[#14532D] truncate">{t('indonesianBuffet')}</span>
            </div>
            <p className="mt-1 text-xl font-bold text-[#14532D] tabular-nums">{indonesianRooms}</p>
          </div>

          <div className="rounded-lg bg-[#DBEAFE]/60 border border-[#93C5FD] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0" />
              <span className="text-[11px] font-medium text-[#1E3A8A] truncate">{t('arabicBuffet')}</span>
            </div>
            <p className="mt-1 text-xl font-bold text-[#1E3A8A] tabular-nums">{arabicRooms}</p>
          </div>

          <div className="rounded-lg bg-[#FEF3C7]/70 border border-[#FCD34D] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] shrink-0" />
              <span className="text-[11px] font-medium text-[#78350F] truncate">{t('outToday')}</span>
            </div>
            <p className="mt-1 text-xl font-bold text-[#78350F] tabular-nums">{outTodayRooms}</p>
          </div>

          <div className="rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] shrink-0" />
              <span className="text-[11px] font-medium text-[#334155] truncate">{t('remainingRooms')}</span>
            </div>
            <p className="mt-1 text-xl font-bold text-[#0F172A] tabular-nums">{vacantRooms}</p>
          </div>
        </div>

        <p className="text-[11px] text-[#64748B] leading-relaxed">
          {t('mealRuleNote')}
        </p>
      </div>
    </section>
  );
}
