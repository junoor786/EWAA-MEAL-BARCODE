import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDdMmYy, formatGmt3FullClock, getShiftLabel } from './hotel';
import {
  DailyGuestSummaryPayload,
  EligibleGuestsReportPayload,
  MealSelectionFilter,
  ShiftId,
} from './types';

function mealSelectionLabel(meal: MealSelectionFilter): string {
  if (meal === 'ALL') return 'All Meals (Breakfast, Lunch, Dinner, Iftar & Suhoor)';
  return `${getShiftLabel(meal)} Only`;
}

export function downloadEligibleGuestsPdf(
  payload: EligibleGuestsReportPayload,
  options: { hotelLabel: string; buffetLabel: string; sourceLabel: string; clockMs: number }
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(159, 18, 57);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('EWAA Hotels — Eligible Guests Report', 14, 11);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${options.hotelLabel}  |  Date: ${formatDdMmYy(payload.reportDate)}  |  Meals: ${mealSelectionLabel(payload.mealFilter)}  |  Generated: ${formatGmt3FullClock(options.clockMs)}`,
    14,
    18
  );

  // Filter & Summary Strip
  doc.setTextColor(15, 23, 42);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 29, pageWidth - 28, 16, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 29, pageWidth - 28, 16, 2, 2, 'S');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Eligible Guests: ${payload.summary.totalEligibleGuests}`, 19, 36);
  doc.text(`Rooms: ${payload.summary.roomCount} (${payload.summary.roomGuests} pax)`, 72, 36);
  doc.text(`Special Passes: ${payload.summary.specialCount} (${payload.summary.specialGuests} pax)`, 125, 36);
  doc.text(`Indonesian: ${payload.summary.indonesianGuests}`, 195, 36);
  doc.text(`Arabic: ${payload.summary.arabicGuests}`, 238, 36);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Buffet Filter: ${options.buffetLabel}   ·   Source: ${options.sourceLabel}   ·   Shift Totals — B: ${payload.summary.breakfastGuests}   L: ${payload.summary.lunchGuests}   D: ${payload.summary.dinnerGuests}   Iftar: ${payload.summary.iftarGuests}   Suhoor: ${payload.summary.suhoorGuests}`,
    19,
    42
  );

  const head = [
    ['#', 'Hotel', 'Room / Pass', 'Type', 'Buffet', 'Nationality', 'Pax', 'Check-In', 'Check-Out', 'Eligible Meals', 'Barcodes'],
  ];
  const body = payload.rows.map((r, idx) => [
    String(idx + 1),
    r.hotelName.replace(' Hotel', ''),
    r.label,
    r.sourceType === 'ROOM' ? 'Room' : 'Special',
    r.buffetType,
    r.nationality,
    String(r.paxCount),
    formatDdMmYy(r.checkInDate),
    formatDdMmYy(r.checkOutDate),
    r.mealSummary ?? r.allowedShifts.map((s: ShiftId) => getShiftLabel(s)).join(', '),
    r.barcodes.join(', '),
  ]);

  autoTable(doc, {
    startY: 50,
    head,
    body,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 26 },
      2: { cellWidth: 28, fontStyle: 'bold' },
      3: { cellWidth: 15 },
      4: { cellWidth: 19 },
      5: { cellWidth: 24 },
      6: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 17, halign: 'center' },
      8: { cellWidth: 17, halign: 'center' },
      9: { cellWidth: 38 },
      10: { cellWidth: 'auto' },
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}  ·  EWAA Barcode Program (GMT+3:00)`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 6,
        { align: 'right' }
      );
    },
  });

  const mealSlug = payload.mealFilter === 'ALL' ? 'all-meals' : payload.mealFilter.toLowerCase();
  doc.save(`ewaa-eligible-guests-${formatDdMmYy(payload.reportDate)}-${mealSlug}.pdf`);
}

