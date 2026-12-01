import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import {
  connectStorageEmulator,
  getStorage,
  type FirebaseStorage,
} from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedFirestore: Firestore | null = null;
let cachedStorage: FirebaseStorage | null = null;
let emulatorsConnected = false;

export function isFirebaseClientConfigured(): boolean {
  if (import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true') {
    return Boolean(firebaseConfig.projectId);
  }
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

export function getFirebaseClientApp(): FirebaseApp | null {
  if (!isFirebaseClientConfigured()) return null;
  if (cachedApp) return cachedApp;

  if (getApps().length > 0) {
    cachedApp = getApps()[0];
  } else {
    cachedApp = initializeApp(
      import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true' && !firebaseConfig.apiKey
        ? {
            apiKey: 'demo-emulator-key',
            authDomain: `${firebaseConfig.projectId}.firebaseapp.com`,
            projectId: firebaseConfig.projectId,
            storageBucket: firebaseConfig.storageBucket || `${firebaseConfig.projectId}.appspot.com`,
          }
        : firebaseConfig
    );
  }
  return cachedApp;
}

function connectEmulatorsOnce(auth: Auth | null, db: Firestore | null, storage: FirebaseStorage | null) {
  if (emulatorsConnected || import.meta.env.VITE_FIREBASE_USE_EMULATOR !== 'true') return;
  emulatorsConnected = true;
  try {
    if (auth) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    if (db) connectFirestoreEmulator(db, '127.0.0.1', 8080);
    if (storage) connectStorageEmulator(storage, '127.0.0.1', 9199);
  } catch {
    // Ignore duplicate emulator hookup in HMR
  }
}

export function getFirebaseClientAuth(): Auth | null {
  const app = getFirebaseClientApp();
  if (!app) return null;
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
    connectEmulatorsOnce(cachedAuth, null, null);
  }
  return cachedAuth;
}

export function getFirestoreClient(): Firestore | null {
  const app = getFirebaseClientApp();
  if (!app) return null;
  if (!cachedFirestore) {
    cachedFirestore = getFirestore(app);
    connectEmulatorsOnce(null, cachedFirestore, null);
  }
  return cachedFirestore;
}

export function getFirebaseClientStorage(): FirebaseStorage | null {
  const app = getFirebaseClientApp();
  if (!app || !firebaseConfig.storageBucket) return null;
  if (!cachedStorage) {
    cachedStorage = getStorage(app);
    connectEmulatorsOnce(null, null, cachedStorage);
  }
  return cachedStorage;
}
