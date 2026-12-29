import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { HotelId, UserRole } from './types';
import { hashPasswordPbkdf2, PASSWORD_ALGO } from './passwordHash';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const AUTHORIZED_OWNER_EMAIL = 'junoor.saudi@gmail.com';
const USERS_COLLECTION = 'users';
const ADMINS_COLLECTION = 'admins';

// Blueprint validation constants (kept in sync with firebase-blueprint.json & firestore.rules)
const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const USERNAME_PATTERN = /^[a-z0-9._\-]{3,40}$/;
const HEX_PATTERN = /^[a-fA-F0-9]+$/;
const VALID_HOTELS = new Set<string>([HotelId.ROYAL_MAJESTIC, HotelId.AL_MANARA]);
const VALID_ROLES = new Set<string>([UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.SCANNER]);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface FirestoreUserRecord {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  hotelIds: HotelId[];
  isActive: boolean;
  isSystemProtected: boolean;
  passwordAlgo: typeof PASSWORD_ALGO;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export function getCurrentFirebaseUser(): FirebaseUser | null {
  return auth.currentUser;
}

export function subscribeFirebaseAuth(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export async function signInFirebaseWithGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function isFirebaseAuthAuthorizedAdmin(user: FirebaseUser | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === AUTHORIZED_OWNER_EMAIL) return true;
  const path = `${ADMINS_COLLECTION}/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, ADMINS_COLLECTION, user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function formatFirestoreErrorForUser(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'Firebase permission denied. Please connect with the authorized owner Google account.';
        }
        return parsed.error;
      }
    } catch {
      return error.message || fallback;
    }
  }
  return fallback;
}

function normalizeAndValidateUserPayload(input: {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  hotelIds: HotelId[];
  isActive: boolean;
  isSystemProtected: boolean;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}): FirestoreUserRecord {
  const id = input.id.trim();
  const username = input.username.trim().toLowerCase();
  const fullName = input.fullName.trim().slice(0, 80);
  const hotelIds = Array.from(new Set(input.hotelIds.filter((h) => VALID_HOTELS.has(h))));

  if (!ID_PATTERN.test(id) || id.length < 3 || id.length > 128) {
    throw new Error('Invalid user document ID format.');
  }
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error('Username must be 3–40 characters (letters, numbers, ., _, -).');
  }
  if (!fullName || fullName.length > 80) {
    throw new Error('Full name must be between 1 and 80 characters.');
  }
  if (!VALID_ROLES.has(input.role)) {
    throw new Error('Invalid user role.');
  }
  if (input.role === UserRole.SUPERADMIN) {
    if (hotelIds.length !== 2) {
      throw new Error('Super Admin must be assigned to both hotels.');
    }
  } else if (input.role === UserRole.ADMIN) {
    if (hotelIds.length !== 1) {
      throw new Error('Hotel Admin must be assigned to exactly one hotel.');
    }
  } else if (hotelIds.length < 1 || hotelIds.length > 2) {
    throw new Error('Scanner user must be assigned to 1 or 2 hotels.');
  }
  if (!HEX_PATTERN.test(input.passwordSalt) || input.passwordSalt.length < 16 || input.passwordSalt.length > 128) {
    throw new Error('Invalid password salt format.');
  }
  if (!HEX_PATTERN.test(input.passwordHash) || input.passwordHash.length < 32 || input.passwordHash.length > 256) {
    throw new Error('Invalid password hash format.');
  }
  if (input.createdAt.length < 10 || input.createdAt.length > 40) {
    throw new Error('Invalid creation timestamp.');
  }

  return {
    id,
    username,
    fullName,
    role: input.role,
    hotelIds,
    isActive: input.isSystemProtected ? true : Boolean(input.isActive),
    isSystemProtected: Boolean(input.isSystemProtected),
    passwordAlgo: PASSWORD_ALGO,
    passwordSalt: input.passwordSalt.toLowerCase(),
    passwordHash: input.passwordHash.toLowerCase(),
    createdAt: input.createdAt,
  };
}

export async function listFirestoreUsers(): Promise<FirestoreUserRecord[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, USERS_COLLECTION),
      where('role', 'in', [UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.SCANNER]),
      limit(200)
    );
    const snap = await getDocs(q);
    const list: FirestoreUserRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        typeof d.id === 'string' &&
        typeof d.username === 'string' &&
        typeof d.fullName === 'string' &&
        typeof d.role === 'string' &&
        Array.isArray(d.hotelIds) &&
        typeof d.isActive === 'boolean' &&
        typeof d.isSystemProtected === 'boolean' &&
        typeof d.passwordSalt === 'string' &&
        typeof d.passwordHash === 'string' &&
        typeof d.createdAt === 'string'
      ) {
        list.push({
          id: d.id,
          username: d.username,
          fullName: d.fullName,
          role: d.role as UserRole,
          hotelIds: d.hotelIds as HotelId[],
          isActive: d.isActive,
          isSystemProtected: d.isSystemProtected,
          passwordAlgo: PASSWORD_ALGO,
          passwordSalt: d.passwordSalt,
          passwordHash: d.passwordHash,
          createdAt: d.createdAt,
        });
      }
    });
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
  }
}

export async function createFirestoreUser(input: {
  id: string;
  username: string;
  fullName: string;
  password: string;
  role: UserRole;
  hotelIds: HotelId[];
  isSystemProtected: boolean;
  createdAt?: string;
}): Promise<FirestoreUserRecord> {
  if (!auth.currentUser) {
    throw new Error('Please connect Firebase first to save user accounts.');
  }
  const { salt, hash } = await hashPasswordPbkdf2(input.password);
  const record = normalizeAndValidateUserPayload({
    id: input.id,
    username: input.username,
    fullName: input.fullName,
    role: input.role,
    hotelIds: input.hotelIds,
    isActive: true,
    isSystemProtected: input.isSystemProtected,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: input.createdAt || new Date().toISOString(),
  });

  const path = `${USERS_COLLECTION}/${record.id}`;
  try {
    await setDoc(doc(db, USERS_COLLECTION, record.id), {
      ...record,
      createdAtTs: serverTimestamp(),
      updatedAtTs: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreUserActive(id: string, isActive: boolean): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Please connect Firebase first to update user accounts.');
  }
  const path = `${USERS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, USERS_COLLECTION, id), {
      isActive: Boolean(isActive),
      updatedAtTs: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFirestoreUserPassword(
  id: string,
  newPassword: string
): Promise<{ salt: string; hash: string }> {
  if (!auth.currentUser) {
    throw new Error('Please connect Firebase first to update passwords.');
  }
  const { salt, hash } = await hashPasswordPbkdf2(newPassword);
  const path = `${USERS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, USERS_COLLECTION, id), {
      passwordAlgo: PASSWORD_ALGO,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAtTs: serverTimestamp(),
    });
    return { salt, hash };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreUser(id: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Please connect Firebase first to delete user accounts.');
  }
  const path = `${USERS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, USERS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
