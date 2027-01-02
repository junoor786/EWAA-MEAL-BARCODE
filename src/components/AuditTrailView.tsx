import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../lib/api';
import { AUDIT_RETENTION_DAYS, formatDdMmYy, HOTEL_LIST } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { AuditAction, AuditLogRecord, HotelId, UserPublic, UserRole } from '../lib/types';

interface AuditTrailViewProps {
  user: UserPublic;
}

export function AuditTrailView({ user }: AuditTrailViewProps) {
  const { t, hotelName, hotelShortName, auditActionLabel, roleLabel } = useI18n();
  const allowedHotels = useMemo(
    () => (user.role === UserRole.SUPERADMIN ? HOTEL_LIST.map((h) => h.id) : user.hotelIds),
    [user]
  );

  const [hotelFilter, setHotelFilter] = useState<'ALL' | HotelId>(
    allowedHotels.length === 1 ? allowedHotels[0] : 'ALL'
  );
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [retentionDays, setRetentionDays] = useState(AUDIT_RETENTION_DAYS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAuditLogs({ hotelId: hotelFilter, action: actionFilter, search })
      .then((res) => {
        if (active) {
          setLogs(res.logs);
          if (res.retentionDays) setRetentionDays(res.retentionDays);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : t('noAuditLogs'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hotelFilter, actionFilter, search]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-white drop-shadow-xs">{t('auditTrailTitle')}</h2>
        <p className="text-xs text-rose-100/85">
          {t('auditTrailDesc', { days: retentionDays })}
        </p>
      </div>

      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#9F1239] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('auditSearchPlaceholder')}
              className="w-full rounded-lg border border-[#E8CFD2] bg-[#FFF8F8] ps-9 pe-3 py-2 text-xs text-[#1C1917] focus:border-[#A31D2B] focus:bg-white focus:outline-none"
            />
          </div>

          {allowedHotels.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('hotel')}>
              <button
                type="button"
                onClick={() => setHotelFilter('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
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
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    hotelFilter === hid ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/80'
                  }`}
                >
                  {hotelShortName(hid)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F5E6E8]" role="group" aria-label={t('action')}>
          <button
            type="button"
            onClick={() => setActionFilter('ALL')}
            className={`px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors ${
              actionFilter === 'ALL'
                ? 'border-[#9F1239] bg-[#9F1239] text-white'
                : 'border-[#E8CFD2] bg-white text-[#7F1426] hover:bg-[#FFF1F2]'
            }`}
          >
            {t('allActions')}
          </button>
          {Object.values(AuditAction).map((act) => (
            <button
              key={act}
              type="button"
              onClick={() => setActionFilter(act)}
              className={`px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors ${
                actionFilter === act
                  ? 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                  : 'border-[#E8CFD2] bg-white text-[#57534E] hover:bg-[#FFF1F2]'
              }`}
            >
              {auditActionLabel(act)}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingAudit')}</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">{t('noAuditLogs')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">{t('exactTimeGmt3')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('actor')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('action')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('target')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {logs.map((log, idx) => (
                  <tr key={log.id} className={idx % 2 === 0 ? 'bg-white hover:bg-[#FFF1F2]/60' : 'bg-[#FDF8F8] hover:bg-[#FFF1F2]/80'}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#334155] whitespace-nowrap" dir="ltr">
                      {formatDdMmYy(log.gmt3Date)} {log.gmt3Time}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#0F172A]" dir="ltr">{log.actorUsername}</p>
                      <p className="text-[11px] text-[#64748B]">{log.actorName} ({roleLabel(log.actorRole)})</p>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                      <span
                        className={
                          log.action === AuditAction.DELETE_PRINT_RECORD ||
                          log.action === AuditAction.DELETE_SPECIAL ||
                          log.action === AuditAction.USER_DELETE
                            ? 'text-[#B91C1C]'
                            : log.action === AuditAction.EDIT_BARCODE || log.action === AuditAction.EDIT_SPECIAL
                            ? 'text-[#92400E]'
                            : 'text-[#065F46]'
                        }
                      >
                        {auditActionLabel(log.action)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] whitespace-nowrap">
                      {log.hotelId ? hotelShortName(log.hotelId) : t('systemLabel')}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#0F172A] whitespace-nowrap" dir="ltr">
                      {log.target}
                    </td>
                    <td className="py-2.5 px-4 text-[#475569] max-w-[380px]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
