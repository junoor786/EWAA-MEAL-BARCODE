import { useEffect, useMemo, useState } from 'react';
import { BedDouble, Printer, QrCode, Search, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDdMmYy, getGuestAllowedShifts, HOTEL_LIST } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { HotelId, PrintRecord, UserPublic, UserRole } from '../lib/types';
import { PrintBarcodeModal, PrintableStickerItem } from './PrintBarcodeModal';

interface PrintCenterViewProps {
  user: UserPublic;
  initialHotelId?: HotelId;
}

export function PrintCenterView({ user, initialHotelId }: PrintCenterViewProps) {
  const { t, hotelName, hotelShortName, buffetLabel, nationalityLabel, mealSummaryLabel } = useI18n();
  const allowedHotels = useMemo(
    () => (user.role === UserRole.SUPERADMIN ? HOTEL_LIST.map((h) => h.id) : user.hotelIds),
    [user]
  );

  // Two dedicated Print Center submenus: 1) Rooms, 2) Special Barcodes
  const [activeSubmenu, setActiveSubmenu] = useState<'ROOM' | 'SPECIAL'>('ROOM');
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
        sourceType: activeSubmenu,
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
  }, [activeSubmenu, hotelFilter, printedFilter, search]);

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
            pr.sourceType === 'ROOM' && pr.roomNumber ? `${t('room')} ${pr.roomNumber}` : pr.categoryLabel,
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
          <h2 className="text-lg font-semibold text-[#0F172A]">{t('printCenterHeading')}</h2>
          <p className="text-xs text-[#64748B]">{t('printCenterSubtitle')}</p>
        </div>

        <button
          type="button"
          disabled={selectedRecords.length === 0}
          onClick={() => openBulkPrint(selectedRecords)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#065F46] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          {t('printSelectedBtn', { rec: selectedRecords.length, labels: selectedStickerCount })}
        </button>
      </div>

      {/* Two dedicated Print Center submenus: Rooms & Special Barcodes */}
      <div className="flex items-center gap-1 border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => setActiveSubmenu('ROOM')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeSubmenu === 'ROOM'
              ? 'border-[#065F46] text-[#065F46]'
              : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <BedDouble className="w-4 h-4" />
          {t('submenuRooms')}
        </button>
        <button
          type="button"
          onClick={() => setActiveSubmenu('SPECIAL')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeSubmenu === 'SPECIAL'
              ? 'border-[#065F46] text-[#065F46]'
              : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <QrCode className="w-4 h-4" />
          {t('submenuSpecial')}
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

      {/* Filter & Bulk Selection Toolbar */}
      <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 space-y-3">
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${allowedHotels.length > 1 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-3`}>
          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={activeSubmenu === 'ROOM' ? t('searchPrintRooms') : t('searchPrintSpecial')}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white ps-9 pe-3 py-2 text-xs text-[#0F172A]"
            />
          </div>

          {allowedHotels.length > 1 && (
            <select
              aria-label="Filter print records by hotel"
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

          <select
            aria-label="Filter print records by status"
            value={printedFilter}
            onChange={(e) => setPrintedFilter(e.target.value as 'ALL' | 'UNPRINTED' | 'PRINTED')}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
          >
            <option value="ALL">{t('allPrintStatuses')}</option>
            <option value="UNPRINTED">{t('notPrinted')}</option>
            <option value="PRINTED">{t('alreadyPrinted')}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9] text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={selectAllVisible}
              className="font-medium text-[#065F46] hover:underline"
            >
              {selectedIds.size === records.length && records.length > 0
                ? t('clearSelection')
                : t('selectAll', { n: records.length })}
            </button>
            <span className="text-[#CBD5E1]">·</span>
            <button
              type="button"
              onClick={selectUnprinted}
              className="font-medium text-[#334155] hover:text-[#0F172A] hover:underline"
            >
              {t('selectUnprinted')}
            </button>
            <span className="text-[#CBD5E1]">·</span>
            <span className="text-[#64748B] tabular-nums">
              {t('selectedStickers', { n: selectedIds.size, count: selectedStickerCount })}
            </span>
          </div>
          <span className="text-[11px] text-[#64748B]">{t('sortedNewestTop')}</span>
        </div>
      </div>

      {/* Print Records Table */}
      <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">{t('loading')}</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            {activeSubmenu === 'ROOM' ? t('noRoomPrints') : t('noSpecialPrints')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                <tr>
                  <th className="py-2.5 px-4 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all visible print records"
                      checked={selectedIds.size === records.length && records.length > 0}
                      onChange={selectAllVisible}
                      className="rounded border-[#CBD5E1] text-[#065F46]"
                    />
                  </th>
                  <th className="py-2.5 px-3 font-medium text-start">
                    {activeSubmenu === 'ROOM' ? t('room') : t('specialPassCol')}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-start">{t('hotel')}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{t('buffet')} / {t('nationality')}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{t('checkIn')} (ddmmyy)</th>
                  <th className="py-2.5 px-3 font-medium text-start">{t('barcodesNewestTop')}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{t('printed')}</th>
                  <th className="py-2.5 px-3 font-medium text-start">{t('createdGmt3')}</th>
                  <th className="py-2.5 px-4 font-medium text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {records.map((pr, idx) => {
                  const checked = selectedIds.has(pr.id);
                  return (
                    <tr
                      key={pr.id}
                      className={
                        checked
                          ? 'bg-[#ECFDF5]/60'
                          : idx === 0 && pr.printCount === 0
                          ? 'bg-[#F8FAFC]/80 hover:bg-[#F1F5F9]'
                          : 'hover:bg-[#F8FAFC]'
                      }
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Select ${pr.categoryLabel}`}
                          checked={checked}
                          onChange={() => toggleSelect(pr.id)}
                          className="rounded border-[#CBD5E1] text-[#065F46]"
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
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#065F46] hover:underline"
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
          heading={`${t('printCenterHeading')} · ${t('printNLabelsPlural', { n: previewItems.length })}`}
        />
      )}
    </div>
  );
}
