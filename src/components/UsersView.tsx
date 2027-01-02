import { FormEvent, useEffect, useState } from 'react';
import { KeyRound, Lock, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { HOTEL_LIST, isProtectedAdminUsername } from '../lib/hotel';
import {
  createFirestoreUser,
  deleteFirestoreUser,
  formatFirestoreErrorForUser,
  updateFirestoreUserActive,
  updateFirestoreUserPassword,
} from '../lib/firebase';
import { useI18n } from '../lib/i18n';
import { HotelId, UserPublic, UserRole } from '../lib/types';

interface UsersViewProps {
  currentUser: UserPublic;
  isSetupMode?: boolean;
  serverBacked?: boolean;
  firebaseConnected?: boolean;
  firebaseBusy?: boolean;
  onConnectFirebase?: () => Promise<void>;
  onSyncFromFirebase?: () => Promise<void>;
  onFirstUserCreated?: () => void;
}

export function UsersView({
  currentUser,
  isSetupMode = false,
  serverBacked = false,
  firebaseConnected = false,
  firebaseBusy = false,
  onConnectFirebase,
  onSyncFromFirebase,
  onFirstUserCreated,
}: UsersViewProps) {
  const { t, hotelName, hotelShortName, roleLabel } = useI18n();
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserPublic | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Create form state
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(isSetupMode ? UserRole.SUPERADMIN : UserRole.SCANNER);
  const [selectedHotels, setSelectedHotels] = useState<HotelId[]>(
    isSetupMode ? [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA] : [HotelId.ROYAL_MAJESTIC]
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      if (!serverBacked && firebaseConnected && onSyncFromFirebase) {
        await onSyncFromFirebase();
      }
      const res = await api.getUsers();
      setUsers(res.users);
    } catch (err) {
      setError(formatFirestoreErrorForUser(err, t('noUsers')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseConnected]);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === UserRole.SUPERADMIN) {
      setSelectedHotels([HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]);
    } else if (nextRole === UserRole.ADMIN) {
      setSelectedHotels([selectedHotels[0] ?? HotelId.ROYAL_MAJESTIC]);
    } else {
      setSelectedHotels([HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]);
    }
  };

  const toggleHotel = (hotelId: HotelId) => {
    if (role === UserRole.ADMIN) {
      setSelectedHotels([hotelId]);
      return;
    }
    setSelectedHotels((prev) =>
      prev.includes(hotelId) ? (prev.length > 1 ? prev.filter((h) => h !== hotelId) : prev) : [...prev, hotelId]
    );
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!serverBacked && !firebaseConnected) {
      setFormError(t('errFirebaseRequired'));
      return;
    }
    if (!username.trim() || !fullName.trim() || password.length < 6) {
      setFormError(t('errUserReq'));
      return;
    }
    setSaving(true);
    let createdFirestoreId: string | null = null;
    try {
      const effectiveRole = isSetupMode ? UserRole.SUPERADMIN : role;
      const effectiveHotels =
        effectiveRole === UserRole.SUPERADMIN
          ? [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]
          : selectedHotels;
      const newId = isSetupMode
        ? `user-root-${Date.now()}`
        : `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const createdAt = new Date().toISOString();

      let res;
      if (serverBacked) {
        res = await api.createUser({
          id: newId,
          username: username.trim().toLowerCase(),
          fullName: fullName.trim(),
          password,
          createdAt,
          role: effectiveRole,
          hotelIds: effectiveHotels,
        });
      } else {
        const fbRecord = await createFirestoreUser({
          id: newId,
          username: username.trim().toLowerCase(),
          fullName: fullName.trim(),
          password,
          role: effectiveRole,
          hotelIds: effectiveHotels,
          isSystemProtected: isSetupMode,
          createdAt,
        });
        createdFirestoreId = fbRecord.id;

        res = await api.createUser({
          id: fbRecord.id,
          username: fbRecord.username,
          fullName: fbRecord.fullName,
          password,
          passwordSalt: fbRecord.passwordSalt,
          createdAt: fbRecord.createdAt,
          role: effectiveRole,
          hotelIds: effectiveHotels,
        });
      }
      if (res.firstUserCreated && onFirstUserCreated) {
        onFirstUserCreated();
        return;
      }
      setUsers((prev) => [...prev, res.user]);
      setCreateOpen(false);
      setUsername('');
      setFullName('');
      setPassword('');
      setFeedback(t('msgUserCreated', { role: roleLabel(res.user.role), user: res.user.username }));
      setTimeout(() => setFeedback(''), 4000);
    } catch (err) {
      if (createdFirestoreId) {
        try {
          await deleteFirestoreUser(createdFirestoreId);
        } catch {
          // Best-effort rollback if server validation rejected the new user.
        }
      }
      setFormError(formatFirestoreErrorForUser(err, t('errUserReq')));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (target: UserPublic) => {
    if (!serverBacked && !firebaseConnected) {
      setError(t('errFirebaseRequired'));
      return;
    }
    setError('');
    try {
      const nextActive = !target.isActive;
      const res = await api.updateUser(target.id, { isActive: nextActive });
      if (!serverBacked) {
        await updateFirestoreUserActive(target.id, nextActive);
      }
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
    } catch (err) {
      setError(formatFirestoreErrorForUser(err, t('noUsers')));
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (!serverBacked && !firebaseConnected) {
      setError(t('errFirebaseRequired'));
      return;
    }
    if (newPassword.length < 6) {
      setError(t('errNewPassLen'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (serverBacked) {
        await api.updateUser(resetTarget.id, { newPassword });
      } else {
        const { salt } = await updateFirestoreUserPassword(resetTarget.id, newPassword);
        await api.updateUser(resetTarget.id, { newPassword, passwordSalt: salt });
      }
      setFeedback(t('msgPasswordUpdated', { user: resetTarget.username }));
      setResetTarget(null);
      setNewPassword('');
      setTimeout(() => setFeedback(''), 4000);
    } catch (err) {
      setError(formatFirestoreErrorForUser(err, t('errNewPassLen')));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (target: UserPublic) => {
    if (!serverBacked && !firebaseConnected) {
      setError(t('errFirebaseRequired'));
      return;
    }
    setError('');
    try {
      await api.deleteUser(target.id);
      if (!serverBacked) {
        await deleteFirestoreUser(target.id);
      }
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setFeedback(t('msgUserDeleted', { user: target.username }));
      setTimeout(() => setFeedback(''), 3500);
    } catch (err) {
      setError(formatFirestoreErrorForUser(err, t('noUsers')));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white drop-shadow-xs">{t('usersTitle')}</h2>
          <p className="text-xs text-rose-100/85">{t('usersDesc')}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            if (isSetupMode) {
              setRole(UserRole.SUPERADMIN);
              setSelectedHotels([HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]);
            }
            setCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/30 shadow-lg hover:from-[#F43F5E] hover:to-[#DC2626] whitespace-nowrap transition-all"
        >
          <Plus className="w-4 h-4" />
          {isSetupMode ? t('goToCreateAdmin') : t('createUserBtn')}
        </button>
      </div>

      {!serverBacked && !firebaseConnected && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
          <p className="font-medium">{t('firebaseUsersBanner')}</p>
          {onConnectFirebase && (
            <button
              type="button"
              disabled={firebaseBusy}
              onClick={() => {
                setError('');
                onConnectFirebase().catch((err) => {
                  setError(formatFirestoreErrorForUser(err, t('errConnectServer')));
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9F1239] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#881337] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              {firebaseBusy ? t('connectingFirebase') : t('connectFirebaseBtn')}
            </button>
          )}
        </div>
      )}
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

      <div className="rounded-2xl bg-white border border-[#E8CFD2] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#78716C]">{t('loadingAccounts')}</div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="text-base font-semibold text-[#1C1917]">{t('setupUsersEmptyTitle')}</h3>
            <p className="text-xs text-[#78716C] max-w-md mx-auto leading-relaxed">
              {t('setupUsersEmptyDesc')}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setRole(UserRole.SUPERADMIN);
                  setSelectedHotels([HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]);
                  setCreateOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2.5 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs"
              >
                <Plus className="w-4 h-4" />
                {t('goToCreateAdmin')}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-gradient-to-r from-[#881337] via-[#A31D2B] to-[#7F1D1D] text-white">
                <tr>
                  <th className="py-3 px-5 font-semibold text-start">{t('username')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('displayName')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('role')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('assignedHotels')}</th>
                  <th className="py-3 px-4 font-semibold text-start">{t('status')}</th>
                  <th className="py-3 px-5 font-semibold text-end">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5E6E8]">
                {users.map((u, idx) => {
                  const isProtected = u.isSystemProtected || isProtectedAdminUsername(u.username);
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className={idx % 2 === 0 ? 'bg-white hover:bg-[#FFF1F2]/60' : 'bg-[#FDF8F8] hover:bg-[#FFF1F2]/80'}>
                      <td className="py-3 px-5 font-mono font-semibold text-[#0F172A] whitespace-nowrap text-start" dir="ltr">
                        {u.username}
                      </td>
                      <td className="py-3 px-4 text-[#0F172A]">{u.fullName}</td>
                      <td className="py-3 px-4 font-medium text-[#334155] whitespace-nowrap">
                        {roleLabel(u.role)}
                      </td>
                      <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                        {u.role === UserRole.SUPERADMIN
                          ? `${hotelShortName(HotelId.ROYAL_MAJESTIC)} · ${hotelShortName(HotelId.AL_MANARA)}`
                          : u.hotelIds.map((hid) => hotelShortName(hid)).join(' · ')}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#065F46]">
                            <Lock className="w-3 h-3" />
                            {t('protected')}
                          </span>
                        ) : (
                          <span className={`font-semibold ${u.isActive ? 'text-[#065F46]' : 'text-[#92400E]'}`}>
                            {u.isActive ? t('active') : t('disabled')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setNewPassword('');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#334155] hover:text-[#0F172A] hover:underline"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            {t('password')}
                          </button>

                          {!isProtected && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className="text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:underline"
                            >
                              {u.isActive ? t('disable') : t('enable')}
                            </button>
                          )}

                          {!isProtected && !isSelf ? (
                            <button
                              type="button"
                              aria-label={`${t('delete')} ${u.username}`}
                              onClick={() => handleDeleteUser(u)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] hover:underline"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {t('delete')}
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8]">
                              {isProtected ? t('undeletable') : t('current')}
                            </span>
                          )}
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



      {/* Create User Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('createStaffTitle')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-base font-semibold text-[#0F172A]">
                {isSetupMode ? t('goToCreateAdmin') : t('createStaffTitle')}
              </h3>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              {formError && (
                <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="u-username" className="block text-xs font-medium text-[#334155]">
                  {t('username')}
                </label>
                <input
                  id="u-username"
                  type="text"
                  dir="ltr"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('usernamePlaceholder')}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="u-fullname" className="block text-xs font-medium text-[#334155]">
                  {t('fullName')}
                </label>
                <input
                  id="u-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('fullNamePlaceholder')}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="u-password" className="block text-xs font-medium text-[#334155]">
                  {t('password')}
                </label>
                <input
                  id="u-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('minChars')}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>

              {isSetupMode ? (
                <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs text-[#065F46]">
                  {t('setupModeRoleNote')}
                </div>
              ) : (
                <div>
                  <span className="block text-xs font-medium text-[#334155] mb-1.5">
                    {t('permissionRole')}
                  </span>
                  <div className="grid grid-cols-1 gap-2" role="group" aria-label={t('permissionRole')}>
                    {(
                      [
                        { id: UserRole.SCANNER, label: t('roleScannerDesc') },
                        { id: UserRole.ADMIN, label: t('roleAdminDesc') },
                        { id: UserRole.SUPERADMIN, label: t('roleSuperDesc') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleRoleChange(opt.id)}
                        className={`text-start rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          role === opt.id
                            ? 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                            : 'border-[#E8CFD2] bg-white text-[#57534E] hover:bg-[#FFF1F2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!isSetupMode && role !== UserRole.SUPERADMIN && (
                <div>
                  <span className="block text-xs font-medium text-[#334155] mb-1.5">
                    {role === UserRole.ADMIN ? t('assignedHotelOne') : t('assignedHotels')}
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    {HOTEL_LIST.map((h) => {
                      const active = selectedHotels.includes(h.id);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => toggleHotel(h.id)}
                          className={`text-start rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#9F1239] bg-[#FFF1F2] text-[#9F1239]'
                              : 'border-[#E8CFD2] bg-white text-[#57534E]'
                          }`}
                        >
                          {t('hotelWithRooms', { name: hotelName(h.id), n: h.totalRooms })}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E8CFD2]">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#E8CFD2] px-4 py-2 text-xs font-medium text-[#57534E] hover:bg-[#FFF1F2]"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60"
                >
                  {saving ? t('creating') : isSetupMode ? t('goToCreateAdmin') : t('createAccountBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('resetPasswordTitle', { user: resetTarget.username })}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white border border-[#E2E8F0] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                {t('resetPasswordTitle', { user: resetTarget.username })}
              </h3>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              <div>
                <label htmlFor="reset-pw" className="block text-xs font-medium text-[#334155]">
                  {t('newPassword')}
                </label>
                <input
                  id="reset-pw"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t('minChars')}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#334155]"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs"
                >
                  {saving ? t('updating') : t('updatePassword')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
