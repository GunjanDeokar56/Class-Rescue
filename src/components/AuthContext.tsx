import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'classrescue-theme';

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage access issues
  }
  return 'light';
}

function applyThemeToDom(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  // Sync theme to DOM and localStorage immediately
  useEffect(() => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage issues
    }
  }, [theme]);

  // Run startup Firestore connectivity check once
  useEffect(() => {
    void testConnection();
  }, []);

  // Subscribe to Firebase auth state and sync user profile + theme preference
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) return;
      if (!nextUser.email || !nextUser.emailVerified) return;

      const userPath = `users/${nextUser.uid}`;
      const userRef = doc(db, 'users', nextUser.uid);

      try {
        const snap = await getDoc(userRef);
        const safeName = (nextUser.displayName || nextUser.email.split('@')[0] || 'Coordinator').slice(0, 120);
        const safeEmail = nextUser.email.slice(0, 200);
        const safePhoto = nextUser.photoURL ? nextUser.photoURL.slice(0, 500) : undefined;

        if (snap.exists()) {
          const data = snap.data() as {
            themePreference?: ThemeMode;
            displayName?: string;
            photoURL?: string;
          };
          if (data.themePreference === 'dark' || data.themePreference === 'light') {
            setThemeState(data.themePreference);
          }
          if (data.displayName !== safeName || (safePhoto && data.photoURL !== safePhoto)) {
            await updateDoc(userRef, {
              displayName: safeName,
              ...(safePhoto ? { photoURL: safePhoto } : {}),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          const localTheme = readInitialTheme();
          await setDoc(userRef, {
            uid: nextUser.uid,
            displayName: safeName,
            email: safeEmail,
            ...(safePhoto ? { photoURL: safePhoto } : {}),
            themePreference: localTheme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        // Structured error logging per Firebase guidelines without breaking guest UX
        try {
          handleFirestoreError(err, OperationType.WRITE, userPath);
        } catch {
          // already logged structured JSON
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const persistThemePreference = useCallback(async (nextMode: ThemeMode, currentUser: User | null) => {
    if (!currentUser || !currentUser.emailVerified) return;
    const userPath = `users/${currentUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        themePreference: nextMode,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } catch {
        // already logged
      }
    }
  }, []);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      setThemeState(next);
      void persistThemePreference(next, auth.currentUser);
    },
    [persistThemePreference]
  );

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      void persistThemePreference(next, auth.currentUser);
      return next;
    });
  }, [persistThemePreference]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // user dismissed popup cleanly
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out right now.');
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        theme,
        setTheme,
        toggleTheme,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
