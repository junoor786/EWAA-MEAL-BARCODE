import { useEffect, useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import { api } from '../lib/api';
import { AUDIT_RETENTION_DAYS, formatDdMmYy } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { AuditAction, AuditLogRecord, BuffetType, HotelId, ShiftId } from '../lib/types';

interface RoomActivityPanelProps {
  hotelId: HotelId;
  initialRoomFilter?: string;
}

const ROOM_ACTION_FILTER_OPTIONS: AuditAction[] = [
  AuditAction.CHECK_IN,
  AuditAction.EDIT_BARCODE,
  AuditAction.COPY_ROOM,
  AuditAction.CHECK_OUT,
  AuditAction.PRINT_BULK,
  AuditAction.DELETE_PRINT_RECORD,
];

export function RoomActivityPanel({ hotelId, initialRoomFilter = '' }: RoomActivityPanelProps) {
  const { t, hotelName, auditActionLabel, shiftLabel, buffetLabel, nationalityLabel, roleLabel } = useI18n();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [retentionDays, setRetentionDays] = useState(AUDIT_RETENTION_DAYS);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [roomNumberInput, setRoomNumberInput] = useState(initialRoomFilter);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setRoomNumberInput(initialRoomFilter);
  }, [initialRoomFilter]);

  const loadActivity = async () => {
    setLoading(true);
    setError('');
    try {
      const parsedRoom = Number(roomNumberInput.trim());
      const res = await api.getAuditLogs({
        hotelId,
        roomOnly: true,
        action: actionFilter,
        roomNumber: !Number.isNaN(parsedRoom) && parsedRoom > 0 ? parsedRoom : undefined,
        search: search.trim() || undefined,
      });
      setLogs(res.logs);
      if (res.retentionDays) setRetentionDays(res.retentionDays);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noRoomActivity', { days: retentionDays }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivity();
  }, [hotelId, actionFilter, roomNumberInput, search]);

  const formatMealValue = (meals: string[] | string | number): string => {
    if (!Array.isArray(meals)) return String(meals);
    return meals.map((m) => shiftLabel(m as ShiftId)).join(', ');
  };

  const formatBuffetValue = (val: string): string => {
    if (val === BuffetType.INDONESIAN || val === BuffetType.ARABIC) {
      return buffetLabel(val);
    }
    return val;
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1917] flex items-center gap-2">
              <History className="w-4 h-4 text-[#9F1239]" />
              {t('roomActivityTitle', { hotel: hotelName(hotelId) })}
            </h3>
            <p className="text-xs text-[#78716C] mt-0.5">
              {t('roomActivityDesc', { days: retentionDays })}
            </p>
          </div>
          <button
            type="button"
            onClick={loadActivity}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8CFD2] bg-white px-3 py-1.5 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t('refresh')}
          </button>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-[#F5E6E8]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9F1239] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('roomActivitySearchPlaceholder')}
                className="w-full rounded-lg border border-[#E8CFD2] bg-[#FFF8F8] ps-9 pe-3 py-2 text-xs text-[#1C1917] focus:border-[#A31D2B] focus:bg-white focus:outline-none"
              />
            </div>

            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              aria-label={t('roomActivityRoomFilterPlaceholder')}
              value={roomNumberInput}
              onChange={(e) => setRoomNumberInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder={t('roomActivityRoomFilterPlaceholder')}
              className="rounded-lg border border-[#E8CFD2] bg-[#FFF8F8] px-3 py-2 text-xs font-mono text-[#1C1917] focus:border-[#A31D2B] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('allRoomActions')}>
            <button
              type="button"
              onClick={() => setActionFilter('ALL')}
              className={`px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors ${
                actionFilter === 'ALL'
                  ? 'border-[#9F1239] bg-[#9F1239] text-white'
                  : 'border-[#E8CFD2] bg-white text-[#7F1426] hover:bg-[#FFF1F2]'
              }`}
            >
              {t('allRoomActions')}
            </button>
            {ROOM_ACTION_FILTER_OPTIONS.map((act) => (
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
      </div>

      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingRoomActivity')}</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">
            {t('noRoomActivity', { days: retentionDays })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap text-start">{t('dateAndTimeGmt3')}</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap text-start">{t('staffUser')}</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap text-start">{t('action')}</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap text-start">{t('room')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('enteredDetailsAudit')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {logs.map((log) => {
                  const snap = log.snapshot;
                  const isDelete =
                    log.action === AuditAction.DELETE_PRINT_RECORD || log.action === AuditAction.CHECK_OUT;
                  const isEdit = log.action === AuditAction.EDIT_BARCODE;
                  return (
                    <tr
                      key={log.id}
                      className={`align-top transition-colors ${
                        isDelete
                          ? 'bg-[#FEF2F2]/65 hover:bg-[#FEE2E2]/75'
                          : isEdit
                          ? 'bg-[#FFFBEB]/65 hover:bg-[#FEF3C7]/70'
                          : 'bg-white hover:bg-[#FFF1F2]/60'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-[#334155] whitespace-nowrap" dir="ltr">
                        {formatDdMmYy(log.gmt3Date)} {log.gmt3Time}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-[#0F172A]" dir="ltr">{log.actorUsername}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {log.actorName} ({roleLabel(log.actorRole)})
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            isDelete ? 'text-[#B91C1C]' : isEdit ? 'text-[#92400E]' : 'text-[#065F46]'
                          }`}
                        >
                          {auditActionLabel(log.action)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#0F172A] whitespace-nowrap" dir="ltr">
                        {log.target}
                      </td>
                      <td className="py-3 px-4 text-[#334155] space-y-1.5 min-w-[300px]">
                        <p className="leading-relaxed">{log.details}</p>
                        {snap && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 pt-1.5 border-t border-[#F1F5F9] text-[11px] text-[#475569]">
                            {snap.paxCount !== undefined && (
                              <span>
                                <strong className="text-[#0F172A]">{t('pax')}:</strong> {String(snap.paxCount)}
                              </span>
                            )}
                            {snap.buffetType !== undefined && (
                              <span>
                                <strong className="text-[#0F172A]">{t('buffet')}:</strong> {formatBuffetValue(String(snap.buffetType))}
                              </span>
                            )}
                            {snap.nationality !== undefined && (
                              <span>
                                <strong className="text-[#0F172A]">{t('nationality')}:</strong> {nationalityLabel(String(snap.nationality))}
                              </span>
                            )}
                            {snap.checkInDate !== undefined && (
                              <span>
                                <strong className="text-[#0F172A]">{t('snapIn')}:</strong>{' '}
                                <span className="font-mono" dir="ltr">
                                  {/^\d{4}-\d{2}-\d{2}$/.test(String(snap.checkInDate))
                                    ? formatDdMmYy(String(snap.checkInDate))
                                    : String(snap.checkInDate)}
                                </span>
                              </span>
                            )}
                            {snap.checkOutDate !== undefined && (
                              <span>
                                <strong className="text-[#0F172A]">{t('snapOut')}:</strong>{' '}
                                <span className="font-mono" dir="ltr">
                                  {/^\d{4}-\d{2}-\d{2}$/.test(String(snap.checkOutDate))
                                    ? formatDdMmYy(String(snap.checkOutDate))
                                    : String(snap.checkOutDate)}
                                </span>
                              </span>
                            )}
                            {snap.meals !== undefined && (
                              <span className="col-span-2 sm:col-span-3">
                                <strong className="text-[#0F172A]">{t('snapMeals')}:</strong> {formatMealValue(snap.meals)}
                              </span>
                            )}
                            {Array.isArray(snap.copiedTo) && snap.copiedTo.length > 0 && (
                              <span className="col-span-2 sm:col-span-3">
                                <strong className="text-[#0F172A]">{t('snapCopiedTo')}:</strong>{' '}
                                <span dir="ltr" className="font-mono">{snap.copiedTo.join(', ')}</span>
                              </span>
                            )}
                            {Array.isArray(snap.barcodes) && snap.barcodes.length > 0 && (
                              <span className="col-span-2 sm:col-span-3 break-all">
                                <strong className="text-[#0F172A]">{t('snapBarcodes')}:</strong>{' '}
                                <span dir="ltr" className="font-mono">{snap.barcodes.join(', ')}</span>
                              </span>
                            )}
                            {Array.isArray(snap.deletedBarcodes) && snap.deletedBarcodes.length > 0 && (
                              <span className="col-span-2 sm:col-span-3 break-all text-[#B91C1C]">
                                <strong>{t('snapRemoved')}:</strong>{' '}
                                <span dir="ltr" className="font-mono">{snap.deletedBarcodes.join(', ')}</span>
                              </span>
                            )}
                          </div>
                        )}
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
