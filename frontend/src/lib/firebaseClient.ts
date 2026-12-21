"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onIdTokenChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type Unsubscribe,
  type User,
} from "firebase/auth";

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export function readFirebaseClientConfig(): FirebaseClientConfig | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim();

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    appId,
  };
}

export function isFirebaseClientConfigured(): boolean {
  return readFirebaseClientConfig() !== null;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseAuthClient(): Auth | null {
  if (typeof window === "undefined") {
    return null;
  }

  const config = readFirebaseClientConfig();
  if (!config) {
    return null;
  }

  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(config);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  return cachedAuth;
}

export function subscribeFirebaseIdToken(
  callback: (user: User | null) => void,
): Unsubscribe {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    return () => undefined;
  }
  return onIdTokenChanged(auth, callback);
}

export async function signInWithGoogleAccount(): Promise<User> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error("Firebase authentication is not configured.");
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signInWithEmailAccount(
  email: string,
  password: string,
): Promise<User> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error("Firebase authentication is not configured.");
  }
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function registerWithEmailAccount(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<User> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error("Firebase authentication is not configured.");
  }
  const credential = await createUserWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password,
  );
  const trimmedName = params.displayName?.trim();
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName.slice(0, 80) }).catch(
      () => undefined,
    );
  }
  await sendEmailVerification(credential.user).catch(() => undefined);
  return credential.user;
}

export async function resendVerificationForUser(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function reloadFirebaseUser(user: User): Promise<User> {
  await reload(user);
  return user;
}

export async function sendPasswordResetForEmail(email: string): Promise<void> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    throw new Error("Firebase authentication is not configured.");
  }
  await sendPasswordResetEmail(auth, email.trim());
}

export async function reauthenticateCurrentUser(
  user: User,
  options?: { password?: string },
): Promise<void> {
  const providerIds = user.providerData.map((p) => p.providerId);
  if (providerIds.includes("google.com")) {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await reauthenticateWithPopup(user, provider);
    return;
  }

  if (options?.password && user.email) {
    const credential = EmailAuthProvider.credential(user.email, options.password);
    await reauthenticateWithCredential(user, credential);
    return;
  }

  throw new Error("Please re-enter your password or sign in again before continuing.");
}

export async function signOutFirebaseAccount(): Promise<void> {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    return;
  }
  await signOut(auth);
}

export type { User as FirebaseClientUser };
