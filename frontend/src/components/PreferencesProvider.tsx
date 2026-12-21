"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/AuthProvider";
import { useTheme } from "@/components/ThemeProvider";
import { DEMO_HISTORY_RECORDS } from "@/data/fixtures";
import { DICTIONARIES, type TranslationDictionary } from "@/i18n/dictionaries";
import { safeExternalHref, scrubPiiText } from "@/services/analysisService";
import type { HistoryRecord, Language } from "@/types/analysis";

export interface UserPreferences {
  language: Language;
  largerText: boolean;
  autoPlayVoice: boolean;
  saveHistory: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: "en",
  largerText: false,
  autoPlayVoice: false,
  saveHistory: false,
};

const PREFS_STORAGE_PREFIX = "satark-preferences-v1:";
const HISTORY_STORAGE_PREFIX = "satark-history-v1:";
const LEGACY_PREFS_KEY = "satark-preferences-v1";
const LEGACY_HISTORY_KEY = "satark-history-v1";

export function getPreferencesStorageKey(sessionKey: string): string {
  return `${PREFS_STORAGE_PREFIX}${sessionKey}`;
}

export function getHistoryStorageKey(sessionKey: string): string {
  return `${HISTORY_STORAGE_PREFIX}${sessionKey}`;
}

interface PreferencesContextValue {
  preferences: UserPreferences;
  t: TranslationDictionary;
  historyItems: HistoryRecord[];
  mounted: boolean;
  sessionKey: string;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;
  setLargerText: (enabled: boolean) => void;
  setAutoPlayVoice: (enabled: boolean) => void;
  setSaveHistory: (enabled: boolean) => void;
  addHistoryRecord: (record: HistoryRecord) => void;
  deleteHistoryRecord: (id: string) => void;
  clearAllHistory: () => void;
  loadDemoHistory: () => void;
  deleteAllSavedData: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

const listeners = new Set<() => void>();
const SERVER_HISTORY: HistoryRecord[] = [];
const prefsCache = new Map<string, { raw: string | null; value: UserPreferences }>();
const historyCache = new Map<string, { raw: string | null; value: HistoryRecord[] }>();

function emitChange(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function subscribeMounted(): () => void {
  return () => {};
}

function readPreferencesForSession(sessionKey: string): UserPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_PREFERENCES;
  }
  const key = getPreferencesStorageKey(sessionKey);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = prefsCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.value;
    }
    if (!raw) {
      prefsCache.set(key, { raw: null, value: DEFAULT_PREFERENCES });
      return DEFAULT_PREFERENCES;
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const normalized: UserPreferences = {
      language: parsed.language === "hi" ? "hi" : "en",
      largerText: Boolean(parsed.largerText),
      autoPlayVoice: Boolean(parsed.autoPlayVoice),
      saveHistory: Boolean(parsed.saveHistory),
    };
    prefsCache.set(key, { raw, value: normalized });
    return normalized;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function writePreferencesForSession(sessionKey: string, next: UserPreferences): void {
  const key = getPreferencesStorageKey(sessionKey);
  const raw = JSON.stringify(next);
  prefsCache.set(key, { raw, value: next });
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // Ignore storage errors
  }
}

function isLocalizedCopy(val: unknown): val is { en: string; hi: string } {
  return (
    Boolean(val) &&
    typeof val === "object" &&
    typeof (val as { en?: unknown }).en === "string" &&
    typeof (val as { hi?: unknown }).hi === "string"
  );
}

