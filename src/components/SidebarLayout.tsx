import { ReactNode, useState } from 'react';
import {
  BarChart3,
  BedDouble,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  QrCode,
  ScanLine,
  Users,
  X,
} from 'lucide-react';
import {
  canManagePrintRecords,
  canManageRooms,
  canManageSpecialBarcodes,
  canManageUsers,
  canViewAuditLogs,
  formatGmt3FullClock,
  getActiveShift,
} from '../lib/hotel';
import { LanguageToggle, useI18n } from '../lib/i18n';
import { UserPublic, UserRole } from '../lib/types';

export type NavTab = 'overview' | 'rooms' | 'special' | 'printRooms' | 'printSpecial' | 'scanner' | 'reports' | 'audit' | 'users';

interface SidebarLayoutProps {
  user: UserPublic;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onLogout: () => void;
  clockMs: number;
  setupMode?: boolean;
  children: ReactNode;
}

export function SidebarLayout({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  clockMs,
  setupMode = false,
  children,
}: SidebarLayoutProps) {
  const { t, hotelShortName, shiftLabel, roleLabel } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const tabTitles: Record<NavTab, string> = {
    overview: t('navOverview'),
    rooms: t('navRooms'),
    special: t('navSpecial'),
    printRooms: t('navPrint'),
    printSpecial: t('navPrintSpecial'),
    scanner: t('navScanner'),
    reports: t('navReports'),
    audit: t('navAudit'),
    users: t('titleUsers'),
  };

  const activeShift = getActiveShift(clockMs);
  const hotelScopeLabel =
    user.role === UserRole.SUPERADMIN
      ? t('bothHotels')
      : user.hotelIds.map((id) => hotelShortName(id)).join(' · ');

  const allNavItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard; visible: boolean }> = [
    { id: 'overview', label: t('navOverview'), icon: LayoutDashboard, visible: user.role !== UserRole.SCANNER },
    { id: 'rooms', label: t('navRooms'), icon: BedDouble, visible: canManageRooms(user) },
    { id: 'special', label: t('navSpecial'), icon: QrCode, visible: canManageSpecialBarcodes(user) },
    { id: 'printRooms', label: t('navPrint'), icon: Printer, visible: canManagePrintRecords(user) },
    { id: 'printSpecial', label: t('navPrintSpecial'), icon: QrCode, visible: canManagePrintRecords(user) },
    { id: 'scanner', label: t('navScanner'), icon: ScanLine, visible: true },
    { id: 'reports', label: t('navReports'), icon: BarChart3, visible: true },
    { id: 'audit', label: t('navAudit'), icon: History, visible: canViewAuditLogs(user) },
    { id: 'users', label: t('navUsers'), icon: Users, visible: canManageUsers(user) },
  ];
  const navItems = allNavItems.filter((item) => item.visible);

  const selectTab = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const pageTextures: Record<NavTab, string> = {
    overview: 'page-texture-overview',
    rooms: 'page-texture-rooms',
    special: 'page-texture-special',
    printRooms: 'page-texture-printRooms',
    printSpecial: 'page-texture-printSpecial',
    scanner: 'page-texture-scanner',
    reports: 'page-texture-reports',
    audit: 'page-texture-audit',
    users: 'page-texture-users',
  };

  const sidebarContent = (
    <div className="crystal-sidebar flex h-full flex-col justify-between text-white">
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-white/15">
          <button
            type="button"
            onClick={() => selectTab(user.role === UserRole.SCANNER ? 'scanner' : 'overview')}
            className="flex-1 flex items-center justify-center rounded-xl bg-white/95 px-3 py-2 shadow-[0_8px_22px_-8px_rgba(255,228,230,0.45)] ring-1 ring-white/70 hover:bg-white transition-all"
            aria-label={t('brandShort')}
          >
            {!logoFailed ? (
              <img
                src="/assets/aistudio/logo_ea4102d1.jpg"
                alt="EWAA Hotels"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-10 w-auto max-w-full object-contain"
              />
            ) : (
              <span className="text-base font-bold tracking-tight text-[#A31D2B] whitespace-nowrap">
                {t('brandShort')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label={t('closeNav')}
            className="lg:hidden p-1.5 rounded-md text-white/80 hover:text-white hover:bg-white/12 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="p-3 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm whitespace-nowrap ${
                  isActive
                    ? 'crystal-nav-active text-white font-semibold'
                    : 'crystal-nav-item text-rose-50/90 hover:text-white font-medium'
                }`}
              >
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 transition-transform ${
                    isActive ? 'text-rose-100 drop-shadow-[0_0_6px_rgba(255,228,230,0.65)]' : 'text-rose-200/80'
                  }`}
                />
                <span className="relative z-10 truncate flex-1 text-start">{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="relative z-10 w-2 h-2 rotate-45 bg-gradient-to-br from-white via-rose-200 to-rose-400 shadow-[0_0_8px_rgba(255,228,230,0.9)] shrink-0"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="relative z-10 p-3 border-t border-white/12">
        <div className="crystal-footer-card rounded-lg p-3.5 space-y-3">
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-rose-100/80 truncate">
              {roleLabel(user.role)} · {hotelScopeLabel}
            </p>
          </div>
          {!setupMode && (
            <button
              type="button"
              onClick={onLogout}
              className="crystal-nav-item w-full inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-rose-50 hover:text-white"
            >
              <LogOut className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">{t('signOut')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full flex bg-[#3A0610]">
      <aside className="no-print hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#1F0409]/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      <div className={`flex-1 min-w-0 flex flex-col transition-all duration-300 ${pageTextures[activeTab]} print:bg-none print:bg-white`}>
        <header className="no-print crystal-header sticky top-0 z-30 h-[62px] px-4 sm:px-6 flex items-center justify-between gap-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('openNav')}
              className="lg:hidden p-2 -ms-2 rounded-lg text-white/90 hover:bg-white/15"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold text-white tracking-tight truncate drop-shadow-xs">
              {tabTitles[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-xs">
            <span className={`hidden md:inline font-semibold whitespace-nowrap ${activeShift ? 'text-emerald-200' : 'text-amber-200'}`}>
              {activeShift ? t('shiftSuffix', { shift: shiftLabel(activeShift) }) : t('betweenShifts')}
            </span>
            <span className="hidden md:inline text-white/30" aria-hidden="true">·</span>
            <span dir="ltr" className="hidden sm:inline font-mono font-semibold text-rose-100 tabular-nums whitespace-nowrap">
              {formatGmt3FullClock(clockMs)}
            </span>
            <LanguageToggle compact variant="dark" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {setupMode && activeTab !== 'users' && (
            <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-rose-200/35 bg-white/12 backdrop-blur-md px-4 py-3 text-xs text-white">
              <p className="font-medium">{t('setupModeBanner')}</p>
              <button
                type="button"
                onClick={() => selectTab('users')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#881337] hover:bg-rose-50 whitespace-nowrap shrink-0 shadow-sm"
              >
                <Users className="w-3.5 h-3.5" />
                {t('goToCreateAdmin')}
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
