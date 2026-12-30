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

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#5C0E1B] via-[#831528] to-[#4A0B16] text-white shadow-xl">
      <div>
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-white/15">
          <button
            type="button"
            onClick={() => selectTab(user.role === UserRole.SCANNER ? 'scanner' : 'overview')}
            className="flex-1 flex items-center justify-center rounded-xl bg-white px-3 py-2 shadow-sm hover:shadow-md transition-shadow"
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
            className="lg:hidden p-1.5 rounded-md text-white/75 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-[#881337] shadow-md font-semibold'
                    : 'text-white/90 hover:bg-white/12 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#A31D2B]' : 'text-rose-200/90'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/15 p-4 space-y-3 bg-black/15">
        <div className="text-xs space-y-0.5">
          <p className="font-semibold text-white truncate">{user.fullName}</p>
          <p className="text-rose-100/85 truncate">
            {roleLabel(user.role)} · {hotelScopeLabel}
          </p>
        </div>
        {!setupMode && (
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('signOut')}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full flex bg-transparent">
      <aside className="no-print hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-[260px] max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 h-[62px] bg-white/92 backdrop-blur-md border-b border-[#E8CFD2] px-4 sm:px-6 flex items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('openNav')}
              className="lg:hidden p-2 -ms-2 rounded-lg text-[#9F1239] hover:bg-[#FFF1F2]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold text-[#1C1917] truncate">
              {tabTitles[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-xs">
            <span className={`hidden md:inline font-semibold whitespace-nowrap ${activeShift ? 'text-[#047857]' : 'text-[#B45309]'}`}>
              {activeShift ? t('shiftSuffix', { shift: shiftLabel(activeShift) }) : t('betweenShifts')}
            </span>
            <span className="hidden md:inline text-[#D6C3C6]" aria-hidden="true">·</span>
            <span dir="ltr" className="hidden sm:inline font-mono font-semibold text-[#881337] tabular-nums whitespace-nowrap">
              {formatGmt3FullClock(clockMs)}
            </span>
            <LanguageToggle compact />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-5">
          {setupMode && activeTab !== 'users' && (
            <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-xs text-[#881337]">
              <p className="font-medium">{t('setupModeBanner')}</p>
              <button
                type="button"
                onClick={() => selectTab('users')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9F1239] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#881337] whitespace-nowrap shrink-0"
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