function sanitizeStoredHistory(parsed: unknown): HistoryRecord[] {
  if (!Array.isArray(parsed)) {
    return [];
  }
  const clean: HistoryRecord[] = [];
  for (const raw of parsed.slice(0, 50)) {
    if (!raw || typeof raw !== "object") {
      continue;
    }
    const item = raw as Partial<HistoryRecord>;
    if (
      typeof item.id !== "string" ||
      typeof item.sanitizedSnippet !== "string" ||
      (item.riskLevel !== "high" &&
        item.riskLevel !== "caution" &&
        item.riskLevel !== "none" &&
        item.riskLevel !== "insufficient") ||
      (item.fixtureKey !== "high" &&
        item.fixtureKey !== "insufficient" &&
        item.fixtureKey !== "none") ||
      !isLocalizedCopy(item.categoryLabel) ||
      !isLocalizedCopy(item.timestampLabel)
    ) {
      continue;
    }

    const sanitizedRecord: HistoryRecord = {
      id: item.id.slice(0, 128),
      riskLevel: item.riskLevel,
      fixtureKey: item.fixtureKey,
      categoryLabel: {
        en: scrubPiiText(item.categoryLabel.en, 80),
        hi: scrubPiiText(item.categoryLabel.hi, 80),
      },
      timestampLabel: {
        en: scrubPiiText(item.timestampLabel.en, 60),
        hi: scrubPiiText(item.timestampLabel.hi, 60),
      },
      sanitizedSnippet: scrubPiiText(item.sanitizedSnippet, 140),
      isDemoFixture: Boolean(item.isDemoFixture),
      inputMode:
        item.inputMode === "text" ||
        item.inputMode === "screenshot" ||
        item.inputMode === "url"
          ? item.inputMode
          : undefined,
      resultLanguage:
        item.resultLanguage === "en" || item.resultLanguage === "hi"
          ? item.resultLanguage
          : undefined,
      scamCategory:
        typeof item.scamCategory === "string"
          ? scrubPiiText(item.scamCategory, 80)
          : item.scamCategory === null
            ? null
            : undefined,
      createdAtIso: typeof item.createdAtIso === "string" ? item.createdAtIso.slice(0, 40) : undefined,
      reportSummary: item.reportSummary
        ? {
            headline: scrubPiiText(item.reportSummary.headline ?? "", 180),
            summary: scrubPiiText(item.reportSummary.summary ?? "", 420),
            warningSigns: Array.isArray(item.reportSummary.warningSigns)
              ? item.reportSummary.warningSigns.slice(0, 4).map((ws) => ({
                  id: String(ws.id ?? "").slice(0, 64),
                  icon: ws.icon,
                  title: scrubPiiText(ws.title ?? "", 100),
                  description: scrubPiiText(ws.description ?? "", 240),
                }))
              : [],
            actions: Array.isArray(item.reportSummary.actions)
              ? item.reportSummary.actions.slice(0, 4).map((act) => ({
                  id: String(act.id ?? "").slice(0, 64),
                  title: scrubPiiText(act.title ?? "", 100),
                  description: scrubPiiText(act.description ?? "", 240),
                }))
              : [],
            actionsToAvoid: Array.isArray(item.reportSummary.actionsToAvoid)
              ? item.reportSummary.actionsToAvoid
                  .slice(0, 4)
                  .map((a) => scrubPiiText(String(a ?? ""), 180))
                  .filter(Boolean)
              : [],
            advisories: Array.isArray(item.reportSummary.advisories)
              ? item.reportSummary.advisories
                  .slice(0, 4)
                  .filter((adv) => safeExternalHref(adv.url) !== null)
                  .map((adv) => ({
                    ...adv,
                    ...(typeof adv.documentTitle === "string"
                      ? { documentTitle: scrubPiiText(adv.documentTitle, 160) }
                      : {}),
                    ...(adv.supportExplanation && isLocalizedCopy(adv.supportExplanation)
                      ? {
                          supportExplanation: {
                            en: scrubPiiText(adv.supportExplanation.en, 240),
                            hi: scrubPiiText(adv.supportExplanation.hi, 240),
                          },
                        }
                      : {}),
                    summary: scrubPiiText(adv.summary ?? "", 360),
                    url: safeExternalHref(adv.url)!,
                  }))
              : [],
            reportingResources: Array.isArray(item.reportSummary.reportingResources)
              ? item.reportSummary.reportingResources
                  .slice(0, 4)
                  .filter((r) => safeExternalHref(r.url) !== null)
              : [],
            uncertaintyNote: scrubPiiText(item.reportSummary.uncertaintyNote ?? "", 240),
          }
        : undefined,
    };

    clean.push(sanitizedRecord);
  }
  return clean;
}

