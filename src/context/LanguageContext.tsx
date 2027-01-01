import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { UserProfile } from '../types/grow-life.ts';
import {
  LANGUAGE_OPTIONS,
  TRANSLATIONS,
  isAppLanguage,
  loadSavedLanguage,
  saveAppLanguage,
  type AppLanguage,
  type TranslationDictionary,
} from '../utils/i18n.ts';

export const SENIOR_MODE_STORAGE_KEY = 'grow_life_senior_easy_mode';

function loadSavedSeniorMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SENIOR_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface LanguageContextValue {
  language: AppLanguage;
  preferredLanguage: AppLanguage;
  setLanguage: (language: AppLanguage) => Promise<void>;
  setPreferredLanguage: (language: AppLanguage) => Promise<void>;
  seniorMode: boolean;
  setSeniorMode: (enabled: boolean) => void;
  toggleSeniorMode: () => void;
  isSyncingLanguage: boolean;
  lastSyncedLanguage: AppLanguage | null;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'English',
  preferredLanguage: 'English',
  setLanguage: async () => {},
  setPreferredLanguage: async () => {},
  seniorMode: false,
  setSeniorMode: () => {},
  toggleSeniorMode: () => {},
  isSyncingLanguage: false,
  lastSyncedLanguage: null,
  t: TRANSLATIONS.English,
});

interface LanguageProviderProps {
  currentUser?: UserProfile | null;
  authToken?: string | null;
  onUserUpdated?: (user: UserProfile) => void;
  onLanguageChange?: (language: AppLanguage) => void;
  onLanguageSwitched?: (language: AppLanguage) => void;
  onSeniorModeChange?: (enabled: boolean) => void;
  initialLanguage?: AppLanguage;
  children: React.ReactNode;
}

export const LanguageProvider: React.FC<LanguageProviderProps> = ({
  currentUser = null,
  authToken = null,
  onUserUpdated,
  onLanguageChange,
  onLanguageSwitched,
  onSeniorModeChange,
  initialLanguage,
  children,
}) => {
  const [preferredLanguage, setPreferredLanguageState] = useState<AppLanguage>(() =>
    initialLanguage && isAppLanguage(initialLanguage)
      ? initialLanguage
      : loadSavedLanguage(),
  );
  const [seniorMode, setSeniorModeState] = useState<boolean>(() => loadSavedSeniorMode());
  const [isSyncingLanguage, setIsSyncingLanguage] = useState(false);
  const [lastSyncedLanguage, setLastSyncedLanguage] = useState<AppLanguage | null>(null);

  const setSeniorMode = useCallback(
    (enabled: boolean) => {
      setSeniorModeState(enabled);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SENIOR_MODE_STORAGE_KEY, String(enabled));
        } catch {
          // Ignore storage errors
        }
      }
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('grow-life-senior-mode', enabled);
      }
      onSeniorModeChange?.(enabled);
    },
    [onSeniorModeChange],
  );

  const toggleSeniorMode = useCallback(() => {
    setSeniorMode(!seniorMode);
  }, [seniorMode, setSeniorMode]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('grow-life-senior-mode', seniorMode);
    }
    onSeniorModeChange?.(seniorMode);
  }, [onSeniorModeChange, seniorMode]);

  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  currentUserRef.current = currentUser;
  const syncSeqRef = useRef(0);
  const pendingTargetRef = useRef<AppLanguage | null>(null);
  const lastAdoptedProfileRef = useRef<string | null>(null);

  const applyLocalLanguage = useCallback(
    (nextLanguage: AppLanguage) => {
      setPreferredLanguageState(nextLanguage);
      saveAppLanguage(nextLanguage);
      if (typeof document !== 'undefined') {
        const matched = LANGUAGE_OPTIONS.find((opt) => opt.id === nextLanguage);
        document.documentElement.lang = matched?.htmlLang || 'en';
      }
      onLanguageChange?.(nextLanguage);
    },
    [onLanguageChange],
  );

  // Sync document lang & storage whenever preferredLanguage changes
  useEffect(() => {
    saveAppLanguage(preferredLanguage);
    if (typeof document !== 'undefined') {
      const matched = LANGUAGE_OPTIONS.find((opt) => opt.id === preferredLanguage);
      document.documentElement.lang = matched?.htmlLang || 'en';
    }
    onLanguageChange?.(preferredLanguage);
  }, [onLanguageChange, preferredLanguage]);

  // Hydrate Preferred Language from server UserProfile whenever user logs in or profile updates from another device
  useEffect(() => {
    if (!currentUser) {
      lastAdoptedProfileRef.current = null;
      return;
    }
    const serverPref = currentUser.preferredLanguage;
    if (!isAppLanguage(serverPref)) return;

    const profileKey = `${currentUser.id}:${serverPref}`;
    if (lastAdoptedProfileRef.current === profileKey) return;

    // Avoid reverting an optimistic local selection whose server PUT hasn't settled yet
    if (pendingTargetRef.current && pendingTargetRef.current !== serverPref) {
      return;
    }

    lastAdoptedProfileRef.current = profileKey;
    setLastSyncedLanguage(serverPref);
    if (serverPref !== preferredLanguage) {
      applyLocalLanguage(serverPref);
    }
  }, [applyLocalLanguage, currentUser, preferredLanguage]);

  const setPreferredLanguage = useCallback(
    async (nextLanguage: AppLanguage) => {
      if (!isAppLanguage(nextLanguage)) return;

      applyLocalLanguage(nextLanguage);
      onLanguageSwitched?.(nextLanguage);

      const token = authTokenRef.current;
      if (!token) {
        return;
      }

      const activeUser = currentUserRef.current;
      if (activeUser && onUserUpdated && activeUser.preferredLanguage !== nextLanguage) {
        lastAdoptedProfileRef.current = `${activeUser.id}:${nextLanguage}`;
        onUserUpdated({
          ...activeUser,
          preferredLanguage: nextLanguage,
        });
      }

      const seq = ++syncSeqRef.current;
      pendingTargetRef.current = nextLanguage;
      setIsSyncingLanguage(true);

      try {
        const res = await fetch('/api/profile/language', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ preferredLanguage: nextLanguage }),
        });

        if (seq !== syncSeqRef.current) return;
        pendingTargetRef.current = null;

        if (res.ok) {
          const data = await res.json().catch(() => null);
          const resolvedLang = isAppLanguage(data?.preferredLanguage)
            ? data.preferredLanguage
            : nextLanguage;
          setLastSyncedLanguage(resolvedLang);
          if (data?.user && onUserUpdated) {
            lastAdoptedProfileRef.current = `${data.user.id}:${data.user.preferredLanguage || resolvedLang}`;
            onUserUpdated(data.user as UserProfile);
          }
        }
      } catch {
        if (seq === syncSeqRef.current) {
          pendingTargetRef.current = null;
        }
      } finally {
        if (seq === syncSeqRef.current) {
          setIsSyncingLanguage(false);
        }
      }
    },
    [applyLocalLanguage, onLanguageSwitched, onUserUpdated],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language: preferredLanguage,
      preferredLanguage,
      setLanguage: setPreferredLanguage,
      setPreferredLanguage,
      seniorMode,
      setSeniorMode,
      toggleSeniorMode,
      isSyncingLanguage,
      lastSyncedLanguage,
      t: TRANSLATIONS[preferredLanguage] || TRANSLATIONS.English,
    }),
    [
      isSyncingLanguage,
      lastSyncedLanguage,
      preferredLanguage,
      seniorMode,
      setPreferredLanguage,
      setSeniorMode,
      toggleSeniorMode,
    ],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
