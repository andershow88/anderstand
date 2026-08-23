// Voice-Service (6.1–6.4): Vorlesen mit Standardstimme + Hintergrundmusik, Stimmenverwaltung,
// Diktat-Token. Audio spielt als Blob-URL; jede Anfrage landet ohne Inhalte im request_log.
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appDatenbank, appSettings } from "./datenbank";
import { requestLogRepository } from "./ki";
import { anhangLesen, anhangLoeschen, dateiSpeichern } from "@/lib/anhaenge";
import { kuerzeAmSatzende, markdownZuKlartext } from "@/core/voice/klartext";
import { audioMimeAusName } from "@/core/voice/audio-mime";
import { FADE_OUT_MS, SoundtrackAutomat, type SoundtrackKonfig } from "@/core/voice/soundtrack";
import { AzureSpeechTts, ElevenLabsTts, FishAudioTts, type VoiceProvider } from "@/core/voice/tts";
import { VoicesRepository } from "@/db/repositories/voices";
import type { VoiceRow } from "@/db/schema";

let repo: VoicesRepository | undefined;

export function voicesRepository(): VoicesRepository {
  repo ??= new VoicesRepository(appDatenbank());
  return repo;
}

export const STIMMEN_KEY = ["voice", "stimmen"] as const;
export const STANDARD_STIMME_KEY = "voice.standard-stimme";

function keyQuelle(provider: string) {
  return () => invoke<string | null>("keychain_get", { provider });
}

export function voiceProviderFuer(providerId: string): VoiceProvider {
  const f = (url: string, init: RequestInit) => tauriFetch(url, init);
  if (providerId === "azure-speech") {
    return new AzureSpeechTts(f, keyQuelle("azure-speech"), () =>
      appSettings()
        .get("provider.azure-speech.region")
        .catch(() => null),
    );
  }
  if (providerId === "elevenlabs") return new ElevenLabsTts(f, keyQuelle("elevenlabs"));
  if (providerId === "fishaudio") return new FishAudioTts(f, keyQuelle("fishaudio"));
  throw new Error(`Der Anbieter „${providerId}" unterstützt kein Vorlesen.`);
}

async function logVoice(provider: string, aktion: string, erfolg: boolean, dauerMs: number) {
  await requestLogRepository()
    .eintragen({
      zeitpunkt: new Date(),
      feature: "voice",
      provider,
      modell: aktion,
      erfolg,
      tokensEingabe: null,
      tokensAusgabe: null,
      tokensCache: null,
      preisUsd: null,
      dauerMs,
    })
    .catch(() => {});
}

export function useStimmen() {
  return useQuery({ queryKey: STIMMEN_KEY, queryFn: () => voicesRepository().liste() });
}

export function useStandardStimme() {
  return useQuery({
    queryKey: ["settings", STANDARD_STIMME_KEY],
    queryFn: async () => {
      const wert = await appSettings()
        .get(STANDARD_STIMME_KEY)
        .catch(() => null);
      const id = Number(wert);
      return Number.isInteger(id) && id > 0 ? id : null;
    },
  });
}

export function useStandardStimmeSetzen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => appSettings().set(STANDARD_STIMME_KEY, String(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", STANDARD_STIMME_KEY] }),
  });
}

async function standardStimme(): Promise<VoiceRow> {
  const alle = await voicesRepository().liste();
  if (alle.length === 0) throw new Error("Keine Stimme vorhanden.");
  const gesetzt = await appSettings()
    .get(STANDARD_STIMME_KEY)
    .catch(() => null);
  const id = Number(gesetzt);
  return (
    alle.find((s) => s.id === id) ?? alle.find((s) => s.provider === "azure-speech") ?? alle[0]
  );
}

/** Text vertonen (Voicestudio „Text vertonen/Download" nutzt das direkt). */
export async function textVertonen(
  text: string,
  stimme: VoiceRow,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const klartext = kuerzeAmSatzende(markdownZuKlartext(text));
  if (!klartext.trim()) throw new Error("Kein vorlesbarer Text.");
  const start = Date.now();
  try {
    const audio = await voiceProviderFuer(stimme.provider).sprich(
      klartext,
      stimme.externeVoiceId,
      signal,
    );
    await logVoice(stimme.provider, "tts", true, Date.now() - start);
    return audio.bytes;
  } catch (fehler) {
    // plugin-http wirft beim Abbruch rohe Strings – Nutzer-Stopp ist kein Fehlschlag
    if (signal?.aborted) throw new DOMException("Abgebrochen", "AbortError");
    await logVoice(stimme.provider, "tts", false, Date.now() - start);
    throw fehler;
  }
}

// ---- Vorlese-Player (ein globaler Zustand wie Merkulys voice.js) ----

interface VorleseZustand {
  /** Kennung des gerade spielenden/ladenden Vorlese-Auftrags (z. B. Nachricht-Id). */
  aktiv: string | null;
  laedt: boolean;
}

type Zuhoerer = (zustand: VorleseZustand) => void;

