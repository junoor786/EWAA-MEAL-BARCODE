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
        <h2 className="text-lg font-semibold text-[#0F172A]">{t('auditTrailTitle')}</h2>
        <p className="text-xs text-[#64748B]">
          {t('auditTrailDesc', { days: retentionDays })}
        </p>
      </div>

      <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#94A3B8] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('auditSearchPlaceholder')}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white ps-9 pe-3 py-2 text-xs text-[#0F172A]"
            />
          </div>

          {allowedHotels.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1" role="group" aria-label={t('hotel')}>
              <button
                type="button"
                onClick={() => setHotelFilter('ALL')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  hotelFilter === 'ALL' ? 'bg-[#065F46] text-white' : 'text-[#475569] hover:text-[#0F172A]'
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
                    hotelFilter === hid ? 'bg-[#065F46] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {hotelShortName(hid)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F1F5F9]" role="group" aria-label={t('action')}>
          <button
            type="button"
            onClick={() => setActionFilter('ALL')}
            className={`px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
              actionFilter === 'ALL'
                ? 'border-[#065F46] bg-[#065F46] text-white'
                : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
            }`}
          >
            {t('allActions')}
          </button>
          {Object.values(AuditAction).map((act) => (
            <button
              key={act}
              type="button"
              onClick={() => setActionFilter(act)}
              className={`px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                actionFilter === act
                  ? 'border-[#065F46] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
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

      <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">{t('loadingAudit')}</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">{t('noAuditLogs')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#0F766E] to-[#0369A1] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">{t('exactTimeGmt3')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('actor')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('action')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('target')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6F4F1]">
                {logs.map((log, idx) => (
                  <tr key={log.id} className={idx % 2 === 0 ? 'bg-white hover:bg-[#F0FDFA]' : 'bg-[#F0F9FF]/45 hover:bg-[#E0F2FE]/60'}>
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
