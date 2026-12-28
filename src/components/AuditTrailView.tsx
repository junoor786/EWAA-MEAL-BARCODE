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

      <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#94A3B8] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('auditSearchPlaceholder')}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white ps-9 pe-3 py-2 text-xs text-[#0F172A]"
          />
        </div>

        <select
          aria-label={t('action')}
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
        >
          <option value="ALL">{t('allActions')}</option>
          {Object.values(AuditAction).map((act) => (
            <option key={act} value={act}>
              {auditActionLabel(act)}
            </option>
          ))}
        </select>

        {allowedHotels.length > 1 && (
          <select
            aria-label={t('hotel')}
            value={hotelFilter}
            onChange={(e) => setHotelFilter(e.target.value as 'ALL' | HotelId)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
          >
            <option value="ALL">{t('bothHotels')}</option>
            {allowedHotels.map((hid) => (
              <option key={hid} value={hid}>
                {hotelName(hid)}
              </option>
            ))}
          </select>
        )}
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
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                <tr>
                  <th className="py-2.5 px-4 font-medium text-start">{t('exactTimeGmt3')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('actor')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('action')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('hotel')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('target')}</th>
                  <th className="py-2.5 px-4 font-medium text-start">{t('details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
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
