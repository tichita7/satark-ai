import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost:3000",
});

function assignGlobal(key: string, value: unknown): void {
  Object.defineProperty(globalThis, key, {
    value,
    configurable: true,
    writable: true,
  });
}

assignGlobal("window", dom.window);
assignGlobal("self", dom.window);
assignGlobal("document", dom.window.document);
assignGlobal("navigator", dom.window.navigator);
assignGlobal("localStorage", dom.window.localStorage);
assignGlobal("sessionStorage", dom.window.sessionStorage);
assignGlobal("requestIdleCallback", (cb: () => void) => setTimeout(cb, 0));
assignGlobal("cancelIdleCallback", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
assignGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
assignGlobal("HTMLElement", dom.window.HTMLElement);
assignGlobal("HTMLInputElement", dom.window.HTMLInputElement);
assignGlobal("HTMLSelectElement", dom.window.HTMLSelectElement);
assignGlobal("Node", dom.window.Node);
assignGlobal("Event", dom.window.Event);
assignGlobal("CustomEvent", dom.window.CustomEvent);
assignGlobal("StorageEvent", dom.window.StorageEvent);
assignGlobal("MouseEvent", dom.window.MouseEvent);
assignGlobal("KeyboardEvent", dom.window.KeyboardEvent);

export class MockSpeechSynthesisUtterance {
  text: string;
  lang = "en-IN";
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

assignGlobal("SpeechSynthesisUtterance", MockSpeechSynthesisUtterance);