export function downloadDailyGuestSummaryPdf(
  payload: DailyGuestSummaryPayload,
  options: { hotelLabel: string; clockMs: number }
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(159, 18, 57);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('EWAA Hotels — Daily Guest Summary Report', 14, 11);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${options.hotelLabel}  |  Period: ${formatDdMmYy(payload.startDate)} to ${formatDdMmYy(payload.endDate)} (${payload.totals.totalDays} days)  |  Generated: ${formatGmt3FullClock(options.clockMs)}`,
    14,
    18
  );

  doc.setTextColor(15, 23, 42);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 29, pageWidth - 28, 13, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 29, pageWidth - 28, 13, 2, 2, 'S');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Eligible Guest-Days: ${payload.totals.sumEligibleGuestDays}`, 19, 37);
  doc.text(`Total Meal Slots: ${payload.totals.sumMealSlotsEligible}`, 82, 37);
  doc.text(`Total Served: ${payload.totals.sumServed}`, 132, 37);
  doc.text(`Remaining: ${payload.totals.sumRemaining}`, 176, 37);
  doc.text(`Rejected / Dup: ${payload.totals.sumRejected} / ${payload.totals.sumDuplicates}`, 218, 37);

  const head = [
    [
      'Date',
      'Rooms',
      'Room Pax',
      'Special',
      'Eligible',
      'Indo',
      'Arabic',
      'Breakf (S/E)',
      'Lunch (S/E)',
      'Dinner (S/E)',
      'Iftar (S/E)',
      'Suhoor (S/E)',
      'Served',
      'Rem',
      'Rej/Dup',
    ],
  ];

  const body = payload.days.map((d) => [
    formatDdMmYy(d.date),
    String(d.activeRoomsCount),
    String(d.roomGuests),
    String(d.specialGuests),
    String(d.totalEligibleGuests),
    String(d.indonesianEligible),
    String(d.arabicEligible),
    `${d.breakfastServed}/${d.breakfastEligible}`,
    `${d.lunchServed}/${d.lunchEligible}`,
    `${d.dinnerServed}/${d.dinnerEligible}`,
    `${d.iftarServed}/${d.iftarEligible}`,
    `${d.suhoorServed}/${d.suhoorEligible}`,
    String(d.totalServed),
    String(d.totalRemaining),
    `${d.rejectedScans}/${d.duplicateScans}`,
  ]);

  const foot = [
    [
      `TOTAL (${payload.totals.totalDays}d)`,
      '—',
      String(payload.totals.sumRoomGuestDays),
      String(payload.totals.sumSpecialGuestDays),
      String(payload.totals.sumEligibleGuestDays),
      String(payload.totals.sumIndonesianEligible),
      String(payload.totals.sumArabicEligible),
      `${payload.totals.sumBreakfastServed}/${payload.totals.sumBreakfastEligible}`,
      `${payload.totals.sumLunchServed}/${payload.totals.sumLunchEligible}`,
      `${payload.totals.sumDinnerServed}/${payload.totals.sumDinnerEligible}`,
      `${payload.totals.sumIftarServed}/${payload.totals.sumIftarEligible}`,
      `${payload.totals.sumSuhoorServed}/${payload.totals.sumSuhoorEligible}`,
      String(payload.totals.sumServed),
      String(payload.totals.sumRemaining),
      `${payload.totals.sumRejected}/${payload.totals.sumDuplicates}`,
    ],
  ];

  autoTable(doc, {
    startY: 47,
    head,
    body,
    foot,
    theme: 'grid',
    styles: {
      fontSize: 6.8,
      cellPadding: 1.9,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      halign: 'right',
    },
    headStyles: {
      fillColor: [136, 19, 55],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [255, 228, 230],
      textColor: [136, 19, 55],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 28 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}  ·  EWAA Barcode Program (GMT+3:00)`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 6,
        { align: 'right' }
      );
    },
  });

  doc.save(`ewaa-daily-guest-summary-${formatDdMmYy(payload.startDate)}-to-${formatDdMmYy(payload.endDate)}.pdf`);
}
