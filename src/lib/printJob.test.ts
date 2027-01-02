import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPrintableStickersHtml, escapeHtml } from './printJob.ts';
import { BuffetType, HotelId, ShiftId } from './types.ts';

test('escapeHtml neutralizes HTML injection characters', () => {
  assert.equal(
    escapeHtml('<script>"a"&\'b\'</script>'),
    '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;'
  );
});

test('buildPrintableStickersHtml builds exact 75mm x 50mm standalone auto-print document with nonce', () => {
  const html = buildPrintableStickersHtml(
    [
      {
        id: '1',
        hotelId: HotelId.ROYAL_MAJESTIC,
        categoryLabel: 'Room 804',
        guestNumber: 1,
        totalGuests: 2,
        nationality: 'Indonesian',
        buffetType: BuffetType.INDONESIAN,
        checkInDate: '2026-12-27',
        allowedShifts: [ShiftId.LUNCH],
        barcodeSerial: '804-1-301226',
      },
      {
        id: '2',
        hotelId: HotelId.ROYAL_MAJESTIC,
        categoryLabel: 'Room 804',
        guestNumber: 2,
        totalGuests: 2,
        nationality: 'Indonesian <VIP>',
        buffetType: BuffetType.ARABIC,
        checkInDate: '2026-12-27',
        allowedShifts: [ShiftId.DINNER],
        barcodeSerial: '804-2-301226',
      },
    ],
    { title: 'Room 804 Labels', nonce: 'testNonce123', autoPrint: true }
  );

  assert.match(html, /@page\s*\{\s*size:\s*75mm 50mm;\s*margin:\s*0;\s*\}/);
  assert.equal((html.match(/<section class="sticker"/g) || []).length, 2);
  assert.equal((html.match(/<svg /g) || []).length, 2);
  assert.ok(html.includes('nonce="testNonce123"'));
  assert.ok(html.includes('window.print()'));
  assert.ok(html.includes('804-1-301226'));
  assert.ok(html.includes('804-2-301226'));
  assert.ok(html.includes('271226'));
  assert.ok(html.includes('Meal Eligible:</span><span class="v">Lunch</span>'));
  assert.ok(html.includes('Meal Eligible:</span><span class="v">Dinner</span>'));
  assert.ok(html.includes('Indonesian &lt;VIP&gt;'));
  assert.ok(!html.includes('<VIP>'));
  assert.ok(!html.includes('EWAA Dining Pass'));
});

test('buildPrintableStickersHtml always renders English LTR even when lang is ar and supports Iftar/Suhoor', () => {
  const html = buildPrintableStickersHtml(
    [
      {
        id: 'en-ramadan-1',
        hotelId: HotelId.ROYAL_MAJESTIC,
        categoryLabel: 'Room 804',
        guestNumber: 1,
        totalGuests: 2,
        nationality: 'Indonesian',
        buffetType: BuffetType.INDONESIAN,
        checkInDate: '2026-12-27',
        allowedShifts: [ShiftId.IFTAR, ShiftId.SUHOOR],
        barcodeSerial: '804-1-301226',
      },
    ],
    { nonce: 'enNonce', autoPrint: false, lang: 'ar' }
  );

  assert.ok(html.includes('<html lang="en" dir="ltr">'));
  assert.ok(html.includes('Royal Majestic Hotel'));
  assert.ok(html.includes('Indonesian'));
  assert.ok(html.includes('Iftar / Suhoor'));
  assert.ok(html.includes('dir="ltr"'));
  assert.ok(!html.includes('dir="rtl"'));
  assert.ok(!html.includes('فندق رويال ماجستيك'));
  assert.ok(html.includes('804-1-301226'));
  assert.ok(html.includes('271226'));
  assert.ok(html.includes('Print 1 Label'));
  assert.ok(html.includes('Close'));
});