export function clearLocalDataForSession(sessionKey: string): void {
  const prefsKey = getPreferencesStorageKey(sessionKey);
  const historyKey = getHistoryStorageKey(sessionKey);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(prefsKey);
      window.localStorage.removeItem(historyKey);
      window.localStorage.removeItem(LEGACY_PREFS_KEY);
      window.localStorage.removeItem(LEGACY_HISTORY_KEY);
      window.sessionStorage.removeItem("satark-last-demo-result");
    } catch {
      // Ignore storage errors
    }
  }
  prefsCache.delete(prefsKey);
  historyCache.delete(historyKey);
  applyDocumentPreferences(DEFAULT_PREFERENCES);
  emitChange();
}

function readHistoryForSession(sessionKey: string): HistoryRecord[] {
  if (typeof window === "undefined") {
    return SERVER_HISTORY;
  }
  const key = getHistoryStorageKey(sessionKey);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = historyCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.value;
    }
    if (!raw) {
      historyCache.set(key, { raw: null, value: SERVER_HISTORY });
      return SERVER_HISTORY;
    }
    const parsed = sanitizeStoredHistory(JSON.parse(raw));
    historyCache.set(key, { raw, value: parsed });
    return parsed;
  } catch {
    return SERVER_HISTORY;
  }
}

function writeHistoryForSession(sessionKey: string, records: HistoryRecord[]): void {
  const key = getHistoryStorageKey(sessionKey);
  const raw = JSON.stringify(records);
  historyCache.set(key, { raw, value: records });
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // Ignore storage errors
  }
}

