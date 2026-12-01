import {
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';
import type { UserRole } from '../src/types.js';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;
let cachedStorage: Storage | null = null;

function resolveAdminCredential(): {
  projectId?: string;
  serviceAccount?: ServiceAccount;
  storageBucket?: string;
} {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      return {
        projectId: parsed.project_id || parsed.projectId || process.env.FIREBASE_PROJECT_ID,
        serviceAccount: {
          projectId: parsed.project_id || parsed.projectId,
          clientEmail: parsed.client_email || parsed.clientEmail,
          privateKey: String(parsed.private_key || parsed.privateKey || '').replace(/\\n/g, '\n'),
        },
        storageBucket:
          process.env.FIREBASE_STORAGE_BUCKET ||
          `${parsed.project_id || parsed.projectId || ''}.appspot.com`,
      };
    } catch (err) {
      console.warn('[EcoLoop Firebase] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err);
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim()?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      serviceAccount: { projectId, clientEmail, privateKey },
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.appspot.com`,
    };
  }

  if (process.env.FIRESTORE_EMULATOR_HOST && projectId) {
    return {
      projectId,
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.appspot.com`,
    };
  }

  return {};
}

export function isFirebaseAdminConfigured(): boolean {
  const cfg = resolveAdminCredential();
  return Boolean(cfg.projectId && (cfg.serviceAccount || process.env.FIRESTORE_EMULATOR_HOST));
}

export function getFirebaseAdminApp(): App | null {
  if (!isFirebaseAdminConfigured()) return null;
  if (cachedApp) return cachedApp;

  if (getApps().length > 0) {
    cachedApp = getApps()[0];
    return cachedApp;
  }

  const cfg = resolveAdminCredential();
  cachedApp = initializeApp(
    cfg.serviceAccount
      ? {
          credential: cert(cfg.serviceAccount),
          projectId: cfg.projectId,
          storageBucket: cfg.storageBucket,
        }
      : {
          projectId: cfg.projectId,
          storageBucket: cfg.storageBucket,
        }
  );
  return cachedApp;
}

export function getAdminFirestore(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  if (!cachedDb) {
    cachedDb = getFirestore(app);
    try {
      cachedDb.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Ignore if already configured
    }
  }
  return cachedDb;
}

export function getAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  if (!cachedAuth) cachedAuth = getAuth(app);
  return cachedAuth;
}

export function getAdminStorage(): Storage | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  if (!cachedStorage) cachedStorage = getStorage(app);
  return cachedStorage;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken | null> {
  const auth = getAdminAuth();
  if (!auth || !idToken || idToken.startsWith('ecoloop_')) return null;
  try {
    return await auth.verifyIdToken(idToken, true);
  } catch {
    return null;
  }
}

export async function provisionFirebaseAuthUser(params: {
  uid: string;
  email: string;
  password?: string;
  displayName: string;
  role: UserRole;
  ecoUserId: string;
}): Promise<string | null> {
  const auth = getAdminAuth();
  if (!auth || !params.email) return null;

  try {
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(params.email);
    } catch {
      userRecord = await auth.createUser({
        uid: params.uid,
        email: params.email,
        password: params.password || 'EcoLoop@2026!',
        displayName: params.displayName,
      });
    }

    await auth.setCustomUserClaims(userRecord.uid, {
      role: params.role,
      ecoUserId: params.ecoUserId,
    });
    return userRecord.uid;
  } catch (err) {
    console.warn(`[EcoLoop Firebase Auth] Could not provision user ${params.email}:`, err);
    return null;
  }
}
