"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { FirebaseClientUser } from "@/lib/firebaseClient";
import { clearLocalDataForSession } from "@/components/PreferencesProvider";
import { clearActiveAnalysisResult } from "@/services/activeAnalysisStore";
import {
  AnalysisApiError,
  apiDeleteAccount,
  apiSyncAuthSession,
  apiUpdatePreferences,
} from "@/services/analysisService";
import type {
  AccountPreferencesRecord,
  AuthenticatedUserProfile,
  Language,
} from "@/types/analysis";

type FirebaseClientModule = typeof import("@/lib/firebaseClient");
let firebaseClientPromise: Promise<FirebaseClientModule> | null = null;

function loadFirebaseClient(): Promise<FirebaseClientModule> {
  if (!firebaseClientPromise) {
    firebaseClientPromise = import("@/lib/firebaseClient");
  }
  return firebaseClientPromise;
}

function isFirebaseConfiguredSync(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
  );
}

export type AuthStatus = "loading" | "guest" | "authenticated" | "unconfigured";

export interface AccountDeletionOutcome {
  status: "deleted" | "requires_recent_auth" | "partial_failure" | "error";
  authMethod?: "password" | "google.com" | "unknown";
  message?: string;
}

export interface AuthContextValue {
  status: AuthStatus;
  configured: boolean;
  sessionKey: string;
  user: AuthenticatedUserProfile | null;
  accountPreferences: AccountPreferencesRecord | null;
  emailVerified: boolean;
  error: string | null;
  clearError: () => void;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  deleteAccountData: (options?: { password?: string }) => Promise<AccountDeletionOutcome>;
  syncBackendPreferences: (prefs: {
    preferredLanguage?: Language;
    preferredTheme?: "light" | "dark";
    largerReadingText?: boolean;
    autoPlayVoice?: boolean;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function mapAuthErrorMessage(err: unknown): string {
  if (err instanceof AnalysisApiError) {
    if (err.isTimeout || err.code === "AUTH_SYNC_TIMEOUT") {
      return "Signing in took longer than expected while syncing your session. Please try again.";
    }
    if (err.isAborted || err.code === "REQUEST_CANCELLED") {
      return "Sign-in was interrupted before finishing. Please try again.";
    }
    return err.message;
  }
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    switch (err.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password. Please check your credentials and try again.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Try signing in instead.";
      case "auth/weak-password":
        return "Please choose a stronger password (at least 6 characters; 8+ recommended).";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/popup-closed-by-user":
        return "Google sign-in popup was closed before finishing.";
      case "auth/cancelled-popup-request":
        return "A previous Google sign-in window was superseded. Please click Continue with Google once.";
      case "auth/popup-blocked":
        return "Your browser blocked the Google sign-in popup. Please allow popups for this site.";
      case "auth/unauthorized-domain":
        return "This domain is not authorized for Google sign-in in Firebase Console.";
      case "auth/operation-not-allowed":
        return "Google or Email sign-in is not enabled in Firebase Authentication settings.";
      case "auth/account-exists-with-different-credential":
        return "An account already exists with this email using another sign-in method.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a few minutes before trying again.";
      case "auth/network-request-failed":
        return "Network error while contacting Firebase authentication. Check your connection.";
      default:
        break;
    }
  }
  if (err instanceof Error) {
    if (
      err.name === "AbortError" ||
      err.name === "TimeoutError" ||
      /signal is aborted/i.test(err.message)
    ) {
      return "Sign-in was interrupted or timed out before completing. Please try again.";
    }
    if (err.message) {
      return err.message;
    }
  }
  return "Authentication request failed. You can continue using Satark AI as a guest.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfiguredSync();
  const [status, setStatus] = useState<AuthStatus>(configured ? "loading" : "unconfigured");
  const [user, setUser] = useState<AuthenticatedUserProfile | null>(null);
  const [accountPreferences, setAccountPreferences] =
    useState<AccountPreferencesRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const firebaseUserRef = useRef<FirebaseClientUser | null>(null);
  const previousSessionKeyRef = useRef<string>("guest");
  const syncSeqRef = useRef(0);
  const activeSyncRef = useRef<{
    uid: string;
    controller: AbortController;
    promise: Promise<boolean>;
  } | null>(null);
  const interactiveSignInUidRef = useRef<boolean>(false);

  const sessionKey = user ? `user:${user.firebaseUid}` : "guest";

  useEffect(() => {
    if (previousSessionKeyRef.current !== sessionKey) {
      clearActiveAnalysisResult();
      previousSessionKeyRef.current = sessionKey;
    }
  }, [sessionKey]);

  const syncWithBackend = useCallback(
    async (fbUser: FirebaseClientUser, forceRefresh = false): Promise<boolean> => {
      // Coalesce duplicate in-flight session syncs (e.g. onIdTokenChanged firing alongside signInWithPopup)
      const currentActive = activeSyncRef.current;
      if (currentActive && currentActive.uid === fbUser.uid && !forceRefresh) {
        return currentActive.promise;
      }
      if (currentActive && currentActive.uid !== fbUser.uid) {
        currentActive.controller.abort(
          new DOMException("Superseded by another account session", "AbortError"),
        );
      }

      const seq = ++syncSeqRef.current;
      const controller = new AbortController();

      const syncPromise = (async (): Promise<boolean> => {
        try {
          const idToken = await fbUser.getIdToken(forceRefresh);
          if (syncSeqRef.current !== seq || controller.signal.aborted) {
            return false;
          }
          const session = await apiSyncAuthSession(idToken, controller.signal, 25_000);
          if (syncSeqRef.current !== seq) {
            return false;
          }
          setUser(session.user);
          setAccountPreferences(session.preferences);
          setStatus("authenticated");
          setError(null);
          return true;
        } catch (err) {
          if (syncSeqRef.current !== seq) {
            return false;
          }
          setUser(null);
          setAccountPreferences(null);
          setStatus("guest");
          setError(mapAuthErrorMessage(err));
          return false;
        } finally {
          if (activeSyncRef.current?.controller === controller) {
            activeSyncRef.current = null;
          }
        }
      })();

      activeSyncRef.current = {
        uid: fbUser.uid,
        controller,
        promise: syncPromise,
      };

      return syncPromise;
    },
    [],
  );

  useEffect(() => {
    if (!configured) {
      return;
    }

    let unmounted = false;
    let unsubscribe: (() => void) | undefined;

    void loadFirebaseClient().then((fb) => {
      if (unmounted) {
        return;
      }
      unsubscribe = fb.subscribeFirebaseIdToken((fbUser) => {
        firebaseUserRef.current = fbUser;
        if (!fbUser) {
          syncSeqRef.current += 1;
          activeSyncRef.current?.controller.abort(
            new DOMException("Signed out", "AbortError"),
          );
          activeSyncRef.current = null;
          if (!unmounted) {
            setUser(null);
            setAccountPreferences(null);
            setStatus("guest");
          }
          return;
        }

        // Skip redundant background listener call while an interactive sign-in owns the flow
        if (interactiveSignInUidRef.current) {
          return;
        }

        void syncWithBackend(fbUser, false);
      });
    });

    return () => {
      unmounted = true;
      unsubscribe?.();
    };
  }, [configured, syncWithBackend]);

  const clearError = useCallback(() => setError(null), []);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const fbUser = firebaseUserRef.current;
    if (!fbUser) {
      return null;
    }
    try {
      return await fbUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setError(null);
    interactiveSignInUidRef.current = true;
    try {
      const { signInWithGoogleAccount } = await loadFirebaseClient();
      const fbUser = await signInWithGoogleAccount();
      firebaseUserRef.current = fbUser;
      return await syncWithBackend(fbUser, false);
    } catch (err) {
      setError(mapAuthErrorMessage(err));
      return false;
    } finally {
      interactiveSignInUidRef.current = false;
    }
  }, [syncWithBackend]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setError(null);
      interactiveSignInUidRef.current = true;
      try {
        const { signInWithEmailAccount } = await loadFirebaseClient();
        const fbUser = await signInWithEmailAccount(email, password);
        firebaseUserRef.current = fbUser;
        return await syncWithBackend(fbUser, false);
      } catch (err) {
        setError(mapAuthErrorMessage(err));
        return false;
      } finally {
        interactiveSignInUidRef.current = false;
      }
    },
    [syncWithBackend],
  );