let audio: HTMLAudioElement | null = null;
let audioUrl: string | null = null;
let soundtrackUrl: string | null = null;
let laufenderAbbruch: AbortController | null = null;
const zuhoerer = new Set<Zuhoerer>();
let zustand: VorleseZustand = { aktiv: null, laedt: false };

const soundtrack = new SoundtrackAutomat((url) => {
  const element = new Audio(url);
  return {
    get volume() {
      return element.volume;
    },
    set volume(wert: number) {
      element.volume = wert;
    },
    get loop() {
      return element.loop;
    },
    set loop(wert: boolean) {
      element.loop = wert;
    },
    play: () => element.play(),
    pause: () => element.pause(),
    setzeZeit: (s) => {
      element.currentTime = s;
    },
  };
});

function melde(neu: VorleseZustand) {
  zustand = neu;
  for (const z of zuhoerer) z(zustand);
}

export function vorleseZustand(): VorleseZustand {
  return zustand;
}

export function vorleseAbonnieren(fn: Zuhoerer): () => void {
  zuhoerer.add(fn);
  return () => zuhoerer.delete(fn);
}

export function stoppeVorlesen(): void {
  laufenderAbbruch?.abort();
  laufenderAbbruch = null;
  soundtrack.stoppen();
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
  }
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  // Soundtrack-Blob erst nach dem Fade-out freigeben, sonst reißt das Ausblenden ab
  const alteSoundtrackUrl = soundtrackUrl;
  if (alteSoundtrackUrl) {
    setTimeout(() => URL.revokeObjectURL(alteSoundtrackUrl), FADE_OUT_MS + 100);
  }
  audio = null;
  audioUrl = null;
  soundtrackUrl = null;
  melde({ aktiv: null, laedt: false });
}

/** Liest einen Text mit der Standardstimme vor; zweiter Aufruf mit gleicher Kennung stoppt. */
export async function vorlesen(kennung: string, markdown: string): Promise<void> {
  if (zustand.aktiv === kennung) {
    stoppeVorlesen();
    return;
  }
  stoppeVorlesen();
  melde({ aktiv: kennung, laedt: true });
  const abbruch = new AbortController();
  laufenderAbbruch = abbruch;
  // Jeder Auftrag prüft nach jedem await, ob er noch der aktuelle ist – ein Klick auf eine
  // andere Nachricht während des Ladens darf den neuen Auftrag nicht mit abräumen.
  const nochAktuell = () => laufenderAbbruch === abbruch && !abbruch.signal.aborted;
  try {
    const stimme = await standardStimme();
    if (!nochAktuell()) return;
    // Hintergrundmusik (6.4): Lied schon vorbereiten, während TTS erzeugt wird
    const lied = await voicesRepository().soundtrackFuer(stimme.id);
    if (!nochAktuell()) return;
    let konfig: SoundtrackKonfig | null = null;
    if (lied) {
      const liedBytes = await anhangLesen(lied.pfad);
      if (!nochAktuell()) return;
      soundtrackUrl = URL.createObjectURL(
        new Blob([liedBytes as BlobPart], { type: audioMimeAusName(lied.pfad) }),
      );
      konfig = {
        url: soundtrackUrl,
        lautstaerke: lied.lautstaerke,
        startModus: lied.startModus as "stimme" | "klick",
      };
      soundtrack.vorbereiten(konfig);
      // Startmodus „klick": sofort in der Nutzer-Geste starten (Autoplay-Regeln)
      if (konfig.startModus === "klick") soundtrack.starten();
    }
    const bytes = await textVertonen(markdown, stimme, abbruch.signal);
    if (!nochAktuell()) return;
    audioUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "audio/mpeg" }));
    const element = new Audio(audioUrl);
    audio = element;
    element.onended = () => {
      if (audio === element) stoppeVorlesen();
    };
    element.onerror = () => {
      if (audio === element) stoppeVorlesen();
    };
    melde({ aktiv: kennung, laedt: false });
    await element.play();
    if (nochAktuell() && konfig && konfig.startModus === "stimme") soundtrack.starten();
  } catch (fehler) {
    // Nur der eigene, noch aktuelle Auftrag darf global aufräumen
    if (laufenderAbbruch === abbruch) stoppeVorlesen();
    if (abbruch.signal.aborted) return;
    if (!(fehler instanceof DOMException && fehler.name === "AbortError")) throw fehler;
  }
}

// ---- Voicestudio (6.3) ----

