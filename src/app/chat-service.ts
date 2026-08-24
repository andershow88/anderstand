// Chat-Orchestrierung (1.2): Nutzernachricht speichern → Antwort streamen → Ergebnis persistieren.
import type { QueryClient } from "@tanstack/react-query";
import { useChatStore } from "./chat-store";
import { modelleRepository, STANDARD_MODELL_KEY } from "./modelle";
import { appSettings } from "./datenbank";
import { ladePersona } from "./persona";
import { chatProviderMitProtokoll, websucheProviderMitProtokoll } from "./ki";
import { sessionsRepository, VERLAEUFE_KEY } from "./verlaeufe";
import type { ChatBild, ChatNachricht, KiProvider } from "@/core/provider/chat";
import { anhangSpeichern, type NeuerBildAnhang } from "@/lib/anhaenge";
import type { Kanal } from "@/db/repositories/sessions";

/** Rückfall, solange keine Modelle verwaltet sind. */
export const STANDARD_MODELL = "gpt-5.5-2026-04-23";

/** Gewähltes Modell (settings) samt Provider aus der Modellverwaltung auflösen. */
export async function aktivesModell(): Promise<{ technischerName: string; provider: string }> {
  const gewaehlt = await appSettings()
    .get(STANDARD_MODELL_KEY)
    .catch(() => null);
  const aktive = await modelleRepository()
    .aktiveTextmodelle()
    .catch(() => []);
  // Setting hält die Modell-ID; alte Installationen haben noch den technischen Namen
  const treffer =
    aktive.find((m) => String(m.id) === gewaehlt) ??
    aktive.find((m) => m.technischerName === gewaehlt) ??
    aktive[0];
  return treffer
    ? { technischerName: treffer.technischerName, provider: treffer.provider }
    : { technischerName: STANDARD_MODELL, provider: "openai" };
}

/** Dev-Umleitung auf einen lokalen SSE-Mock (nur im Entwicklungsmodus wirksam). */
async function aktiverProvider(): Promise<KiProvider> {
  if (import.meta.env.DEV) {
    const mockUrl = window.localStorage.getItem("anderstand.dev.chatMockUrl");
    if (mockUrl) {
      const { OpenAiProvider } = await import("@/core/provider/openai");
      const { mitProtokoll } = await import("@/core/provider/protokoll");
      const { requestLogRepository } = await import("./ki");
      return mitProtokoll(
        new OpenAiProvider(
          (url, init) => window.fetch(url, init),
          async () => "sk-mock",
          mockUrl,
        ),
        "chat",
        (eintrag) => requestLogRepository().eintragen(eintrag),
      );
    }
  }
  return chatProviderMitProtokoll("openai", "chat");
}

/** Adapter je Anbieter (1.4): openai, azure-openai, gemini, xai – mit Anfrage-Protokoll. */
function providerFuer(providerId: string, kanal: Kanal): KiProvider {
  // request_log-Feature folgt dem Kanal (chat, dokument, url, witz, wissensbasis)
  return chatProviderMitProtokoll(providerId, kanal);
}

export interface SendeErgebnis {
  sessionId: number;
}

/**
 * Sendet eine Nutzernachricht: legt bei Bedarf die Session an, streamt die Antwort in den
 * Chat-Store und persistiert am Ende die Assistentennachricht samt Tokens/Preis.
 */
