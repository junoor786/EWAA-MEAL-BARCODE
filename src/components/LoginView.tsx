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

  const inputClasses =
    'mt-1.5 w-full rounded-lg border border-white/25 bg-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-white/55 backdrop-blur-sm focus:border-[#FBBF24] focus:bg-white/18 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/30 transition-colors';
  const labelClasses = 'block text-xs font-medium text-[#FEE2E2]';
  const primaryBtnClasses =
    'w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] via-[#C81E37] to-[#9F1239] px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 shadow-[0_12px_30px_-8px_rgba(225,29,72,0.65)] hover:from-[#F43F5E] hover:to-[#B91C1C] disabled:opacity-60 transition-all';
  const secondaryBtnClasses =
    'w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18 disabled:opacity-60 backdrop-blur-sm transition-colors';

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#2D060D]">
      {/* Full-bleed unified restaurant photo background spanning both sides seamlessly */}
      {!lobbyImageFailed ? (
        <img
          src="/assets/aistudio/Restaurant_217aeecd.jpg"
          alt={t('brandHospitality')}
          referrerPolicy="no-referrer"
          onError={() => setLobbyImageFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#7F1426] via-[#4A0B16] to-[#1F0409]"
        />
      )}

      {/* Seamless directional EWAA crimson scrim melting the photo directly into the sign-in side */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-[#2A050C]/58 via-[#520B18]/80 to-[#36060F]/94"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#24040A]/88 via-transparent to-[#2A050C]/42"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -end-20 h-96 w-96 rounded-full bg-[#DC2626]/28 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 end-1/4 h-80 w-80 rounded-full bg-[#B45309]/18 blur-3xl"
      />

      {/* Unified two-column layout directly on the seamless red photo canvas */}
      <div className="relative z-10 min-h-screen w-full grid grid-cols-1 lg:grid-cols-12">
        {/* Left Hero Content */}
        <div className="hidden lg:flex lg:col-span-7 flex-col justify-between p-10 xl:p-14 text-white">
          <div className="flex items-center justify-between gap-4">
            <div className="rounded-xl bg-white px-4 py-2 shadow-lg">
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
            <span
              dir="ltr"
              className="font-mono text-xs text-white/95 tabular-nums bg-black/25 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-white/20"
            >
              {formatGmt3FullClock(clockMs)}
            </span>
          </div>

          <div className="max-w-xl">
            <h1 className="text-3xl xl:text-4xl font-semibold leading-tight tracking-tight [text-wrap:balance] drop-shadow-xs">
              {t('loginHeroTitle')}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/85">
              {t('loginHeroDesc')}
            </p>

            <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/20 pt-6 text-xs">
              <div>
                <p className="text-white/70">{hotelShortName(HotelId.ROYAL_MAJESTIC)}</p>
                <p className="mt-1 text-base font-semibold tabular-nums">{t('roomsCount', { n: 208 })}</p>
                <p className="text-white/75">{t('floorsRange', { n: 8 })}</p>
              </div>
              <div>
                <p className="text-white/70">{hotelShortName(HotelId.AL_MANARA)}</p>
                <p className="mt-1 text-base font-semibold tabular-nums">{t('roomsCount', { n: 162 })}</p>
                <p className="text-white/75">{t('floorsRange', { n: 9 })}</p>
              </div>
              <div>
                <p className="text-white/70">{t('activeShift')}</p>
                <p className="mt-1 text-base font-semibold">{activeShift ? shiftLabel(activeShift) : t('betweenShifts')}</p>
                <p className="text-white/75">{t('gmtSynced')}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-In Column — merged directly into the red canvas with no floating card box */}
        <div className="lg:col-span-5 flex flex-col justify-center px-7 py-10 sm:px-12 lg:px-14 xl:px-16 text-white">
          <div className="w-full max-w-sm mx-auto">
            <div className="flex items-center justify-between gap-3 mb-8">
              <div className="lg:hidden">
                <div className="inline-block rounded-lg bg-white px-3 py-1.5 shadow-md">
                  {!logoFailed ? (
                    <img
                      src="/assets/aistudio/logo_ea4102d1.jpg"
                      alt="EWAA Hotels"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-9 w-auto object-contain"
                    />
                  ) : (
                    <p className="text-base font-bold text-[#A31D2B]">{t('brandHospitality')}</p>
                  )}
                </div>
                <p dir="ltr" className="mt-2 font-mono text-[11px] text-white/80 tabular-nums">
                  {formatGmt3FullClock(clockMs)}
                </p>
              </div>
              <div className="ms-auto">
                <LanguageToggle variant="dark" />
              </div>
            </div>

            <h2 className="text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
              {needsFirebaseConnect
                ? t('connectFirebaseTitle')
                : connectionError
                  ? t('setupTitle')
                  : initialized
                    ? t('signInTitle')
                    : t('setupTitle')}
            </h2>
            <p className="mt-2 text-sm text-[#FFE4E6]/85 leading-relaxed">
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
                className="mt-5 rounded-lg border border-emerald-300/40 bg-emerald-500/20 px-3.5 py-2.5 text-xs font-medium text-emerald-100 backdrop-blur-sm"
              >
                {notice}
              </div>
            )}

            {(connectionError || error) && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-rose-200/45 bg-rose-600/30 px-3.5 py-2.5 text-xs font-medium text-white backdrop-blur-sm"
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
                  className={primaryBtnClasses}
                >
                  <Lock className="w-4 h-4" />
                  {firebaseBusy ? t('connectingFirebase') : t('connectFirebaseBtn')}
                </button>
                {connectionError && onRetry && (
                  <button type="button" onClick={onRetry} className={secondaryBtnClasses}>
                    {t('retryConnection')}
                  </button>
                )}
              </div>
            ) : connectionError ? (
              <div className="mt-6">
                <button type="button" onClick={onRetry} className={primaryBtnClasses}>
                  {t('retryConnection')}
                </button>
              </div>
            ) : initialized ? (
              <form onSubmit={handleLogin} className="mt-7 space-y-4">
                <div>
                  <label htmlFor="login-username" className={labelClasses}>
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
                    className={inputClasses}
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className={labelClasses}>
                    {t('password')}
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('enterPassword')}
                    className={inputClasses}
                  />
                </div>

                <div className="pt-1">
                  <button type="submit" disabled={submitting} className={primaryBtnClasses}>
                    <LogIn className="w-4 h-4" />
                    {submitting ? t('signingIn') : t('signIn')}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSetup} className="mt-7 space-y-4">
                <div>
                  <label htmlFor="setup-username" className={labelClasses}>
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
                    className={`${inputClasses} font-mono`}
                  />
                  <p className="mt-1 text-[11px] text-white/65">{t('usernameRulesHint')}</p>
                </div>
                <div>
                  <label htmlFor="setup-fullname" className={labelClasses}>
                    {t('displayName')}
                  </label>
                  <input
                    id="setup-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t('fullNamePlaceholder')}
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="setup-password" className={labelClasses}>
                    {t('password')}
                  </label>
                  <input
                    id="setup-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('minChars')}
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label htmlFor="setup-confirm" className={labelClasses}>
                    {t('confirmPassword')}
                  </label>
                  <input
                    id="setup-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t('reenterPassword')}
                    className={inputClasses}
                  />
                </div>
                <button type="submit" disabled={submitting} className={primaryBtnClasses}>
                  <Lock className="w-4 h-4" />
                  {submitting ? t('creatingAccount') : t('createProtectedAdmin')}
                </button>
                {showOptionalFirebaseImport && onConnectFirebase && (
                  <button
                    type="button"
                    disabled={firebaseBusy}
                    onClick={onConnectFirebase}
                    className={secondaryBtnClasses}
                  >
                    {firebaseBusy ? t('connectingFirebase') : t('importFirebaseOptional')}
                  </button>
                )}
              </form>
            )}

            <div className="mt-8 border-t border-white/20 pt-5 text-xs text-white/75 space-y-1">
              <p className="font-medium text-white/95">{t('shiftScheduleLabel')}</p>
              <p className="tabular-nums">{t('shiftScheduleTimes')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
