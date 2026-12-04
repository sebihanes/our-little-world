import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';

const env = import.meta.env;
const useEmulators = env.VITE_FIREBASE_EMULATORS === 'true';

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

const ENV_NAMES: Record<keyof typeof firebaseConfig, string> = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  databaseURL: 'VITE_FIREBASE_DATABASE_URL',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

export const missingFirebaseEnv: string[] = (Object.keys(firebaseConfig) as (keyof typeof firebaseConfig)[])
  .filter((k) => !firebaseConfig[k])
  .map((k) => ENV_NAMES[k]);

export const isFirebaseConfigured = missingFirebaseEnv.length === 0;

interface FirebaseHandles {
  app: FirebaseApp;
  auth: Auth;
  db: Database;
}

let handles: FirebaseHandles | null = null;

export function fb(): FirebaseHandles {
  if (!isFirebaseConfigured) {
    throw new Error(`Firebase is not configured. Missing: ${missingFirebaseEnv.join(', ')}`);
  }
  if (!handles) {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getDatabase(app);
    if (useEmulators) {
      // Local development against `npm run emulators` (no real Firebase project needed).
      const host = window.location.hostname || '127.0.0.1';
      connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
      connectDatabaseEmulator(db, host, 9000);
    }
    handles = { app, auth, db };
  }
  return handles;
}