export async function sendeNachricht(
  queryClient: QueryClient,
  kanal: Kanal,
  sessionId: number | null,
  text: string,
  bilder: NeuerBildAnhang[] = [],
  websuche = false,
  titelOverride?: string,
  onSessionErstellt?: (id: number) => void,
): Promise<SendeErgebnis> {
  const { technischerName: modell, provider: providerId } = await aktivesModell();
  const repo = sessionsRepository();
  const store = useChatStore.getState();
  const inhalt = text.trim();
  if (!inhalt) throw new Error("Leere Nachricht.");
  if (useChatStore.getState().laufend) throw new Error("Es läuft bereits eine Antwort.");
  // Die Websuche läuft immer über die OpenAI-Responses-API – fremde Modellnamen lehnt sie ab
  if (websuche && providerId !== "openai") {
    throw new Error("Websuche ist nur mit einem OpenAI-Modell möglich (Einstellungen → Modelle).");
  }

  const id = sessionId ?? (await repo.erstellen(kanal, titelOverride ?? inhalt));
  if (sessionId === null) onSessionErstellt?.(id);
  const userNachrichtId = await repo.nachrichtAnhaengen(id, { rolle: "user", inhalt });
  // Bilder unter files/ ablegen; in der DB nur Metadaten (docs/02 §3)
  for (const bild of bilder) {
    try {
      const pfad = await anhangSpeichern(bild);
      await repo.anhangSpeichern(userNachrichtId, {
        dateiname: bild.dateiname,
        mime: bild.mime,
        groesseBytes: bild.groesseBytes,
        pfad,
      });
    } catch (fehler) {
      console.warn("Anhang konnte nicht gespeichert werden:", fehler);
    }
  }
  await queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY });
  await queryClient.invalidateQueries({ queryKey: ["nachrichten", id] });

  const verlauf = await repo.nachrichten(id);
  const persona = await ladePersona();
  const chatBilder: ChatBild[] = bilder.map((b) => ({ mime: b.mime, base64: b.base64 }));
  // Nach Merkuly gehen Bilder nur mit der AKTUELLEN Nachricht an den Anbieter, nie der Verlauf
  const nachrichten: ChatNachricht[] = [
    { rolle: "system", inhalt: persona.systemprompt },
    ...verlauf.map((n) => ({
      rolle: n.rolle as ChatNachricht["rolle"],
      inhalt: n.inhalt,
      ...(n.id === userNachrichtId && chatBilder.length > 0 ? { bilder: chatBilder } : {}),
    })),
  ];

  const controller = new AbortController();
  store.starte(id, () => controller.abort());

  const provider =
    import.meta.env.DEV && window.localStorage.getItem("anderstand.dev.chatMockUrl")
      ? await aktiverProvider()
      : websuche
        ? websucheProviderMitProtokoll()
        : providerFuer(providerId, kanal);
  let antwort = "";
  try {
    for await (const ereignis of provider.chat(nachrichten, {
      modell,
      signal: controller.signal,
    })) {
      if (ereignis.art === "delta") {
        antwort += ereignis.text;
        useChatStore.getState().delta(ereignis.text);
      } else {
        await repo.nachrichtAnhaengen(id, {
          rolle: "assistant",
          inhalt: antwort,
          modell,
          provider: provider.id,
          tokensEingabe: ereignis.verbrauch?.eingabe ?? null,
          tokensAusgabe: ereignis.verbrauch?.ausgabe ?? null,
          tokensCache: ereignis.verbrauch?.cacheTreffer ?? null,
          preisUsd: null, // Preis steht im request_log; hier zählt die Anzeige aus Tokens
          quellen:
            ereignis.quellen && ereignis.quellen.length > 0
              ? JSON.stringify(ereignis.quellen)
              : null,
        });
      }
    }
  } catch (fehler) {
    const abgebrochen = fehler instanceof DOMException && fehler.name === "AbortError";
    if (antwort.trim()) {
      // Teilantwort behalten (Stopp-Knopf): als Assistentennachricht sichern
      await repo.nachrichtAnhaengen(id, {
        rolle: "assistant",
        inhalt: antwort,
        modell,
        provider: provider.id,
      });
    }
    if (!abgebrochen) {
      useChatStore
        .getState()
        .setFehler(fehler instanceof Error ? fehler.message : "Unbekannter Fehler.");
    }
  } finally {
    useChatStore.getState().beende();
    await queryClient.invalidateQueries({ queryKey: ["nachrichten", id] });
    await queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY });
  }
  return { sessionId: id };
}
