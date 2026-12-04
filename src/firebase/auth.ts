import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { fb } from './app';

/**
 * Resolves with the anonymous Firebase user. The SDK persists the identity in IndexedDB,
 * so the same browser keeps the same uid (and therefore its world membership) across visits.
 */
export function ensureSignedIn(): Promise<User> {
  const { auth } = fb();
  return new Promise((resolve, reject) => {
    let unsubscribe: (() => void) | null = null;
    unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (user) {
          unsubscribe?.();
          resolve(user);
        } else {
          signInAnonymously(auth).catch((err) => {
            unsubscribe?.();
            reject(err);
          });
        }
      },
      reject,
    );
  });
}
