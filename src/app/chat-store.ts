// Laufende Chat-Antworten (Streaming-Zustand) – getrennt vom persistierten Verlauf.
import { create } from "zustand";

export interface LaufendeAntwort {
  sessionId: number;
  text: string;
  abbrechen: () => void;
}

interface ChatZustand {
  laufend: LaufendeAntwort | null;
  fehler: string | null;
  starte: (sessionId: number, abbrechen: () => void) => void;
  delta: (text: string) => void;
  beende: () => void;
  setFehler: (fehler: string | null) => void;
}

export const useChatStore = create<ChatZustand>()((set) => ({
  laufend: null,
  fehler: null,
  starte: (sessionId, abbrechen) =>
    set({ laufend: { sessionId, text: "", abbrechen }, fehler: null }),
  delta: (text) =>
    set((s) => (s.laufend ? { laufend: { ...s.laufend, text: s.laufend.text + text } } : {})),
  beende: () => set({ laufend: null }),
  setFehler: (fehler) => set({ fehler }),
}));
