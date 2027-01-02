import { useCallback, useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { api, ApiError, getSyncedNowMs } from './lib/api';
import {
  formatFirestoreErrorForUser,
  isFirebaseAuthAuthorizedAdmin,
  listFirestoreUsers,
  signInFirebaseWithGoogle,
  signOutFirebase,
  subscribeFirebaseAuth,
} from './lib/firebase';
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
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthorized, setFirebaseAuthorized] = useState(false);
  const [firebaseBusy, setFirebaseBusy] = useState(false);
  const [needsFirebaseConnect, setNeedsFirebaseConnect] = useState(false);
  const [storageMode, setStorageMode] = useState<'postgres' | 'file'>('file');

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

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((nextUser) => {
      setFirebaseUser(nextUser);
      setFirebaseAuthReady(true);
    });
    return unsub;
  }, []);

  const syncFromFirestore = useCallback(
    async (fbUser: FirebaseUser): Promise<boolean> => {
      const authorized = await isFirebaseAuthAuthorizedAdmin(fbUser);
      setFirebaseAuthorized(authorized);
      if (!authorized) {
        await signOutFirebase();
        throw new Error(t('errFirebaseUnauthorized'));
      }
      const fbUsers = await listFirestoreUsers();
      let idToken = await fbUser.getIdToken(false);
      let syncRes;
      try {
        syncRes = await api.syncFirebaseUsers(idToken, fbUsers);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          idToken = await fbUser.getIdToken(true);
          syncRes = await api.syncFirebaseUsers(idToken, fbUsers);
        } else {
          throw err;
        }
      }
      setClockMs(getSyncedNowMs());
      setInitialized(syncRes.initialized);
      setNeedsFirebaseConnect(false);
      return syncRes.initialized;
    },
    [t]
  );

  const checkAuthStatus = useCallback(
    async (fbUserOverride?: FirebaseUser | null) => {
      setBooting(true);
      setStatusError('');
      const activeFbUser = fbUserOverride !== undefined ? fbUserOverride : firebaseUser;
      try {
        // Check server storage mode first so PostgreSQL deployments never wait on or require Google login.
        const res = await api.authStatus();
        if (typeof res?.initialized !== 'boolean') {
          throw new Error('Invalid status response from server.');
        }
        const mode: 'postgres' | 'file' = res.storageMode === 'postgres' ? 'postgres' : 'file';
        setStorageMode(mode);
        setInitialized(res.initialized);
        setClockMs(getSyncedNowMs());

        if (mode === 'postgres') {
          setNeedsFirebaseConnect(false);
          setUser((prev) => (prev && prev.id !== '__setup__' ? prev : null));
          return;
        }

        if (activeFbUser) {
          const isInit = await syncFromFirestore(activeFbUser);
          if (!isInit) {
            setUser(INITIAL_SETUP_USER);
            setActiveTab('overview');
          } else {
            setUser((prev) => (prev && prev.id !== '__setup__' ? prev : null));
          }
          return;
        }

        if (res.initialized) {
          setNeedsFirebaseConnect(false);
          setUser((prev) => (prev && prev.id !== '__setup__' ? prev : null));
        } else {
          // Server has no accounts in memory/tmp; require Firebase connection first so saved users load back.
          setNeedsFirebaseConnect(true);
          setUser(null);
        }
      } catch (err) {
        setStatusError(formatFirestoreErrorForUser(err, t('errConnectServer')));
      } finally {
        setBooting(false);
      }
    },
    [firebaseUser, syncFromFirestore, t]
  );

  useEffect(() => {
    if (!firebaseAuthReady) return;
    void checkAuthStatus(firebaseUser);
    // Run initial boot sync once Firebase Auth finishes restoring its session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseAuthReady]);

  const handleConnectFirebase = async () => {
    setFirebaseBusy(true);
    setStatusError('');
    try {
      const fbUser = await signInFirebaseWithGoogle();
      setFirebaseUser(fbUser);
      const isInit = await syncFromFirestore(fbUser);
      if (!user) {
        if (!isInit) {
          setUser(INITIAL_SETUP_USER);
          setActiveTab('overview');
        } else {
          setUser(null);
        }
      }
    } catch (err) {
      const message = formatFirestoreErrorForUser(err, t('errConnectServer'));
      setStatusError(message);
      throw new Error(message);
    } finally {
      setFirebaseBusy(false);
    }
  };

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

  if (statusError || needsFirebaseConnect || !user) {
    return (
      <LoginView
        initialized={initialized}
        clockMs={clockMs}
        connectionError={statusError}
        notice={loginNotice}
        needsFirebaseConnect={needsFirebaseConnect}
        showOptionalFirebaseImport={storageMode === 'postgres' && !initialized}
        firebaseBusy={firebaseBusy}
        onConnectFirebase={async () => {
          try {
            await handleConnectFirebase();
          } catch {
            // Error is already surfaced via statusError
          }
        }}
        onRetry={() => void checkAuthStatus(firebaseUser)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isSetupMode = !initialized && user.id === '__setup__';
  const firebaseConnected = Boolean(firebaseUser && firebaseAuthorized);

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
      {activeTab === 'printRooms' && user.role !== UserRole.SCANNER && (
        <PrintCenterView
          key={`print-rooms-${hotelShortcut ?? 'default'}`}
          user={user}
          sourceType="ROOM"
          initialHotelId={hotelShortcut}
        />
      )}
      {activeTab === 'printSpecial' && user.role !== UserRole.SCANNER && (
        <PrintCenterView
          key={`print-special-${hotelShortcut ?? 'default'}`}
          user={user}
          sourceType="SPECIAL"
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
          serverBacked={storageMode === 'postgres'}
          firebaseConnected={firebaseConnected}
          firebaseBusy={firebaseBusy}
          onConnectFirebase={handleConnectFirebase}
          onSyncFromFirebase={async () => {
            if (firebaseUser) {
              await syncFromFirestore(firebaseUser);
            }
          }}
          onFirstUserCreated={handleFirstUserCreated}
        />
      )}
    </SidebarLayout>
  );
}
