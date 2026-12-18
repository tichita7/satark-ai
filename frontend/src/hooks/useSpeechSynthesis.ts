"use client";

import { useCallback, useEffect, useState } from "react";
import type { Language } from "@/types/analysis";

interface SpeechState {
  speaking: boolean;
  supported: boolean;
  fallbackNotice: boolean;
}

export function useSpeechSynthesis() {
  const [state, setState] = useState<SpeechState>({
    speaking: false,
    supported: true,
    fallbackNotice: false,
  });

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setState((prev) => ({ ...prev, speaking: false }));
  }, []);

  const speak = useCallback((text: string, language: Language) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setState({ speaking: false, supported: false, fallbackNotice: true });
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    let usedFallback = false;

    if (language === "hi") {
      const hindiVoice =
        voices.find((v) => v.lang.toLowerCase() === "hi-in") ??
        voices.find((v) => v.lang.toLowerCase().startsWith("hi"));
      if (hindiVoice) {
        utterance.voice = hindiVoice;
        utterance.lang = hindiVoice.lang;
      } else {
        utterance.lang = "hi-IN";
        usedFallback = true;
      }
    } else {
      const englishVoice =
        voices.find((v) => v.lang.toLowerCase() === "en-in") ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (englishVoice) {
        utterance.voice = englishVoice;
        utterance.lang = englishVoice.lang;
      } else {
        utterance.lang = "en-IN";
      }
    }

    utterance.rate = 0.96;
    utterance.onend = () => {
      setState((prev) => ({ ...prev, speaking: false }));
    };
    utterance.onerror = () => {
      setState((prev) => ({ ...prev, speaking: false }));
    };

    setState({
      speaking: true,
      supported: true,
      fallbackNotice: usedFallback,
    });

    synth.speak(utterance);
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    speaking: state.speaking,
    supported: state.supported,
    fallbackNotice: state.fallbackNotice,
    speak,
    stop,
  };
}
