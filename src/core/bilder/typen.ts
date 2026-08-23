// Bildstudio-Typen (3.1/3.2).
import type { ChatBild } from "@/core/provider/chat";
import type { ProviderId } from "@/core/provider/provider";

export type BildGroesse = "auto" | "1024x1024" | "1024x1536" | "1536x1024";
export type BildQualitaet = "auto" | "low" | "medium" | "high";

export interface BildAnfrage {
  modell: string;
  prompt: string;
  groesse: BildGroesse;
  qualitaet: BildQualitaet;
  /** Quellbilder für die Bearbeitung (leer = Neugenerierung). */
  bilder?: readonly ChatBild[];
  /** Maske (nur OpenAI-Edits). */
  maske?: ChatBild | null;
}

export interface BildErgebnis {
  base64: string;
  mime: string;
}

export interface BildProvider {
  id: ProviderId;
  erzeugen(anfrage: BildAnfrage): Promise<BildErgebnis>;
  bearbeiten(anfrage: BildAnfrage): Promise<BildErgebnis>;
  /** Unterstützt der Anbieter Masken bei der Bearbeitung? (Grok: nein) */
  masken: boolean;
}

export class BildFehler extends Error {
  constructor(
    meldung: string,
    public readonly status: number | null = null,
  ) {
    super(meldung);
    this.name = "BildFehler";
  }
}