export async function stimmeKlonen(
  queryClient: import("@tanstack/react-query").QueryClient,
  providerId: string,
  name: string,
  datei: { name: string; mime: string; bytes: Uint8Array },
): Promise<void> {
  const provider = voiceProviderFuer(providerId);
  if (!provider.kannKlonen || !provider.klonen) {
    throw new Error("Dieser Anbieter unterstützt kein Stimmen-Klonen.");
  }
  const start = Date.now();
  const externeId = await provider.klonen(name, datei).catch(async (fehler: unknown) => {
    await logVoice(providerId, "klonen", false, Date.now() - start);
    throw fehler;
  });
  await logVoice(providerId, "klonen", true, Date.now() - start);
  try {
    // Sample unter files/ aufbewahren – Grundlage für „Kopieren" zum anderen Anbieter
    const pfad = await dateiSpeichern(datei.name, datei.bytes);
    await voicesRepository().anlegen({
      name,
      provider: providerId,
      externeVoiceId: externeId,
      samplePfad: pfad,
    });
  } catch (fehler) {
    // Scheitert die lokale Ablage, darf beim Anbieter keine bezahlte Waise zurückbleiben
    await provider.loeschen?.(externeId).catch(() => {});
    throw fehler;
  }
  await queryClient.invalidateQueries({ queryKey: STIMMEN_KEY });
}

export async function stimmeKopieren(
  queryClient: import("@tanstack/react-query").QueryClient,
  stimmeId: number,
  zielProviderId: string,
): Promise<void> {
  const stimme = await voicesRepository().nachId(stimmeId);
  if (!stimme?.samplePfad) {
    throw new Error(
      "Für diese Stimme liegt kein Audio-Sample vor – nur geklonte Stimmen sind kopierbar.",
    );
  }
  const bytes = await anhangLesen(stimme.samplePfad);
  const dateiname = stimme.samplePfad.split("/").pop() ?? "sample.mp3";
  await stimmeKlonen(queryClient, zielProviderId, stimme.name, {
    name: dateiname,
    mime: audioMimeAusName(dateiname),
    bytes,
  });
}

export async function stimmeLoeschen(
  queryClient: import("@tanstack/react-query").QueryClient,
  stimmeId: number,
): Promise<void> {
  const stimme = await voicesRepository().nachId(stimmeId);
  if (!stimme) return;
  const provider = voiceProviderFuer(stimme.provider);
  if (provider.loeschen && !stimme.istSystem) {
    await provider.loeschen(stimme.externeVoiceId);
  }
  const lied = await voicesRepository().soundtrackFuer(stimmeId);
  // Erst die DB, dann die Dateien – Dateifehler hinterlassen höchstens Waisen für den Sweep
  await voicesRepository().loeschen(stimmeId);
  if (stimme.samplePfad) await anhangLoeschen(stimme.samplePfad).catch(() => {});
  if (lied) await anhangLoeschen(lied.pfad).catch(() => {});
  // Standardstimme zurücksetzen, falls sie gerade gelöscht wurde
  const standard = await appSettings()
    .get(STANDARD_STIMME_KEY)
    .catch(() => null);
  if (Number(standard) === stimmeId) await appSettings().set(STANDARD_STIMME_KEY, "");
  await queryClient.invalidateQueries({ queryKey: STIMMEN_KEY });
  await queryClient.invalidateQueries({ queryKey: ["settings", STANDARD_STIMME_KEY] });
}

// ---- Diktat (6.2): Azure-Token für das Speech SDK ----

export async function diktatToken(): Promise<{ token: string; region: string }> {
  const start = Date.now();
  try {
    const ergebnis = await invoke<{ token: string; region: string }>("azure_speech_token");
    await logVoice("azure-speech", "diktat", true, Date.now() - start);
    return ergebnis;
  } catch (fehler) {
    await logVoice("azure-speech", "diktat", false, Date.now() - start);
    throw fehler instanceof Error ? fehler : new Error(String(fehler));
  }
}

// ---- Hintergrundmusik (6.4) ----

/** Lied setzen/ersetzen: alte Datei geht mit, damit keine Waisen unter files/ bleiben. */
export async function soundtrackSpeichern(
  queryClient: import("@tanstack/react-query").QueryClient,
  voiceId: number,
  datei: { name: string; bytes: Uint8Array } | null,
  lautstaerke: number,
  startModus: "stimme" | "klick",
): Promise<void> {
  const repo = voicesRepository();
  if (datei) {
    const vorher = await repo.soundtrackFuer(voiceId);
    const pfad = await dateiSpeichern(datei.name, datei.bytes);
    await repo.soundtrackSetzen(voiceId, { pfad, lautstaerke, startModus });
    if (vorher && vorher.pfad !== pfad) await anhangLoeschen(vorher.pfad).catch(() => {});
  } else {
    await repo.soundtrackEinstellungen(voiceId, lautstaerke, startModus);
  }
  await queryClient.invalidateQueries({ queryKey: STIMMEN_KEY });
}

export async function soundtrackEntfernen(
  queryClient: import("@tanstack/react-query").QueryClient,
  voiceId: number,
): Promise<void> {
  const repo = voicesRepository();
  const lied = await repo.soundtrackFuer(voiceId);
  if (!lied) return;
  await repo.soundtrackEntfernen(voiceId);
  await anhangLoeschen(lied.pfad).catch(() => {});
  await queryClient.invalidateQueries({ queryKey: STIMMEN_KEY });
}
