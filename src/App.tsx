import { useEffect, useState } from 'react';
import { api, getSyncedNowMs } from './lib/api';
import { useI18n } from './lib/i18n';
import { HotelId, UserPublic, UserRole } from './lib/types';
import { LoginView } from './components/LoginView';
import { NavTab, SidebarLayout } from './components/SidebarLayout';
import { OverviewView } from './components/OverviewView';
import { RoomsView } from './components/RoomsView';
import { SpecialBarcodesView } from './components/SpecialBarcodesView';
import { PrintCenterView } from './components/PrintCenterView';
import { ScannerView } from './components/ScannerView';
import { ReportsView } from './components/ReportsView';
import { AuditTrailView } from './components/AuditTrailView';
import { UsersView } from './components/UsersView';

const INITIAL_SETUP_USER: UserPublic = {
  id: '__setup__',
  username: 'setup',
  fullName: 'Initial Setup',
  role: UserRole.SUPERADMIN,
  hotelIds: [HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA],
  isActive: true,
  isSystemProtected: false,
  createdAt: '',
};

export default function App() {
  const { t } = useI18n();
  const [booting, setBooting] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [loginNotice, setLoginNotice] = useState('');
  const [user, setUser] = useState<UserPublic | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [hotelShortcut, setHotelShortcut] = useState<HotelId | undefined>(undefined);
  const [clockMs, setClockMs] = useState<number>(() => getSyncedNowMs());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockMs(getSyncedNowMs());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const checkAuthStatus = () => {
    setBooting(true);
    setStatusError('');
    api
      .authStatus()
      .then((res) => {
        if (typeof res?.initialized !== 'boolean') {
          throw new Error('Invalid status response from server.');
        }
        setInitialized(res.initialized);
        setClockMs(getSyncedNowMs());
        // Start directly inside the app until the first admin account is created in Users.
        if (!res.initialized) {
          setUser(INITIAL_SETUP_USER);
          setActiveTab('overview');
        } else {
          setUser(null);
        }
      })
      .catch((err) => {
        setStatusError(err instanceof Error ? err.message : t('errConnectServer'));
      })
      .finally(() => {
        setBooting(false);
      });
  };

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const handleAuthenticated = (authenticatedUser: UserPublic) => {
    setUser(authenticatedUser);
    setInitialized(true);
    setLoginNotice('');
    setHotelShortcut(undefined);
    setActiveTab(authenticatedUser.role === UserRole.SCANNER ? 'scanner' : 'overview');
  };

  const handleFirstUserCreated = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setInitialized(true);
      setHotelShortcut(undefined);
      setActiveTab('overview');
      setLoginNotice(t('firstAdminCreatedNotice'));
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setLoginNotice('');
      setHotelShortcut(undefined);
      setActiveTab('overview');
    }
  };

  const handleNavigate = (tab: NavTab, hotelFilter?: HotelId) => {
    setHotelShortcut(hotelFilter);
    setActiveTab(tab);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] text-sm text-[#64748B]">
        {t('loadingApp')}
      </div>
    );
  }

  if (statusError || !user) {
    return (
      <LoginView
        initialized={initialized}
        clockMs={clockMs}
        connectionError={statusError}
        notice={loginNotice}
        onRetry={checkAuthStatus}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isSetupMode = !initialized && user.id === '__setup__';

  return (
    <SidebarLayout
      user={user}
      activeTab={activeTab}
      onSelectTab={(tab) => handleNavigate(tab)}
      onLogout={handleLogout}
      clockMs={clockMs}
      setupMode={isSetupMode}
    >
      {activeTab === 'overview' && user.role !== UserRole.SCANNER && (
        <OverviewView clockMs={clockMs} onNavigate={handleNavigate} />
      )}
      {activeTab === 'rooms' && user.role !== UserRole.SCANNER && (
        <RoomsView
          key={`rooms-${hotelShortcut ?? 'default'}`}
          user={user}
          initialHotelId={hotelShortcut}
          clockMs={clockMs}
        />
      )}
      {activeTab === 'special' && user.role !== UserRole.SCANNER && (
        <SpecialBarcodesView
          key={`special-${hotelShortcut ?? 'default'}`}
          user={user}
          initialHotelId={hotelShortcut}
          clockMs={clockMs}
        />
      )}
      {activeTab === 'print' && user.role !== UserRole.SCANNER && (
        <PrintCenterView
          key={`print-${hotelShortcut ?? 'default'}`}
          user={user}
          initialHotelId={hotelShortcut}
        />
      )}
      {activeTab === 'scanner' && (
        <ScannerView
          key={`scanner-${hotelShortcut ?? 'default'}`}
          user={user}
          initialHotelId={hotelShortcut}
          clockMs={clockMs}
        />
      )}
      {activeTab === 'reports' && <ReportsView user={user} clockMs={clockMs} />}
      {activeTab === 'audit' && user.role !== UserRole.SCANNER && (
        <AuditTrailView user={user} />
      )}
      {activeTab === 'users' && user.role === UserRole.SUPERADMIN && (
        <UsersView
          currentUser={user}
          isSetupMode={isSetupMode}
          onFirstUserCreated={handleFirstUserCreated}
        />
      )}
    </SidebarLayout>
  );
}