function applyDocumentPreferences(prefs: UserPreferences): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.lang = prefs.language === "hi" ? "hi" : "en";
  if (prefs.largerText) {
    root.classList.add("reading-large");
  } else {
    root.classList.remove("reading-large");
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { sessionKey, user, accountPreferences, syncBackendPreferences } = useAuth();
  const { setTheme } = useTheme();
  const syncedAccountIdRef = useRef<string | null>(null);

  const mounted = useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false,
  );

  const preferences = useSyncExternalStore(
    subscribe,
    () => readPreferencesForSession(sessionKey),
    () => DEFAULT_PREFERENCES,
  );

  const historyItems = useSyncExternalStore(
    subscribe,
    () => readHistoryForSession(sessionKey),
    () => SERVER_HISTORY,
  );

  // Clean up unisolated legacy keys from pre-Phase-5 builds on mount
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_PREFS_KEY);
      window.localStorage.removeItem(LEGACY_HISTORY_KEY);
      window.sessionStorage.removeItem("satark-last-demo-result");
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Apply signed-in user's saved account preferences once per sign-in
  useEffect(() => {
    if (!user || !accountPreferences) {
      syncedAccountIdRef.current = null;
      return;
    }
    if (syncedAccountIdRef.current === user.firebaseUid) {
      return;
    }
    syncedAccountIdRef.current = user.firebaseUid;

    const currentLocal = readPreferencesForSession(sessionKey);
    const merged: UserPreferences = {
      ...currentLocal,
      language: user.preferredLanguage,
      largerText: accountPreferences.largerReadingText,
      autoPlayVoice: accountPreferences.autoPlayVoice,
    };
    writePreferencesForSession(sessionKey, merged);
    applyDocumentPreferences(merged);
    setTheme(accountPreferences.preferredTheme);
    emitChange();
  }, [user, accountPreferences, sessionKey, setTheme]);

  useEffect(() => {
    applyDocumentPreferences(readPreferencesForSession(sessionKey));

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === getPreferencesStorageKey(sessionKey) ||
        event.key === getHistoryStorageKey(sessionKey)
      ) {
        applyDocumentPreferences(readPreferencesForSession(sessionKey));
        emitChange();
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [sessionKey]);

  const updatePreferences = useCallback(
    (
      updater: (prev: UserPreferences) => UserPreferences,
      syncPatch?: (next: UserPreferences) => {
        preferredLanguage?: Language;
        largerReadingText?: boolean;
        autoPlayVoice?: boolean;
      },
    ) => {
      const prev = readPreferencesForSession(sessionKey);
      const next = updater(prev);
      writePreferencesForSession(sessionKey, next);
      applyDocumentPreferences(next);
      emitChange();

      if (syncPatch) {
        void syncBackendPreferences(syncPatch(next));
      }
    },
    [sessionKey, syncBackendPreferences],
  );

  const setLanguage = useCallback(
    (language: Language) => {
      updatePreferences(
        (prev) => ({ ...prev, language }),
        (next) => ({ preferredLanguage: next.language }),
      );
    },
    [updatePreferences],
  );

  const toggleLanguage = useCallback(() => {
    updatePreferences(
      (prev) => ({
        ...prev,
        language: prev.language === "en" ? "hi" : "en",
      }),
      (next) => ({ preferredLanguage: next.language }),
    );
  }, [updatePreferences]);

  const setLargerText = useCallback(
    (largerText: boolean) => {
      updatePreferences(
        (prev) => ({ ...prev, largerText }),
        (next) => ({ largerReadingText: next.largerText }),
      );
    },
    [updatePreferences],
  );

  const setAutoPlayVoice = useCallback(
    (autoPlayVoice: boolean) => {
      updatePreferences(
        (prev) => ({ ...prev, autoPlayVoice }),
        (next) => ({ autoPlayVoice: next.autoPlayVoice }),
      );
    },
    [updatePreferences],
  );

  const setSaveHistory = useCallback(
    (saveHistory: boolean) => {
      // Strictly local opt-in setting (never synced to cloud)
      updatePreferences((prev) => ({ ...prev, saveHistory }));
    },
    [updatePreferences],
  );

  const addHistoryRecord = useCallback(
    (record: HistoryRecord) => {
      const prefs = readPreferencesForSession(sessionKey);
      if (!prefs.saveHistory) {
        return;
      }
      const existing = readHistoryForSession(sessionKey).filter(
        (item) => item.id !== record.id,
      );
      writeHistoryForSession(sessionKey, [record, ...existing].slice(0, 50));
      emitChange();
    },
    [sessionKey],
  );

  const deleteHistoryRecord = useCallback(
    (id: string) => {
      const next = readHistoryForSession(sessionKey).filter((item) => item.id !== id);
      writeHistoryForSession(sessionKey, next);
      emitChange();
    },
    [sessionKey],
  );

  const clearAllHistory = useCallback(() => {
    writeHistoryForSession(sessionKey, []);
    emitChange();
  }, [sessionKey]);

  const loadDemoHistory = useCallback(() => {
    const existing = readHistoryForSession(sessionKey);
    const nonDemo = existing.filter((item) => !item.isDemoFixture);
    writeHistoryForSession(sessionKey, [...DEMO_HISTORY_RECORDS, ...nonDemo].slice(0, 50));
    emitChange();
  }, [sessionKey]);

  const deleteAllSavedData = useCallback(() => {
    clearLocalDataForSession(sessionKey);
  }, [sessionKey]);

  const activeLanguage = mounted ? preferences.language : "en";
  const t = DICTIONARIES[activeLanguage];

  const contextValue = useMemo<PreferencesContextValue>(
    () => ({
      preferences: mounted ? preferences : DEFAULT_PREFERENCES,
      t,
      historyItems: mounted ? historyItems : SERVER_HISTORY,
      mounted,
      sessionKey,
      setLanguage,
      toggleLanguage,
      setLargerText,
      setAutoPlayVoice,
      setSaveHistory,
      addHistoryRecord,
      deleteHistoryRecord,
      clearAllHistory,
      loadDemoHistory,
      deleteAllSavedData,
    }),
    [
      mounted,
      preferences,
      t,
      historyItems,
      sessionKey,
      setLanguage,
      toggleLanguage,
      setLargerText,
      setAutoPlayVoice,
      setSaveHistory,
      addHistoryRecord,
      deleteHistoryRecord,
      clearAllHistory,
      loadDemoHistory,
      deleteAllSavedData,
    ],
  );

  return (
    <PreferencesContext.Provider value={contextValue}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within a PreferencesProvider");
  }
  return ctx;
}
