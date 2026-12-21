"use client";

import { useSyncExternalStore } from "react";
import type { LiveAnalysisResult } from "@/types/analysis";

interface ActiveAnalysisSnapshot {
  result: LiveAnalysisResult | null;
  ownerKey: string;
}

let snapshot: ActiveAnalysisSnapshot = {
  result: null,
  ownerKey: "guest",
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setActiveAnalysisResult(
  result: LiveAnalysisResult,
  ownerKey = "guest",
): void {
  snapshot = {
    result,
    ownerKey,
  };
  notify();
}

export function getActiveAnalysisSnapshot(): ActiveAnalysisSnapshot {
  return snapshot;
}

export function getActiveAnalysisResult(expectedOwnerKey?: string): LiveAnalysisResult | null {
  if (!snapshot.result) {
    return null;
  }
  if (expectedOwnerKey && snapshot.ownerKey !== expectedOwnerKey) {
    return null;
  }
  return snapshot.result;
}

export function clearActiveAnalysisResult(): void {
  if (snapshot.result === null && snapshot.ownerKey === "guest") {
    return;
  }
  snapshot = {
    result: null,
    ownerKey: "guest",
  };
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useActiveAnalysisResult(expectedOwnerKey?: string): LiveAnalysisResult | null {
  const current = useSyncExternalStore(
    subscribe,
    getActiveAnalysisSnapshot,
    getActiveAnalysisSnapshot,
  );
  if (!current.result) {
    return null;
  }
  if (expectedOwnerKey && current.ownerKey !== expectedOwnerKey) {
    return null;
  }
  return current.result;
}
