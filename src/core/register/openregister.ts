// Handelsregister (6.6) über openregister.de – REST-Client nach Merkulys OpenRegisterDienst:
// Suche 1 Credit, Details 10 (Echtzeit 20), Gesellschafter 10, Credits-Abfrage kostenlos.
import { ChatFehler } from "../provider/chat";
import type { FetchFn, KeyQuelle } from "../provider/openai";

export const OPENREGISTER_BASIS_URL = "https://api.openregister.de";
export const CREDITS_SUCHE = 1;
export const CREDITS_DETAILS = 10;
export const CREDITS_DETAILS_ECHTZEIT = 20;
export const CREDITS_GESELLSCHAFTER = 10;

/** Firmen-Ids wie „DE-HRB-F1103-267645" – nur validierte Ids erreichen den Request-Pfad. */
const FIRMEN_ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export interface SuchTreffer {
  company_id: string;
  name: string;
  register_number?: string;
  register_type?: string;
  register_court?: string;
  active?: boolean;
  legal_form?: string;
  address?: string;
}

export interface FirmaDetails {
  id: string;
  name?: { name?: string } | string;
  status?: string;
  legal_form?: string;
  register?: { register_number?: string; register_type?: string; register_court?: string };
  address?: {
    street?: string;
    house_number?: string;
    postal_code?: string;
    city?: string;
    formatted_value?: string;
  };
  purpose?: { purpose?: string } | string;
  capital?: { amount?: number; currency?: string };
  representation?: {
    role?: string;
    name?: string;
    natural_person?: { first_name?: string; last_name?: string; city?: string };
    legal_person?: { name?: string };
    authority?: string;
  }[];
  incorporated_at?: string;
  lei?: string;
  indicators?: {
    financial_year?: string | number;
    date?: string;
    balance_sheet_total?: number;
    revenue?: number;
    net_income?: number;
    employees?: number;
    equity?: number;
  }[];
  insolvencies?: { current_status?: string; court?: string; opened_at?: string }[];
}

export interface Gesellschafter {
  type?: string;
  relation_type?: string;
  name?: string;
  nominal_share?: number;
  percentage_share?: number;
  start?: string;
}

export interface CreditsStand {
  /** Verbleibende Credits laut API. */
  remaining_credits?: number;
  used_credits?: number;
  monthly_credits?: number;
}

function fehlerMeldung(status: number): string {
  if (status === 401 || status === 403) {
    return "Der openregister-Key ist ungültig (Einstellungen → Anbieter & Keys).";
  }
  if (status === 402) {
    return "Das Credit-Kontingent bei openregister.de ist aufgebraucht (HTTP 402) – Kontingent unter openregister.de prüfen.";
  }
  if (status === 404) return "Die Firma wurde im Handelsregister nicht gefunden.";
  if (status === 429) return "Zu viele Anfragen an openregister.de – bitte kurz warten.";
  return `openregister.de: HTTP ${status}.`;
}

export class OpenRegisterClient {
  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl: string = OPENREGISTER_BASIS_URL,
  ) {}

  private async get<T>(pfad: string, timeoutMs = 30_000): Promise<T> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        "Für openregister ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).",
      );
    }
    const abbruch = AbortSignal.timeout(timeoutMs);
    let antwort: Response;
    try {
      antwort = await this.fetchFn(`${this.basisUrl}${pfad}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${key.trim()}` },
        signal: abbruch,
      });
    } catch {
      throw new ChatFehler(
        "openregister.de ist nicht erreichbar – bitte Internetverbindung prüfen.",
      );
    }
    if (!antwort.ok) {
      await antwort.body?.cancel().catch(() => {});
      throw new ChatFehler(fehlerMeldung(antwort.status), antwort.status);
    }
    try {
      return (await antwort.json()) as T;
    } catch {
      throw new ChatFehler("openregister.de hat eine unlesbare Antwort geliefert.");
    }
  }

  /** Firmensuche (min. 3 Zeichen, 1 Credit). */
  async suche(begriff: string): Promise<SuchTreffer[]> {
    const q = begriff.trim();
    if (q.length < 3) throw new ChatFehler("Bitte mindestens 3 Zeichen eingeben.");
    const daten = await this.get<{ results?: SuchTreffer[] } | SuchTreffer[]>(
      `/v1/autocomplete/company?query=${encodeURIComponent(q)}`,
    );
    return Array.isArray(daten) ? daten : (daten.results ?? []);
  }

  /** Registerdaten (10 Credits, Echtzeit 20 mit längerem Timeout). */
  async details(firmenId: string, echtzeit = false): Promise<FirmaDetails> {
    if (!FIRMEN_ID_RE.test(firmenId)) throw new ChatFehler("Ungültige Firmen-Id.");
    const query = echtzeit ? "?realtime=true" : "";
    return this.get<FirmaDetails>(`/v1/company/${firmenId}${query}`, echtzeit ? 120_000 : 30_000);
  }

  /** Gesellschafter (10 Credits); best_available ist Pflicht (AG/SE liefern sonst 404). */
  async gesellschafter(firmenId: string): Promise<Gesellschafter[]> {
    if (!FIRMEN_ID_RE.test(firmenId)) throw new ChatFehler("Ungültige Firmen-Id.");
    const daten = await this.get<{ owners?: Gesellschafter[] }>(
      `/v1/company/${firmenId}/owners?best_available=true`,
    );
    return daten.owners ?? [];
  }

  /** Aktueller Verbrauchsstand (kostenlos). */
  credits(): Promise<CreditsStand> {
    return this.get<CreditsStand>("/v1/credits");
  }
}

/** Cent-Beträge der Kennzahlen in EUR-Anzeige (die API liefert Geldwerte in Cent). */
export function centZuEur(cent: number | undefined): string {
  if (cent === undefined || !Number.isFinite(cent)) return "–";
  return (cent / 100).toLocaleString("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
}
