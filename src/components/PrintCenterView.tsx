import { useEffect, useMemo, useState } from 'react';
import { Printer, Search, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDdMmYy, getGuestAllowedShifts, HOTEL_LIST } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { BuffetType, HotelId, PrintRecord, UserPublic, UserRole } from '../lib/types';
import { PrintBarcodeModal, PrintableStickerItem } from './PrintBarcodeModal';

interface PrintCenterViewProps {
  user: UserPublic;
  sourceType: 'ROOM' | 'SPECIAL';
  initialHotelId?: HotelId;
}

export function PrintCenterView({ user, sourceType, initialHotelId }: PrintCenterViewProps) {
  const { t, hotelShortName, buffetLabel, nationalityLabel, mealSummaryLabel } = useI18n();
  const allowedHotels = useMemo(
    () => (user.role === UserRole.SUPERADMIN ? HOTEL_LIST.map((h) => h.id) : user.hotelIds),
    [user]
  );

  const [hotelFilter, setHotelFilter] = useState<'ALL' | HotelId>(
    allowedHotels.length === 1
      ? allowedHotels[0]
      : initialHotelId && allowedHotels.includes(initialHotelId)
      ? initialHotelId
      : 'ALL'
  );
  const [printedFilter, setPrintedFilter] = useState<'ALL' | 'UNPRINTED' | 'PRINTED'>('ALL');
  const [search, setSearch] = useState('');

  const [records, setRecords] = useState<PrintRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [previewItems, setPreviewItems] = useState<PrintableStickerItem[] | null>(null);
  const [previewIds, setPreviewIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<PrintRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadRecords = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getPrintRecords({
        hotelId: hotelFilter,
        sourceType,
        printed: printedFilter,
        search,
      });
      // Always display newly generated barcodes above and older ones below
      const sorted = res.records
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      setRecords(sorted);
      setSelectedIds((prev) => {
        const valid = new Set(sorted.map((r) => r.id));
        const next = new Set<string>();
        prev.forEach((id) => {
          if (valid.has(id)) next.add(id);
        });
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load print records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedIds(new Set());
    loadRecords();
  }, [sourceType, hotelFilter, printedFilter, search]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    if (selectedIds.size === records.length && records.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(records.map((r) => r.id)));
    }
  };

  const selectUnprinted = () => {
    setSelectedIds(new Set(records.filter((r) => r.printCount === 0).map((r) => r.id)));
  };

  const recordsToStickers = (list: PrintRecord[]): PrintableStickerItem[] => {
    const out: PrintableStickerItem[] = [];
    for (const pr of list) {
      for (const b of pr.barcodes) {
        out.push({
          id: `${pr.id}-${b.guestNumber}`,
          hotelId: pr.hotelId,
          categoryLabel:
            pr.sourceType === 'ROOM' && pr.roomNumber ? `Room ${pr.roomNumber}` : pr.categoryLabel,
          guestNumber: b.guestNumber,
          totalGuests: pr.paxCount,
          nationality: pr.nationality,
          buffetType: pr.buffetType,
          checkInDate: pr.checkInDate,
          checkOutDate: pr.checkOutDate,
          allowedShifts: getGuestAllowedShifts(b, pr.allowedShifts),
          barcodeSerial: b.serial,
        });
      }
    }
    return out;
  };

  const openBulkPrint = (targetRecords: PrintRecord[]) => {
    if (targetRecords.length === 0) return;
    setPreviewIds(targetRecords.map((r) => r.id));
    setPreviewItems(recordsToStickers(targetRecords));
  };

  const handleMarkPrinted = async () => {
    if (previewIds.length === 0) return;
    try {
      const res = await api.markPrintRecordsPrinted(previewIds);
      const updatedMap = new Map(res.records.map((r) => [r.id, r]));
      setRecords((prev) => prev.map((r) => updatedMap.get(r.id) ?? r));
      setFeedback(`Marked ${res.records.length} record(s) as printed.`);
      setTimeout(() => setFeedback(''), 3500);
    } catch {
      // Allow print flow even if tracking request hiccups
    }
  };

  const handleDeleteRecord = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setError('');
    try {
      const res = await api.deletePrintRecord(confirmDelete.id);
      setRecords((prev) => prev.filter((r) => r.id !== confirmDelete.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(confirmDelete.id);
        return next;
      });
      setFeedback(res.message || 'Print record deleted and room reset to empty.');
      setConfirmDelete(null);
      setTimeout(() => setFeedback(''), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete print record.');
    } finally {
      setDeleting(false);
    }
  };

  const selectedRecords = records.filter((r) => selectedIds.has(r.id));
  const selectedStickerCount = selectedRecords.reduce((sum, r) => sum + r.barcodes.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white drop-shadow-xs">
            {sourceType === 'ROOM' ? t('printCenterHeading') : t('printSpecialPageHeading')}
          </h2>
          <p className="text-xs text-rose-100/85">
            {sourceType === 'ROOM' ? t('printCenterSubtitle') : t('printSpecialPageSubtitle')}
          </p>
        </div>

        <button
          type="button"
          disabled={selectedRecords.length === 0}
          onClick={() => openBulkPrint(selectedRecords)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#B91C1C] px-4 py-2.5 text-xs font-semibold text-white ring-1 ring-white/30 shadow-lg hover:from-[#F43F5E] hover:to-[#DC2626] disabled:opacity-50 whitespace-nowrap transition-all"
        >
          <Printer className="w-4 h-4" />
          {t('printSelectedBtn', { rec: selectedRecords.length, labels: selectedStickerCount })}
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#065F46]">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Filter & Bulk Selection Toolbar (clickable buttons, no dropdowns) */}
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#9F1239] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={sourceType === 'ROOM' ? t('searchPrintRooms') : t('searchPrintSpecial')}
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

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('status')}>
            {(
              [
                { id: 'ALL', label: t('allPrintStatuses') },
                { id: 'UNPRINTED', label: t('notPrinted') },
                { id: 'PRINTED', label: t('alreadyPrinted') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPrintedFilter(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  printedFilter === opt.id ? 'bg-white text-[#881337] shadow-xs font-semibold' : 'text-[#7F1426] hover:bg-white/80'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F5E6E8] text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={selectAllVisible}
              className="font-semibold text-[#9F1239] hover:underline"
            >
              {selectedIds.size === records.length && records.length > 0
                ? t('clearSelection')
                : t('selectAll', { n: records.length })}
            </button>
            <span className="text-[#E8CFD2]">·</span>
            <button
              type="button"
              onClick={selectUnprinted}
              className="font-medium text-[#57534E] hover:text-[#1C1917] hover:underline"
            >
              {t('selectUnprinted')}
            </button>
            <span className="text-[#E8CFD2]">·</span>
            <span className="text-[#78716C] tabular-nums">
              {t('selectedStickers', { n: selectedIds.size, count: selectedStickerCount })}
            </span>
          </div>
          <span className="text-[11px] text-[#78716C]">{t('sortedNewestTop')}</span>
        </div>
      </div>

      {/* Print Records Table */}
      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loading')}</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">
            {sourceType === 'ROOM' ? t('noRoomPrints') : t('noSpecialPrints')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all visible print records"
                      checked={selectedIds.size === records.length && records.length > 0}
                      onChange={selectAllVisible}
                      className="rounded border-white/60 text-[#9F1239]"
                    />
                  </th>
                  <th className="py-3 px-3 font-semibold text-start">
                    {sourceType === 'ROOM' ? t('room') : t('specialPassCol')}
                  </th>
                  <th className="py-3 px-3 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-3 px-3 font-semibold text-start">{t('buffet')} / {t('nationality')}</th>
                  <th className="py-3 px-3 font-semibold text-start">{t('checkIn')} (ddmmyy)</th>
                  <th className="py-3 px-3 font-semibold text-start">{t('barcodesNewestTop')}</th>
                  <th className="py-3 px-3 font-semibold text-start">{t('printed')}</th>
                  <th className="py-3 px-3 font-semibold text-start">{t('createdGmt3')}</th>
                  <th className="py-3 px-4 font-semibold text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {records.map((pr, idx) => {
                  const checked = selectedIds.has(pr.id);
                  const isIndoRow = pr.buffetType === BuffetType.INDONESIAN;
                  return (
                    <tr
                      key={pr.id}
                      className={`transition-colors ${
                        checked
                          ? 'bg-[#FFE4E6]/85 hover:bg-[#FECDD3]/80'
                          : isIndoRow
                          ? 'bg-[#ECFDF5]/55 hover:bg-[#D1FAE5]/65'
                          : 'bg-[#EFF6FF]/55 hover:bg-[#DBEAFE]/65'
                      } ${idx === 0 && pr.printCount === 0 ? 'font-medium' : ''}`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Select ${pr.categoryLabel}`}
                          checked={checked}
                          onChange={() => toggleSelect(pr.id)}
                          className="rounded border-[#E8CFD2] text-[#9F1239]"
                        />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[#0F172A] tabular-nums">
                          {pr.sourceType === 'ROOM' && pr.roomNumber
                            ? `${t('room')} ${pr.roomNumber}`
                            : pr.categoryLabel}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {t('paxCount', { n: pr.paxCount })} · {mealSummaryLabel(pr.barcodes, pr.allowedShifts)}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[#475569] whitespace-nowrap">
                        {hotelShortName(pr.hotelId)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="text-[#0F172A] font-medium">{buffetLabel(pr.buffetType)}</p>
                        <p className="text-[11px] text-[#64748B]">{nationalityLabel(pr.nationality)}</p>
                      </td>
                      <td dir="ltr" className="py-3 px-3 font-mono text-[11px] text-[#334155] tabular-nums whitespace-nowrap text-start">
                        {formatDdMmYy(pr.checkInDate)}
                      </td>
                      <td className="py-3 px-3">
                        <p dir="ltr" className="font-mono text-[11px] font-medium text-[#0F172A] whitespace-nowrap text-start">
                          {pr.barcodes[0]?.serial}
                        </p>
                        {pr.barcodes.length > 1 && (
                          <p className="text-[10px] text-[#64748B] tabular-nums">
                            {t('moreCount', { n: pr.barcodes.length - 1 })}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {pr.printCount > 0 ? (
                          <div>
                            <p className="font-semibold text-[#065F46] tabular-nums">
                              {t('timesPrinted', { n: pr.printCount })}
                            </p>
                            <p className="text-[10px] text-[#64748B] tabular-nums">
                              {pr.lastPrintedBy} · {pr.lastPrintedAtGmt3?.split(' ')[1] ?? pr.lastPrintedAtGmt3}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[#92400E] font-medium">{t('pending')}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="text-[#0F172A]">{pr.createdBy}</p>
                        <p dir="ltr" className="font-mono text-[10px] text-[#64748B] tabular-nums text-start">
                          {pr.createdAtGmt3}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openBulkPrint([pr])}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#9F1239] hover:underline"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            {t('print')}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete print record ${pr.categoryLabel}`}
                            onClick={() => setConfirmDelete(pr)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {t('delete')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete print record confirmation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white border border-[#E2E8F0] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-[#0F172A]">
              {t('deletePrintTitle', { label: confirmDelete.categoryLabel })}
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              {confirmDelete.sourceType === 'ROOM'
                ? `${confirmDelete.barcodes.length} · ${t('room')} ${confirmDelete.roomNumber} → ${t('empty')}`
                : `${confirmDelete.barcodes.length} · ${confirmDelete.categoryLabel}`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#334155]"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteRecord}
                className="rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-60"
              >
                {deleting ? t('deleting') : t('deleteAndReset')}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewItems && (
        <PrintBarcodeModal
          items={previewItems}
          onClose={() => setPreviewItems(null)}
          onPrinted={handleMarkPrinted}
          heading={`${sourceType === 'ROOM' ? t('printCenterHeading') : t('printSpecialPageHeading')} · ${t('printNLabelsPlural', { n: previewItems.length })}`}
        />
      )}
    </div>
  );
}
