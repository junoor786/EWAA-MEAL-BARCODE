import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { api } from '../lib/api';
import { BarcodeSvg } from './BarcodeSvg';
import { formatDdMmYy } from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import { BuffetType, HotelId, ShiftId } from '../lib/types';

export interface PrintableStickerItem {
  id: string;
  hotelId: HotelId;
  categoryLabel: string; // e.g. "Room 101" or "Outside Guest"
  reservationCode?: string;
  guestNumber: number;
  totalGuests: number;
  nationality: string;
  buffetType: BuffetType;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate?: string; // YYYY-MM-DD (encoded inside barcode serial only, not printed as text)
  allowedShifts: ShiftId[];
  barcodeSerial: string;
}

interface PrintBarcodeModalProps {
  items: PrintableStickerItem[];
  onClose: () => void;
  onPrinted?: () => void | Promise<void>;
  heading?: string;
}

function Sticker75x50({ item, showPreviewBorder = false }: { item: PrintableStickerItem; showPreviewBorder?: boolean }) {
  const { isRtl, t, hotelName, shiftLabel, buffetLabel, nationalityLabel } = useI18n();
  const mealEligible = item.allowedShifts.map((s) => shiftLabel(s)).join(' / ');
  const checkInDisplay = formatDdMmYy(item.checkInDate);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`label-75x50 bg-white text-[#0F172A] flex flex-col justify-between p-[2.8mm] ${
        showPreviewBorder ? 'border border-[#94A3B8] rounded shadow-xs' : ''
      }`}
    >
      {/* Top: Hotel Name strictly above barcode */}
      <div className="text-center border-b border-[#0F172A] pb-[1.2mm]">
        <p className="text-[9pt] font-bold tracking-wide leading-none uppercase">
          {hotelName(item.hotelId)}
        </p>
        <p className="text-[6.4pt] text-[#334155] leading-tight mt-[0.7mm]">
          {item.categoryLabel} · {t('guest')} {item.guestNumber}/{item.totalGuests}
        </p>
      </div>

      {/* Center: Vector Code 128B Barcode + Exact Serial (room-guest-ddmmyy) */}
      <div dir="ltr" className="flex flex-col items-center justify-center my-[1mm]">
        <BarcodeSvg value={item.barcodeSerial} height={46} showText={false} className="w-full" />
        <p className="mt-[0.8mm] font-mono text-[7.5pt] font-semibold tracking-wider text-[#0F172A] leading-none tabular-nums">
          {item.barcodeSerial}
        </p>
      </div>

      {/* Bottom: Buffet, Nationality, Meal Eligible, Check-In Date & Pax */}
      <div className="border-t border-[#CBD5E1] pt-[1.2mm] grid grid-cols-2 gap-x-[2mm] gap-y-[0.8mm] text-[6.4pt] leading-tight">
        <div className="flex justify-between gap-1">
          <span className="text-[#475569]">{t('buffet')}:</span>
          <span className="font-semibold truncate">{buffetLabel(item.buffetType)}</span>
        </div>
        <div className="flex justify-between gap-1">
          <span className="text-[#475569]">{t('nationality')}:</span>
          <span className="font-semibold truncate">{nationalityLabel(item.nationality)}</span>
        </div>
        <div className="col-span-2 flex justify-between gap-1">
          <span className="text-[#475569] shrink-0">{t('mealEligible')}:</span>
          <span className="font-semibold truncate">{mealEligible}</span>
        </div>
        <div className="col-span-2 flex justify-between gap-1 border-t border-dotted border-[#CBD5E1] pt-[0.6mm] tabular-nums">
          <span>
            <span className="text-[#475569]">{t('checkIn')}: </span>
            <span dir="ltr" className="font-mono font-semibold inline-block">{checkInDisplay}</span>
          </span>
          <span>
            <span className="text-[#475569]">{t('pax')}: </span>
            <span className="font-semibold">{item.totalGuests}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function PrintBarcodeModal({ items, onClose, onPrinted, heading }: PrintBarcodeModalProps) {
  const { lang, t, nationalityLabel } = useI18n();
  const [printUrl, setPrintUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(true);
  const [prepareError, setPrepareError] = useState('');
  const [openedNotice, setOpenedNotice] = useState(false);

  const labelBtnText =
    items.length === 1
      ? t('printNLabels', { n: items.length })
      : t('printNLabelsPlural', { n: items.length });

  useEffect(() => {
    document.body.classList.add('printing-modal');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.classList.remove('printing-modal');
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setPreparing(true);
    setPrepareError('');
    setPrintUrl(null);
    setOpenedNotice(false);

    api
      .createPrintJob({
        lang,
        title: heading || `${labelBtnText} (75×50mm)`,
        items: items.map((item) => ({
          id: item.id,
          hotelId: item.hotelId,
          categoryLabel: item.categoryLabel,
          guestNumber: item.guestNumber,
          totalGuests: item.totalGuests,
          nationality: nationalityLabel(item.nationality),
          buffetType: item.buffetType,
          checkInDate: item.checkInDate,
          allowedShifts: item.allowedShifts,
          barcodeSerial: item.barcodeSerial,
        })),
      })
      .then((res) => {
        if (!cancelled) {
          setPrintUrl(res.printUrl);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPrepareError(err instanceof Error ? err.message : 'Unable to prepare print job.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPreparing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [items, heading, lang, labelBtnText, nationalityLabel]);

  const trackPrinted = () => {
    setOpenedNotice(true);
    if (!onPrinted) return;
    try {
      void Promise.resolve(onPrinted()).catch(() => {});
    } catch {
      // Non-blocking audit/print-count tracking
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={heading || labelBtnText}
        className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#0F172A]">
                {heading || `${labelBtnText} (75×50mm)`}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                {t('printModalSubtitle')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {printUrl ? (
                <a
                  href={printUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackPrinted}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs transition-all whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  {labelBtnText}
                </a>
              ) : (
                <button
                  type="button"
                  disabled={preparing}
                  onClick={() => {
                    try {
                      window.focus();
                      window.print();
                      trackPrinted();
                    } catch {
                      setPrepareError('Unable to open printer dialog.');
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60 transition-all whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  {preparing ? t('preparingPrint') : labelBtnText}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={t('close')}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {prepareError && (
            <div
              role="alert"
              className="mx-6 mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              {prepareError}
            </div>
          )}

          {openedNotice && (
            <div className="mx-6 mt-4 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#065F46]">
              {t('printOpenedNotice')}
            </div>
          )}

          <div className="flex-1 overflow-y-auto bg-[#E2E8F0]/50 p-6">
            <div className="flex flex-wrap gap-5 justify-center">
              {items.map((item) => (
                <Sticker75x50 key={item.id} item={item} showPreviewBorder />
              ))}
            </div>
          </div>
        </div>
      </div>

      {createPortal(
        <div className="print-portal bg-white">
          {items.map((item) => (
            <Sticker75x50 key={item.id} item={item} />
          ))}
        </div>,
        document.body
      )}
    </>
  );
}
