import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutFirebase } from '../firebase.ts';
import {
  ensureUserWorkspaceAndPreferences,
  fetchCloudPreferences,
} from '../utils/firebaseCloudSync.ts';
import type { UserPreferencesPayload } from '../utils/firebaseValidation.ts';

export type FirebaseSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface FirebaseContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  cloudPrefs: UserPreferencesPayload | null;
  syncStatus: FirebaseSyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutCloud: () => Promise<void>;
  syncPreferencesNow: (
    prefs: Omit<UserPreferencesPayload, 'displayName' | 'email'>,
  ) => Promise<boolean>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  authReady: false,
  firebaseUser: null,
  cloudPrefs: null,
  syncStatus: 'idle',
  lastSyncedAt: null,
  syncError: null,
  signInWithGoogle: async () => null,
  signOutCloud: async () => {},
  syncPreferencesNow: async () => false,
});

function toFriendlyFirebaseMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('popup-closed-by-user')) return 'Google sign-in was cancelled.';
  if (raw.includes('popup-blocked')) return 'Allow pop-ups to complete Google sign-in.';
  if (raw.includes('Quota exceeded')) {
    return 'Daily cloud sync quota reached. It resets tomorrow.';
  }
  if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
    return 'Cloud access denied for this account.';
  }
  return 'Could not reach cloud backup right now.';
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudPrefs, setCloudPrefs] = useState<UserPreferencesPayload | null>(null);
  const [syncStatus, setSyncStatus] = useState<FirebaseSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudPrefs(null);
        setSyncStatus('idle');
        setSyncError(null);
        return;
      }

      void fetchCloudPreferences(user.uid)
        .then((prefs) => {
          if (prefs) {
            setCloudPrefs(prefs);
            setSyncStatus('synced');
          }
        })
        .catch(() => {
          // Keep UI calm on passive startup check; explicit actions surface errors.
        });
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSyncError(null);
    setSyncStatus('syncing');
    try {
      const user = await signInWithGooglePopup();
      setFirebaseUser(user);
      setSyncStatus('idle');
      return user;
    } catch (error) {
      setSyncStatus('error');
      setSyncError(toFriendlyFirebaseMessage(error));
      return null;
    }
  }, []);

  const signOutCloud = useCallback(async (): Promise<void> => {
    setSyncError(null);
    try {
      await signOutFirebase();
      setFirebaseUser(null);
      setCloudPrefs(null);
      setLastSyncedAt(null);
      setSyncStatus('idle');
    } catch (error) {
      setSyncError(toFriendlyFirebaseMessage(error));
    }
  }, []);

  const syncPreferencesNow = useCallback(
    async (
      prefs: Omit<UserPreferencesPayload, 'displayName' | 'email'>,
    ): Promise<boolean> => {
      const activeUser = auth.currentUser || firebaseUser;
      if (!activeUser || !activeUser.email) {
        setSyncError('Sign in with Google first to back up preferences.');
        return false;
      }
      if (!activeUser.emailVerified) {
        setSyncError('A verified Google email is required for cloud backup.');
        return false;
      }

      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const saved = await ensureUserWorkspaceAndPreferences(activeUser, {
          ...prefs,
          displayName: activeUser.displayName || 'Grow-Life User',
          email: activeUser.email,
        });
        setCloudPrefs(saved);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        return true;
      } catch (error) {
        setSyncStatus('error');
        setSyncError(toFriendlyFirebaseMessage(error));
        return false;
      }
    },
    [firebaseUser],
  );

  const value = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      firebaseUser,
      cloudPrefs,
      syncStatus,
      lastSyncedAt,
      syncError,
      signInWithGoogle,
      signOutCloud,
      syncPreferencesNow,
    }),
    [
      authReady,
      cloudPrefs,
      firebaseUser,
      lastSyncedAt,
      signInWithGoogle,
      signOutCloud,
      syncError,
      syncPreferencesNow,
      syncStatus,
    ],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export function useFirebase(): FirebaseContextValue {
  return useContext(FirebaseContext);
}
