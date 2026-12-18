"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { DEMO_HISTORY_RECORDS } from "@/data/fixtures";
import { DICTIONARIES, type TranslationDictionary } from "@/i18n/dictionaries";
import type { HistoryRecord, Language } from "@/types/analysis";

export interface UserPreferences {
  language: Language;
  largerText: boolean;
  autoPlayVoice: boolean;
  saveHistory: boolean;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  language: "en",
  largerText: false,
  autoPlayVoice: false,
  saveHistory: false,
};

const PREFS_STORAGE_KEY = "satark-preferences-v1";
const HISTORY_STORAGE_KEY = "satark-history-v1";

interface PreferencesContextValue {
  preferences: UserPreferences;
  t: TranslationDictionary;
  historyItems: HistoryRecord[];
  mounted: boolean;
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
let cachedPrefsRaw: string | null = null;
let cachedPrefs: UserPreferences = DEFAULT_PREFERENCES;
let cachedHistoryRaw: string | null = null;
let cachedHistory: HistoryRecord[] = [];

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

function readPreferences(): UserPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw === cachedPrefsRaw) {
      return cachedPrefs;
    }
    cachedPrefsRaw = raw;
    if (!raw) {
      cachedPrefs = DEFAULT_PREFERENCES;
      return cachedPrefs;
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    cachedPrefs = {
      language: parsed.language === "hi" ? "hi" : "en",
      largerText: Boolean(parsed.largerText),
      autoPlayVoice: Boolean(parsed.autoPlayVoice),
      saveHistory: Boolean(parsed.saveHistory),
    };
    return cachedPrefs;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function readHistory(): HistoryRecord[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw === cachedHistoryRaw) {
      return cachedHistory;
    }
    cachedHistoryRaw = raw;
    if (!raw) {
      cachedHistory = [];
      return cachedHistory;
    }
    const parsed = JSON.parse(raw);
    cachedHistory = Array.isArray(parsed) ? (parsed as HistoryRecord[]) : [];
    return cachedHistory;
  } catch {
    return [];
  }
}

function writePreferences(next: UserPreferences): void {
  try {
    const serialized = JSON.stringify(next);
    cachedPrefsRaw = serialized;
    cachedPrefs = next;
    window.localStorage.setItem(PREFS_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
}

function writeHistory(next: HistoryRecord[]): void {
  try {
    const serialized = JSON.stringify(next);
    cachedHistoryRaw = serialized;
    cachedHistory = next;
    window.localStorage.setItem(HISTORY_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
}

function applyDocumentPreferences(prefs: UserPreferences): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.lang = prefs.language;
  document.documentElement.classList.toggle("reading-large", prefs.largerText);
}

const SERVER_HISTORY: HistoryRecord[] = [];

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false,
  );

  const preferences = useSyncExternalStore(
    subscribe,
    readPreferences,
    () => DEFAULT_PREFERENCES,
  );

  const historyItems = useSyncExternalStore(
    subscribe,
    readHistory,
    () => SERVER_HISTORY,
  );

  useEffect(() => {
    applyDocumentPreferences(readPreferences());

    const onStorage = (event: StorageEvent) => {
      if (event.key === PREFS_STORAGE_KEY || event.key === HISTORY_STORAGE_KEY) {
        applyDocumentPreferences(readPreferences());
        emitChange();
      }
    };

    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const updatePreferences = useCallback(
    (updater: (prev: UserPreferences) => UserPreferences) => {
      const next = updater(readPreferences());
      writePreferences(next);
      applyDocumentPreferences(next);
      emitChange();
    },
    [],
  );

  const setLanguage = useCallback(
    (language: Language) => {
      updatePreferences((prev) => ({ ...prev, language }));
    },
    [updatePreferences],
  );

  const toggleLanguage = useCallback(() => {
    updatePreferences((prev) => ({
      ...prev,
      language: prev.language === "en" ? "hi" : "en",
    }));
  }, [updatePreferences]);

  const setLargerText = useCallback(
    (largerText: boolean) => {
      updatePreferences((prev) => ({ ...prev, largerText }));
    },
    [updatePreferences],
  );

  const setAutoPlayVoice = useCallback(
    (autoPlayVoice: boolean) => {
      updatePreferences((prev) => ({ ...prev, autoPlayVoice }));
    },
    [updatePreferences],
  );

  const setSaveHistory = useCallback(
    (saveHistory: boolean) => {
      updatePreferences((prev) => ({ ...prev, saveHistory }));
    },
    [updatePreferences],
  );

  const addHistoryRecord = useCallback((record: HistoryRecord) => {
    const prefs = readPreferences();
    if (!prefs.saveHistory) {
      return;
    }
    const existing = readHistory();
    writeHistory([record, ...existing].slice(0, 50));
    emitChange();
  }, []);

  const deleteHistoryRecord = useCallback((id: string) => {
    const next = readHistory().filter((item) => item.id !== id);
    writeHistory(next);
    emitChange();
  }, []);

  const clearAllHistory = useCallback(() => {
    writeHistory([]);
    emitChange();
  }, []);

  const loadDemoHistory = useCallback(() => {
    writeHistory([...DEMO_HISTORY_RECORDS]);
    emitChange();
  }, []);

  const deleteAllSavedData = useCallback(() => {
    try {
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      window.sessionStorage.removeItem("satark-last-demo-result");
    } catch {
      // Ignore storage errors
    }
    cachedPrefsRaw = null;
    cachedPrefs = DEFAULT_PREFERENCES;
    cachedHistoryRaw = null;
    cachedHistory = [];
    applyDocumentPreferences(DEFAULT_PREFERENCES);
    emitChange();
  }, []);

  const activeLanguage = mounted ? preferences.language : "en";
  const t = DICTIONARIES[activeLanguage];

  return (
    <PreferencesContext.Provider
      value={{
        preferences: mounted ? preferences : DEFAULT_PREFERENCES,
        t,
        historyItems: mounted ? historyItems : SERVER_HISTORY,
        mounted,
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
      }}
    >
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
