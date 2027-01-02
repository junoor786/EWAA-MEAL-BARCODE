import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Plus, Printer, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  ALL_SHIFTS,
  COMMON_NATIONALITIES,
  formatDdMmYy,
  getGmt3DateKey,
  getGuestAllowedShifts,
  getSpecialCategoryCode,
  getSpecialCategoryLabel,
  HOTEL_LIST,
  RAMADAN_SHIFTS,
  REGULAR_SHIFTS,
} from '../lib/hotel';
import { useI18n } from '../lib/i18n';
import {
  BuffetType,
  HotelId,
  ShiftId,
  SpecialBarcodeRecord,
  SpecialCategory,
  UserPublic,
  UserRole,
} from '../lib/types';
import { DatePickerDdMmYy } from './DatePickerDdMmYy';
import { PrintBarcodeModal, PrintableStickerItem } from './PrintBarcodeModal';

interface SpecialBarcodesViewProps {
  user: UserPublic;
  initialHotelId?: HotelId;
  clockMs: number;
}

export function SpecialBarcodesView({ user, initialHotelId, clockMs }: SpecialBarcodesViewProps) {
  const { t, hotelName, hotelShortName, buffetLabel, shiftLabel, specialCategoryLabel, nationalityLabel } = useI18n();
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
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | SpecialCategory>('ALL');
  const [barcodes, setBarcodes] = useState<SpecialBarcodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [printItems, setPrintItems] = useState<PrintableStickerItem[] | null>(null);
  const [printIds, setPrintIds] = useState<string[]>([]);

  const today = getGmt3DateKey(clockMs);
  const [formHotel, setFormHotel] = useState<HotelId>(
    initialHotelId && allowedHotels.includes(initialHotelId) ? initialHotelId : allowedHotels[0]
  );
  const [category, setCategory] = useState<SpecialCategory>(SpecialCategory.OUTSIDE_GUEST);
  const [nationality, setNationality] = useState('Indonesian');
  const [customNationality, setCustomNationality] = useState('');
  const [buffetType, setBuffetType] = useState<BuffetType>(BuffetType.ARABIC);
  const [paxCount, setPaxCount] = useState(2);
  const [validFrom, setValidFrom] = useState(today);
  const [validUntil, setValidUntil] = useState(today);
  const [allowedShifts, setAllowedShifts] = useState<ShiftId[]>([...REGULAR_SHIFTS]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadBarcodes = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSpecialBarcodes({
        hotelId: hotelFilter === 'ALL' ? undefined : hotelFilter,
        category: categoryFilter === 'ALL' ? undefined : categoryFilter,
      });
      setBarcodes(res.barcodes);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noSpecialPasses'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBarcodes();
  }, [hotelFilter, categoryFilter]);

  const toggleShift = (shift: ShiftId) => {
    setAllowedShifts((prev) =>
      prev.includes(shift) ? (prev.length > 1 ? prev.filter((s) => s !== shift) : prev) : [...prev, shift]
    );
  };

  const toStickers = (b: SpecialBarcodeRecord): PrintableStickerItem[] =>
    (b.guestBarcodes ?? [{ guestNumber: 1, serial: b.barcodeSerial }]).map((g) => ({
      id: `${b.id}-g${g.guestNumber}`,
      hotelId: b.hotelId,
      categoryLabel: getSpecialCategoryLabel(b.category),
      guestNumber: g.guestNumber,
      totalGuests: b.paxCount,
      nationality: b.nationality,
      buffetType: b.buffetType,
      checkInDate: b.validFrom,
      checkOutDate: b.validUntil,
      allowedShifts: getGuestAllowedShifts(g, b.allowedShifts),
      barcodeSerial: g.serial,
    }));

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const finalNationality = (nationality === 'Other' ? customNationality : nationality).trim();
    if (!finalNationality) {
      setFormError(t('errNationalityReq'));
      return;
    }
    if (validFrom < today) {
      setFormError(t('errCheckInOld', { d: formatDdMmYy(today) }));
      return;
    }
    setSaving(true);
    try {
      const res = await api.createSpecialBarcode({
        hotelId: formHotel,
        category,
        nationality: finalNationality,
        buffetType,
        paxCount,
        validFrom,
        validUntil,
        allowedShifts,
        notes: notes.trim(),
      });
      setBarcodes((prev) => [res.barcode, ...prev]);
      setModalOpen(false);
      setCustomNationality('');
      setNotes('');
      setFeedback(
        t('msgSpecialCreated', {
          pax: res.barcode.paxCount,
          cat: specialCategoryLabel(res.barcode.category, false),
          code: getSpecialCategoryCode(res.barcode.category),
        })
      );
      setTimeout(() => setFeedback(''), 4500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('noSpecialPasses'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: SpecialBarcodeRecord) => {
    try {
      const res = await api.updateSpecialBarcode(item.id, { isActive: !item.isActive });
      setBarcodes((prev) => prev.map((b) => (b.id === item.id ? res.barcode : b)));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noSpecialPasses'));
    }
  };

  const handleDelete = async (item: SpecialBarcodeRecord) => {
    try {
      await api.deleteSpecialBarcode(item.id);
      setBarcodes((prev) => prev.filter((b) => b.id !== item.id));
      setFeedback(t('msgSpecialDeleted', { cat: specialCategoryLabel(item.category, false) }));
      setTimeout(() => setFeedback(''), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('noSpecialPasses'));
    }
  };

  const previewPrefix = getSpecialCategoryCode(category);
  const previewSerial = `${previewPrefix}-1-${formatDdMmYy(validUntil)}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white drop-shadow-xs">{t('specialTitle')}</h2>
          <p className="text-xs text-rose-100/85">{t('specialPrefixesDesc')}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setNationality('Indonesian');
            setCustomNationality('');
            setValidFrom(today);
            setValidUntil(today);
            setAllowedShifts([...REGULAR_SHIFTS]);
            setFormHotel(hotelFilter !== 'ALL' ? hotelFilter : allowedHotels[0]);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/30 shadow-lg hover:from-[#F43F5E] hover:to-[#DC2626] whitespace-nowrap transition-all"
        >
          <Plus className="w-4 h-4" />
          {t('newSpecialBtn')}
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

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: t('allCategories') },
              { id: SpecialCategory.OUTSIDE_GUEST, label: specialCategoryLabel(SpecialCategory.OUTSIDE_GUEST, true) },
              { id: SpecialCategory.GROUP_LEADER, label: specialCategoryLabel(SpecialCategory.GROUP_LEADER, true) },
              { id: SpecialCategory.PREBOOK, label: specialCategoryLabel(SpecialCategory.PREBOOK, true) },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                categoryFilter === tab.id ? 'bg-white text-[#881337] shadow-xs' : 'text-[#7F1426] hover:bg-white/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {allowedHotels.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#FDF2F3] border border-[#F3D5D8] p-1" role="group" aria-label={t('hotel')}>
            <button
              type="button"
              onClick={() => setHotelFilter('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                hotelFilter === 'ALL' ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/70'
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
                  hotelFilter === hid ? 'bg-[#9F1239] text-white' : 'text-[#7F1426] hover:bg-white/70'
                }`}
              >
                {hotelShortName(hid)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingSpecial')}</div>
        ) : barcodes.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#78716C]">{t('noSpecialPasses')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold text-start">{t('categoryCodeCol')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('hotel')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('buffetNatCol')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('pax')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('checkInDdMmYy')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('serialCol')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('status')}</th>
                  <th className="py-3 px-4 font-semibold text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {barcodes.map((b) => (
                  <tr
                    key={b.id}
                    className={`transition-colors ${
                      !b.isActive
                        ? 'bg-[#FEF2F2]/55 hover:bg-[#FEE2E2]/70'
                        : b.buffetType === BuffetType.INDONESIAN
                        ? 'bg-[#ECFDF5]/55 hover:bg-[#D1FAE5]/65'
                        : 'bg-[#EFF6FF]/55 hover:bg-[#DBEAFE]/65'
                    }`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#0F172A]">
                        {specialCategoryLabel(b.category, true)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                      {hotelShortName(b.hotelId)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-[#0F172A] font-medium">{buffetLabel(b.buffetType)}</p>
                      <p className="text-[11px] text-[#64748B]">{nationalityLabel(b.nationality)}</p>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[#334155]">{b.paxCount}</td>
                    <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-[#475569] whitespace-nowrap" dir="ltr">
                      {formatDdMmYy(b.validFrom)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-medium text-[#0F172A] whitespace-nowrap" dir="ltr">
                      {b.barcodeSerial}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`font-semibold ${b.isActive ? 'text-[#065F46]' : 'text-[#B91C1C]'}`}>
                        {b.isActive ? t('active') : t('revoked')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPrintIds(b.printRecordId ? [b.printRecordId] : []);
                            setPrintItems(toStickers(b));
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#9F1239] hover:underline"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {t('print')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(b)}
                          className="text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:underline"
                        >
                          {b.isActive ? t('revoke') : t('restore')}
                        </button>
                        <button
                          type="button"
                          aria-label={`${t('delete')} ${b.barcodeSerial}`}
                          onClick={() => handleDelete(b)}
                          className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('newSpecialBtn')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-base font-semibold text-[#0F172A]">{t('newSpecialBtn')}</h3>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <span className="block text-xs font-medium text-[#334155] mb-1.5">{t('hotel')}</span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('hotel')}>
                    {allowedHotels.map((hid) => (
                      <button
                        key={hid}
                        type="button"
                        disabled={allowedHotels.length === 1}
                        onClick={() => setFormHotel(hid)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          formHotel === hid
                            ? 'border-[#9F1239] bg-[#9F1239] text-white'
                            : 'border-[#E8CFD2] bg-white text-[#334155] hover:bg-[#FFF1F2]'
                        }`}
                      >
                        {hotelName(hid)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-xs font-medium text-[#334155] mb-1.5">{t('passCategory')}</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label={t('passCategory')}>
                    {[SpecialCategory.OUTSIDE_GUEST, SpecialCategory.GROUP_LEADER, SpecialCategory.PREBOOK].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          category === cat
                            ? 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                            : 'border-[#E8CFD2] bg-white text-[#334155] hover:bg-[#FFF1F2]'
                        }`}
                      >
                        {specialCategoryLabel(cat, true)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="sp-pax" className="block text-xs font-medium text-[#334155]">{t('guestCount')}</label>
                  <input
                    id="sp-pax"
                    type="number"
                    min={1}
                    max={200}
                    value={paxCount}
                    onChange={(e) => setPaxCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#334155] mb-1.5">{t('buffetType')}</span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('buffetType')}>
                    <button
                      type="button"
                      onClick={() => setBuffetType(BuffetType.INDONESIAN)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        buffetType === BuffetType.INDONESIAN
                          ? 'border-[#16A34A] bg-[#DCFCE7] text-[#14532D]'
                          : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {t('indonesianBuffet')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuffetType(BuffetType.ARABIC)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        buffetType === BuffetType.ARABIC
                          ? 'border-[#2563EB] bg-[#DBEAFE] text-[#1E3A8A]'
                          : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {t('arabicBuffet')}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-xs font-medium text-[#334155] mb-1.5">{t('nationality')}</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('nationality')}>
                    {COMMON_NATIONALITIES.map((nat) => (
                      <button
                        key={nat}
                        type="button"
                        onClick={() => {
                          setNationality(nat);
                          if (nat !== 'Other') setCustomNationality('');
                        }}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          nationality === nat
                            ? 'border-[#9F1239] bg-[#9F1239] text-white'
                            : 'border-[#E8CFD2] bg-white text-[#334155] hover:bg-[#FFF1F2]'
                        }`}
                      >
                        {nationalityLabel(nat)}
                      </button>
                    ))}
                  </div>
                  {nationality === 'Other' && (
                    <div className="mt-2.5">
                      <label htmlFor="sp-custom-nationality" className="block text-xs font-medium text-[#334155] mb-1">
                        {t('customNationalityLabel')}
                      </label>
                      <input
                        id="sp-custom-nationality"
                        type="text"
                        required
                        autoFocus
                        maxLength={60}
                        value={customNationality}
                        onChange={(e) => setCustomNationality(e.target.value)}
                        placeholder={t('customNationalityPlaceholder')}
                        className="w-full rounded-lg border border-[#A31D2B]/60 bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="sp-from" className="block text-xs font-medium text-[#334155]">
                    {t('startDateLabel')}
                  </label>
                  <DatePickerDdMmYy
                    id="sp-from"
                    required
                    min={today}
                    value={validFrom}
                    onChange={(val) => {
                      if (!val) return;
                      setValidFrom(val);
                      if (validUntil < val) setValidUntil(val);
                    }}
                    className="mt-1 w-full"
                  />
                </div>

                <div>
                  <label htmlFor="sp-until" className="block text-xs font-medium text-[#334155]">
                    {t('endDateBarcodeLabel', { d: formatDdMmYy(validUntil) })}
                  </label>
                  <DatePickerDdMmYy
                    id="sp-until"
                    required
                    min={validFrom || today}
                    value={validUntil}
                    onChange={(val) => {
                      if (val) setValidUntil(val);
                    }}
                    className="mt-1 w-full"
                  />
                </div>


                <div className="sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#334155]">{t('mealEligibleShifts')}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAllowedShifts([...REGULAR_SHIFTS])}
                        className="rounded-md border border-[#E8CFD2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#57534E] hover:border-[#9F1239] hover:text-[#9F1239] transition-colors"
                      >
                        {t('regularMealsPreset')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllowedShifts([...RAMADAN_SHIFTS])}
                        className="rounded-md border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7] transition-colors"
                      >
                        {t('ramadanMealsPreset')}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {ALL_SHIFTS.map((shift) => {
                      const active = allowedShifts.includes(shift);
                      const isRamadan = shift === ShiftId.IFTAR || shift === ShiftId.SUHOOR;
                      return (
                        <button
                          key={shift}
                          type="button"
                          onClick={() => toggleShift(shift)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? isRamadan
                                ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                                : 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                              : 'border-[#E8CFD2] bg-white text-[#57534E] hover:bg-[#FAF7F7]'
                          }`}
                        >
                          {shiftLabel(shift)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2 rounded-lg bg-[#FDF8F8] border border-[#E8CFD2] px-3.5 py-2.5 text-xs">
                  <span className="text-[#78716C]">{t('serialFormatPreview')} </span>
                  <span className="font-mono font-semibold text-[#1C1917] inline-block" dir="ltr">
                    {previewSerial}
                  </span>
                  <span className="text-[#78716C]"> {t('autoNumberedHint')}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-[#E8CFD2]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#E8CFD2] px-4 py-2 text-xs font-medium text-[#57534E] hover:bg-[#FFF1F2]"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60"
                >
                  {saving ? t('generating') : t('createPassBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {printItems && (
        <PrintBarcodeModal
          items={printItems}
          onClose={() => setPrintItems(null)}
          onPrinted={async () => {
            if (printIds.length > 0) await api.markPrintRecordsPrinted(printIds);
          }}
          heading={t('printSpecialHeading', { n: printItems.length })}
        />
      )}
    </div>
  );
}
