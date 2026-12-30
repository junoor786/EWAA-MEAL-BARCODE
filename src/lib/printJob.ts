import { encodeCode128B } from './barcode.ts';
import { formatDdMmYy, getHotelConfig, getShiftLabel } from './hotel.ts';
import { BuffetType, HotelId, ShiftId } from './types.ts';

export interface PrintableStickerData {
  id: string;
  hotelId: HotelId;
  categoryLabel: string;
  guestNumber: number;
  totalGuests: number;
  nationality: string;
  buffetType: BuffetType;
  checkInDate: string; // YYYY-MM-DD
  allowedShifts: ShiftId[];
  barcodeSerial: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildBarcodeSvgMarkup(value: string, height = 46): string {
  const encoded = encodeCode128B(value, 10);
  const bars = encoded.bars
    .map((bar) => `<rect x="${bar.x}" y="0" width="${bar.width}" height="${height}" fill="#0F172A" />`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Barcode ${escapeHtml(
    encoded.text
  )}" viewBox="0 0 ${encoded.totalModules} ${height}" preserveAspectRatio="none" class="barcode-svg"><rect x="0" y="0" width="${
    encoded.totalModules
  }" height="${height}" fill="#FFFFFF" />${bars}</svg>`;
}

const STICKER_HOTEL_AR: Record<HotelId, string> = {
  [HotelId.ROYAL_MAJESTIC]: 'فندق رويال ماجستيك',
  [HotelId.AL_MANARA]: 'فندق المنارة',
};

const STICKER_SHIFT_AR: Record<ShiftId, string> = {
  [ShiftId.BREAKFAST]: 'الإفطار',
  [ShiftId.LUNCH]: 'الغداء',
  [ShiftId.DINNER]: 'العشاء',
};

const STICKER_BUFFET_AR: Record<BuffetType, string> = {
  [BuffetType.INDONESIAN]: 'إندونيسي',
  [BuffetType.ARABIC]: 'عربي',
};

/**
 * Generates a standalone, unsandboxed HTML5 print page sized strictly to 75mm × 50mm per label.
 * Supports both English (LTR) and Arabic (RTL) while keeping barcode serials & ddmmyy dates LTR.
 */
export function buildPrintableStickersHtml(
  items: PrintableStickerData[],
  options: { title?: string; nonce?: string; autoPrint?: boolean; lang?: 'en' | 'ar' } = {}
): string {
  const isAr = options.lang === 'ar';
  const title =
    options.title ||
    (isAr
      ? `ملصقات باركود إيواء (${items.length} × 75×50 مم)`
      : `EWAA Barcode Labels (${items.length} x 75x50mm)`);
  const autoPrint = options.autoPrint !== false;
  const nonceAttr = options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : '';

  const labels = isAr
    ? {
        guest: 'ضيف',
        buffet: 'البوفيه',
        nationality: 'الجنسية',
        mealEligible: 'الوجبات المستحقة',
        checkIn: 'تاريخ الدخول',
        pax: 'الأشخاص',
        toolbarSub: 'مقاس الملصق 75×50 مم · اختر الطابعة واجعل المقياس 100% والهوامش بدون',
        printBtn: items.length === 1 ? 'طباعة ملصق واحد' : `طباعة ${items.length} ملصقات`,
        closeBtn: 'إغلاق',
      }
    : {
        guest: 'Guest',
        buffet: 'Buffet',
        nationality: 'Nationality',
        mealEligible: 'Meal Eligible',
        checkIn: 'Check-In',
        pax: 'Pax',
        toolbarSub:
          'Exact 75mm × 50mm sticker layout · Select your printer in the dialog box (Scale: 100% / Margins: None)',
        printBtn: `Print ${items.length} Label${items.length === 1 ? '' : 's'}`,
        closeBtn: 'Close',
      };

  const stickersHtml = items
    .map((item) => {
      const hotel = getHotelConfig(item.hotelId);
      const hotelDisplay = isAr ? STICKER_HOTEL_AR[item.hotelId] ?? hotel.name : hotel.name;
      const mealEligible = item.allowedShifts
        .map((s) => (isAr ? STICKER_SHIFT_AR[s] ?? getShiftLabel(s) : getShiftLabel(s)))
        .join(' / ');
      const buffetDisplay = isAr ? STICKER_BUFFET_AR[item.buffetType] ?? item.buffetType : item.buffetType;
      const checkInDisplay = formatDdMmYy(item.checkInDate);
      const svgMarkup = buildBarcodeSvgMarkup(item.barcodeSerial, 46);

      return `<section class="sticker" dir="${isAr ? 'rtl' : 'ltr'}" aria-label="${escapeHtml(item.categoryLabel)} ${labels.guest} ${item.guestNumber}">
  <div class="top">
    <p class="hotel">${escapeHtml(hotelDisplay)}</p>
    <p class="sub">${escapeHtml(item.categoryLabel)} &middot; ${labels.guest} ${item.guestNumber}/${item.totalGuests}</p>
  </div>
  <div class="barcode-wrap" dir="ltr">
    ${svgMarkup}
    <p class="serial">${escapeHtml(item.barcodeSerial)}</p>
  </div>
  <div class="meta">
    <div class="row"><span class="k">${labels.buffet}:</span><span class="v">${escapeHtml(buffetDisplay)}</span></div>
    <div class="row"><span class="k">${labels.nationality}:</span><span class="v">${escapeHtml(item.nationality)}</span></div>
    <div class="row full"><span class="k">${labels.mealEligible}:</span><span class="v">${escapeHtml(mealEligible)}</span></div>
    <div class="footer">
      <span><span class="k">${labels.checkIn}: </span><span class="mono v" dir="ltr" style="display:inline-block">${escapeHtml(checkInDisplay)}</span></span>
      <span><span class="k">${labels.pax}: </span><span class="v">${item.totalGuests}</span></span>
    </div>
  </div>
</section>`;
    })
    .join('\n');

  const scriptBody = `${
    autoPrint
      ? `window.addEventListener('load', function () {
  window.setTimeout(function () {
    try { window.focus(); window.print(); } catch (e) {}
  }, 180);
});`
      : ''
  }
var printBtn = document.getElementById('btn-print-now');
if (printBtn) {
  printBtn.addEventListener('click', function () {
    try { window.focus(); window.print(); } catch (e) {}
  });
}
var closeBtn = document.getElementById('btn-close-tab');
if (closeBtn) {
  closeBtn.addEventListener('click', function () {
    window.close();
  });
}`;

  return `<!doctype html>
<html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  @page {
    size: 75mm 50mm;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html, body {
    margin: 0;
    padding: 0;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    color: #0F172A;
    background: #F1F5F9;
  }
  p {
    margin: 0;
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 20px;
    background: #FFFFFF;
    border-bottom: 1px solid #E2E8F0;
  }
  .toolbar-title {
    font-size: 14px;
    font-weight: 700;
    color: #0F172A;
  }
  .toolbar-sub {
    font-size: 12px;
    color: #64748B;
    margin-top: 2px;
  }
  .toolbar-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .btn {
    appearance: none;
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    color: #0F172A;
    border-radius: 8px;
    padding: 8px 14px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-primary {
    border-color: #9F1239;
    background: #9F1239;
    color: #FFFFFF;
  }
  .btn-primary:hover {
    background: #881337;
  }
  .btn:hover {
    opacity: 0.94;
  }
  .sheet {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 16px;
    padding: 24px;
  }
  .sticker {
    width: 75mm;
    height: 50mm;
    padding: 2.8mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    background: #FFFFFF;
    border: 1px solid #CBD5E1;
    border-radius: 4px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  }
  .top {
    text-align: center;
    border-bottom: 1px solid #0F172A;
    padding-bottom: 1.2mm;
  }
  .hotel {
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 1;
    text-transform: uppercase;
  }
  .sub {
    font-size: 6.4pt;
    color: #334155;
    line-height: 1.2;
    margin-top: 0.7mm;
  }
  .barcode-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    margin: 1mm 0;
  }
  .barcode-svg {
    width: 100%;
    height: 46px;
    display: block;
  }
  .serial {
    margin-top: 0.8mm;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 7.5pt;
    font-weight: 600;
    letter-spacing: 0.06em;
    line-height: 1;
    color: #0F172A;
    font-variant-numeric: tabular-nums;
  }
  .meta {
    border-top: 1px solid #CBD5E1;
    padding-top: 1.2mm;
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 2mm;
    row-gap: 0.8mm;
    font-size: 6.4pt;
    line-height: 1.2;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 4px;
    min-width: 0;
  }
  .row.full {
    grid-column: 1 / -1;
  }
  .k {
    color: #475569;
    flex-shrink: 0;
  }
  .v {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-variant-numeric: tabular-nums;
  }
  .footer {
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
    gap: 4px;
    border-top: 1px dotted #CBD5E1;
    padding-top: 0.6mm;
    font-variant-numeric: tabular-nums;
  }
  @media print {
    html, body {
      width: 75mm !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #FFFFFF !important;
    }
    .no-print {
      display: none !important;
    }
    .sheet {
      display: block !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .sticker {
      width: 75mm !important;
      height: 50mm !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      margin: 0 !important;
      page-break-after: always;
      break-after: page;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sticker:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  }
</style>
</head>
<body>
<header class="toolbar no-print">
  <div>
    <div class="toolbar-title">${escapeHtml(title)}</div>
    <div class="toolbar-sub">${escapeHtml(labels.toolbarSub)}</div>
  </div>
  <div class="toolbar-actions">
    <button type="button" id="btn-print-now" class="btn btn-primary">${escapeHtml(labels.printBtn)}</button>
    <button type="button" id="btn-close-tab" class="btn">${escapeHtml(labels.closeBtn)}</button>
  </div>
</header>
<main class="sheet">
${stickersHtml}
</main>
<script${nonceAttr}>
${scriptBody}
</script>
</body>
</html>`;
}
