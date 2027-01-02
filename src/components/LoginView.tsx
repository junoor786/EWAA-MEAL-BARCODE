import { FormEvent, useState } from 'react';
import { Lock, LogIn } from 'lucide-react';
import { api } from '../lib/api';
import { formatGmt3FullClock, getActiveShift } from '../lib/hotel';
import { LanguageToggle, useI18n } from '../lib/i18n';
import { HotelId, UserPublic } from '../lib/types';

interface LoginViewProps {
  initialized: boolean;
  clockMs: number;
  connectionError?: string;
  notice?: string;
  needsFirebaseConnect?: boolean;
  showOptionalFirebaseImport?: boolean;
  firebaseBusy?: boolean;
  onConnectFirebase?: () => void;
  onRetry?: () => void;
  onAuthenticated: (user: UserPublic) => void;
}

export function LoginView({
  initialized,
  clockMs,
  connectionError,
  notice,
  needsFirebaseConnect = false,
  showOptionalFirebaseImport = false,
  firebaseBusy = false,
  onConnectFirebase,
  onRetry,
  onAuthenticated,
}: LoginViewProps) {
  const { t, hotelShortName, shiftLabel } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lobbyImageFailed, setLobbyImageFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const activeShift = getActiveShift(clockMs);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError(t('errEnterCreds'));
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.login(username.trim(), password);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errSignIn'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(normalizedUsername)) {
      setError(t('errUsernameFormat'));
      return;
    }
    if (password.length < 6) {
      setError(t('errPasswordLen'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('errPasswordMatch'));
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.setupAdmin(
        normalizedUsername,
        password,
        fullName.trim() || normalizedUsername
      );
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errSetupAdmin'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-gradient-to-br from-[#FCEEEE] via-[#FAF7F7] to-[#FBF4EB]">
      {/* Architectural Hero Panel */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between overflow-hidden bg-[#3B0A12]">
        {!lobbyImageFailed ? (
          <img
            src="/assets/aistudio/Restaurant_217aeecd.jpg"
            alt={t('brandHospitality')}
            referrerPolicy="no-referrer"
            onError={() => setLobbyImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#7F1426] via-[#4A0B16] to-[#1C1917]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#3B0A12]/92 via-[#5C0E1B]/45 to-[#2A0A10]/35" />

        <div className="relative z-10 p-10 flex items-center justify-between text-white">
          <div className="rounded-xl bg-white px-4 py-2 shadow-md">
            {!logoFailed ? (
              <img
                src="/assets/aistudio/logo_ea4102d1.jpg"
                alt="EWAA Hotels"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-12 w-auto object-contain"
              />
            ) : (
              <span className="text-lg font-bold tracking-tight text-[#A31D2B]">{t('brandHospitality')}</span>
            )}
          </div>
          <span dir="ltr" className="font-mono text-xs text-white/90 tabular-nums bg-black/25 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-white/15">
            {formatGmt3FullClock(clockMs)}
          </span>
        </div>

        <div className="relative z-10 p-10 max-w-xl text-white">
          <h1 className="text-3xl xl:text-4xl font-semibold leading-tight tracking-tight [text-wrap:balance]">
            {t('loginHeroTitle')}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/80">
            {t('loginHeroDesc')}
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/20 pt-6 text-xs">
            <div>
              <p className="text-white/65">{hotelShortName(HotelId.ROYAL_MAJESTIC)}</p>
              <p className="mt-1 text-base font-semibold tabular-nums">{t('roomsCount', { n: 208 })}</p>
              <p className="text-white/70">{t('floorsRange', { n: 8 })}</p>
            </div>
            <div>
              <p className="text-white/65">{hotelShortName(HotelId.AL_MANARA)}</p>
              <p className="mt-1 text-base font-semibold tabular-nums">{t('roomsCount', { n: 162 })}</p>
              <p className="text-white/70">{t('floorsRange', { n: 9 })}</p>
            </div>
            <div>
              <p className="text-white/65">{t('activeShift')}</p>
              <p className="mt-1 text-base font-semibold">{activeShift ? shiftLabel(activeShift) : t('betweenShifts')}</p>
              <p className="text-white/70">{t('gmtSynced')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Sign-in Form Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 bg-white relative border-s border-[#E8CFD2]">
        <div className="w-full max-w-sm mx-auto">
          <div className="flex items-center justify-between gap-3 mb-8">
            <div className="lg:hidden">
              {!logoFailed ? (
                <img
                  src="/assets/aistudio/logo_ea4102d1.jpg"
                  alt="EWAA Hotels"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-11 w-auto object-contain"
                />
              ) : (
                <p className="text-base font-bold text-[#A31D2B]">{t('brandHospitality')}</p>
              )}
              <p dir="ltr" className="mt-1 font-mono text-[11px] text-[#78716C] tabular-nums">
                {formatGmt3FullClock(clockMs)}
              </p>
            </div>
            <div className="ms-auto">
              <LanguageToggle />
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            {needsFirebaseConnect
              ? t('connectFirebaseTitle')
              : connectionError
                ? t('setupTitle')
                : initialized
                  ? t('signInTitle')
                  : t('setupTitle')}
          </h2>
          <p className="mt-1.5 text-sm text-[#475569]">
            {needsFirebaseConnect
              ? t('connectFirebaseDesc')
              : connectionError
                ? t('errConnectServer')
                : initialized
                  ? t('signInSubtitle')
                  : t('setupSubtitle')}
          </p>

          {notice && !connectionError && !error && (
            <div
              role="status"
              className="mt-5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]"
            >
              {notice}
            </div>
          )}

          {(connectionError || error) && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              {connectionError || error}
            </div>
          )}

          {needsFirebaseConnect ? (
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={firebaseBusy}
                onClick={onConnectFirebase}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60 transition-all"
              >
                <Lock className="w-4 h-4" />
                {firebaseBusy ? t('connectingFirebase') : t('connectFirebaseBtn')}
              </button>
              {connectionError && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#E8CFD2] px-4 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2] transition-colors"
                >
                  {t('retryConnection')}
                </button>
              )}
            </div>
          ) : connectionError ? (
            <div className="mt-6">
              <button
                type="button"
                onClick={onRetry}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs transition-all"
              >
                {t('retryConnection')}
              </button>
            </div>
          ) : initialized ? (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-username" className="block text-xs font-medium text-[#334155]">
                  {t('username')}
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('enterUsername')}
                  className="mt-1.5 w-full rounded-lg border border-[#E2D2D4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-[#334155]">
                  {t('password')}
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('enterPassword')}
                  className="mt-1.5 w-full rounded-lg border border-[#E2D2D4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60 transition-all"
              >
                <LogIn className="w-4 h-4" />
                {submitting ? t('signingIn') : t('signIn')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSetup} className="mt-6 space-y-4">
              <div>
                <label htmlFor="setup-username" className="block text-xs font-medium text-[#334155]">
                  {t('username')}
                </label>
                <input
                  id="setup-username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('enterUsername')}
                  dir="ltr"
                  className="mt-1.5 w-full rounded-lg border border-[#E2D2D4] bg-white px-3.5 py-2.5 text-sm font-mono text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                />
                <p className="mt-1 text-[11px] text-[#78716C]">{t('usernameRulesHint')}</p>
              </div>
              <div>
                <label htmlFor="setup-fullname" className="block text-xs font-medium text-[#334155]">
                  {t('displayName')}
                </label>
                <input
                  id="setup-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('fullNamePlaceholder')}
                  className="mt-1.5 w-full rounded-lg border border-[#E2D2D4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                />
              </div>
              <div>
                <label htmlFor="setup-password" className="block text-xs font-medium text-[#334155]">
                  {t('password')}
                </label>
                <input
                  id="setup-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('minChars')}
                  className="mt-1.5 w-full rounded-lg border border-[#E2D2D4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                />
              </div>
              <div>
                <label htmlFor="setup-confirm" className="block text-xs font-medium text-[#334155]">
                  {t('confirmPassword')}
                </label>
                <input
                  id="setup-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('reenterPassword')}
                  className="mt-1.5 w-full rounded-lg border border-[#E2D2D4] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#94A3B8] focus:border-[#A31D2B] focus:outline-none focus:ring-2 focus:ring-[#A31D2B]/15"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#9F1239] to-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:from-[#881337] hover:to-[#991B1B] shadow-xs disabled:opacity-60 transition-all"
              >
                <Lock className="w-4 h-4" />
                {submitting ? t('creatingAccount') : t('createProtectedAdmin')}
              </button>
              {showOptionalFirebaseImport && onConnectFirebase && (
                <button
                  type="button"
                  disabled={firebaseBusy}
                  onClick={onConnectFirebase}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#E8CFD2] px-4 py-2 text-xs font-medium text-[#881337] hover:bg-[#FFF1F2] disabled:opacity-60 transition-colors"
                >
                  {firebaseBusy ? t('connectingFirebase') : t('importFirebaseOptional')}
                </button>
              )}
            </form>
          )}

          <div className="mt-8 border-t border-[#E2E8F0] pt-5 text-xs text-[#64748B] space-y-1">
            <p className="font-medium text-[#334155]">{t('shiftScheduleLabel')}</p>
            <p className="tabular-nums">{t('shiftScheduleTimes')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