  const registerWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName?: string;
    }): Promise<boolean> => {
      setError(null);
      interactiveSignInUidRef.current = true;
      try {
        const { registerWithEmailAccount } = await loadFirebaseClient();
        const fbUser = await registerWithEmailAccount(params);
        firebaseUserRef.current = fbUser;
        return await syncWithBackend(fbUser, false);
      } catch (err) {
        setError(mapAuthErrorMessage(err));
        return false;
      } finally {
        interactiveSignInUidRef.current = false;
      }
    },
    [syncWithBackend],
  );

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    setError(null);
    const fbUser = firebaseUserRef.current;
    if (!fbUser) {
      setError("Sign in first before resending a verification email.");
      return false;
    }
    try {
      const { resendVerificationForUser } = await loadFirebaseClient();
      await resendVerificationForUser(fbUser);
      return true;
    } catch (err) {
      setError(mapAuthErrorMessage(err));
      return false;
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    setError(null);
    const fbUser = firebaseUserRef.current;
    if (!fbUser) {
      return false;
    }
    try {
      const { reloadFirebaseUser } = await loadFirebaseClient();
      await reloadFirebaseUser(fbUser);
      return await syncWithBackend(fbUser, true);
    } catch (err) {
      setError(mapAuthErrorMessage(err));
      return false;
    }
  }, [syncWithBackend]);

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setError(null);
    try {
      const { sendPasswordResetForEmail } = await loadFirebaseClient();
      await sendPasswordResetForEmail(email);
      return true;
    } catch (err) {
      setError(mapAuthErrorMessage(err));
      return false;
    }
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    syncSeqRef.current += 1;
    setError(null);
    clearActiveAnalysisResult();
    const { signOutFirebaseAccount } = await loadFirebaseClient();
    await signOutFirebaseAccount();
    firebaseUserRef.current = null;
    setUser(null);
    setAccountPreferences(null);
    setStatus(configured ? "guest" : "unconfigured");
  }, [configured]);

  const deleteAccountData = useCallback(
    async (options?: { password?: string }): Promise<AccountDeletionOutcome> => {
      setError(null);
      const fbUser = firebaseUserRef.current;
      if (!fbUser) {
        return { status: "error", message: "No signed-in account found." };
      }

      const { reauthenticateCurrentUser, signOutFirebaseAccount } = await loadFirebaseClient();
      const targetSessionKey = `user:${fbUser.uid}`;
      const attemptDeletion = async (): Promise<AccountDeletionOutcome> => {
        const token = await fbUser.getIdToken(true);
        await apiDeleteAccount(token);
        syncSeqRef.current += 1;
        clearLocalDataForSession(targetSessionKey);
        clearActiveAnalysisResult();
        await signOutFirebaseAccount().catch(() => undefined);
        firebaseUserRef.current = null;
        setUser(null);
        setAccountPreferences(null);
        setStatus(configured ? "guest" : "unconfigured");
        return { status: "deleted" };
      };

      try {
        return await attemptDeletion();
      } catch (err) {
        if (err instanceof AnalysisApiError && err.code === "REQUIRES_RECENT_AUTH") {
          const providerMethod = user?.authMethod ?? "unknown";
          if (providerMethod === "google.com" || options?.password) {
            try {
              await reauthenticateCurrentUser(fbUser, options);
              return await attemptDeletion();
            } catch (reauthErr) {
              const msg = mapAuthErrorMessage(reauthErr);
              setError(msg);
              return { status: "error", authMethod: providerMethod, message: msg };
            }
          }
          return {
            status: "requires_recent_auth",
            authMethod: providerMethod,
            message: err.message,
          };
        }

        if (err instanceof AnalysisApiError && err.code === "PARTIAL_ACCOUNT_DELETION") {
          syncSeqRef.current += 1;
          clearLocalDataForSession(targetSessionKey);
          clearActiveAnalysisResult();
          await signOutFirebaseAccount().catch(() => undefined);
          firebaseUserRef.current = null;
          setUser(null);
          setAccountPreferences(null);
          setStatus(configured ? "guest" : "unconfigured");
          setError(err.message);
          return { status: "partial_failure", message: err.message };
        }

        const msg = mapAuthErrorMessage(err);
        setError(msg);
        return { status: "error", message: msg };
      }
    },
    [configured, user?.authMethod],
  );

  const syncBackendPreferences = useCallback(
    async (prefs: {
      preferredLanguage?: Language;
      preferredTheme?: "light" | "dark";
      largerReadingText?: boolean;
      autoPlayVoice?: boolean;
    }): Promise<void> => {
      const fbUser = firebaseUserRef.current;
      if (!fbUser) {
        return;
      }
      try {
        const token = await fbUser.getIdToken();
        const updated = await apiUpdatePreferences(token, prefs);
        setUser(updated.user);
        setAccountPreferences(updated.preferences);
      } catch {
        // Local preferences remain usable even if background sync fails
      }
    },
    [],
  );

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      status,
      configured,
      sessionKey,
      user,
      accountPreferences,
      emailVerified: Boolean(user?.emailVerified),
      error,
      clearError,
      getIdToken,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerificationEmail,
      refreshVerificationStatus,
      sendPasswordReset,
      signOut,
      deleteAccountData,
      syncBackendPreferences,
    }),
    [
      status,
      configured,
      sessionKey,
      user,
      accountPreferences,
      error,
      clearError,
      getIdToken,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerificationEmail,
      refreshVerificationStatus,
      sendPasswordReset,
      signOut,
      deleteAccountData,
      syncBackendPreferences,
    ],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

export { AuthContext };
