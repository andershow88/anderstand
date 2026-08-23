import { CheckCircle2Icon, Loader2Icon, XCircleIcon } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ModelleTab } from "@/components/einstellungen/modelle-tab";
import { PersonaTab } from "@/components/einstellungen/persona-tab";
import { PromptsTab } from "@/components/einstellungen/prompts-tab";
import { VorschlaegeTab } from "@/components/einstellungen/vorschlaege-tab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PROVIDER, type Provider, type ProviderId } from "@/core/provider/provider";
import {
  keyLoeschen,
  keySpeichern,
  keyVorhanden,
  verbindungTesten,
  type TestErgebnis,
} from "@/lib/keychain";
import { azureKonfiguration, normalisiereEndpoint } from "@/app/ki";
import { appSettings } from "@/app/datenbank";

type Status = Record<ProviderId, boolean>;

/** Einstellungen (0.5): Tab „Anbieter & Keys". Weitere Tabs folgen mit 1.3/1.7/6.x. */
export function EinstellungenScreen() {
  const [vorhanden, setVorhanden] = useState<Partial<Status>>({});

  const laden = useCallback(async () => {
    const eintraege = await Promise.all(
      PROVIDER.map(async (p) => [p.id, await keyVorhanden(p.id).catch(() => false)] as const),
    );
    setVorhanden(Object.fromEntries(eintraege));
  }, []);

  useEffect(() => {
    // Async-Laden beim Öffnen des Screens; setState erfolgt erst nach dem await.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Datenabruf, kein synchroner Setter
    void laden();
  }, [laden]);

  return (
    <section className="flex flex-1 flex-col gap-6 overflow-y-auto px-8 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Einstellungen</h1>
      </header>
      <Tabs defaultValue="anbieter" className="flex min-h-0 flex-col gap-4">
        <TabsList>
          <TabsTrigger value="anbieter">Anbieter &amp; Keys</TabsTrigger>
          <TabsTrigger value="modelle">Modelle</TabsTrigger>
          <TabsTrigger value="buetti">Bütti</TabsTrigger>
          <TabsTrigger value="prompts">Prompts</TabsTrigger>
          <TabsTrigger value="vorschlaege">Vorschläge</TabsTrigger>
        </TabsList>
        <TabsContent value="anbieter" className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            API-Keys liegen ausschließlich im macOS-Schlüsselbund.
          </p>
          <div className="grid max-w-3xl gap-4">
            {PROVIDER.map((provider) => (
              <ProviderCard
                key={provider.id}
                provider={provider}
                keyHinterlegt={vorhanden[provider.id] ?? false}
                onAktualisiert={laden}
              />
            ))}
          </div>
        </TabsContent>
        <TabsContent value="modelle">
          <ModelleTab />
        </TabsContent>
        <TabsContent value="buetti">
          <PersonaTab />
        </TabsContent>
        <TabsContent value="prompts">
          <PromptsTab />
        </TabsContent>
        <TabsContent value="vorschlaege">
          <VorschlaegeTab />
        </TabsContent>
      </Tabs>
    </section>
  );
}

function ProviderCard({
  provider,
  keyHinterlegt,
  onAktualisiert,
}: {
  provider: Provider;
  keyHinterlegt: boolean;
  onAktualisiert: () => Promise<void>;
}) {
  const [key, setKey] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [apiVersion, setApiVersion] = useState("");
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [test, setTest] = useState<TestErgebnis | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const feldId = useId();
  const istAzure = provider.id === "azure-openai";
  const istAzureSpeech = provider.id === "azure-speech";
  const [region, setRegion] = useState("");

  useEffect(() => {
    if (istAzure) {
      void azureKonfiguration().then(({ endpoint, apiVersion }) => {
        setEndpoint(endpoint ?? "");
        setApiVersion(apiVersion);
      });
    }
    if (istAzureSpeech) {
      void appSettings()
        .get("provider.azure-speech.region")
        .then((wert) => setRegion(wert ?? ""))
        .catch(() => {});
    }
  }, [istAzure, istAzureSpeech]);

  async function aktion(arbeit: () => Promise<void>) {
    setBeschaeftigt(true);
    setFehler(null);
    try {
      await arbeit();
      await onAktualisiert();
    } catch (error) {
      setFehler(error instanceof Error ? error.message : String(error));
    } finally {
      setBeschaeftigt(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base">{provider.name}</CardTitle>
          <p className="text-xs text-muted-foreground">{provider.zweck}</p>
        </div>
        <Badge variant={keyHinterlegt ? "default" : "secondary"}>
          {keyHinterlegt ? "Key hinterlegt" : "Kein Key"}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {istAzureSpeech && (
          <Input
            aria-label="Azure-Speech-Region"
            placeholder="Region, z. B. germanywestcentral"
            className="select-text font-mono text-xs"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            onBlur={() => {
              void appSettings().set("provider.azure-speech.region", region.trim().toLowerCase());
            }}
          />
        )}
        {istAzure && (
          <div className="grid grid-cols-[1fr_180px] gap-2">
            <Input
              aria-label="Azure-Endpoint"
              placeholder="https://<ressource>.openai.azure.com/"
              className="select-text font-mono text-xs"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              onBlur={() => {
                void appSettings().set(
                  "provider.azure-openai.endpoint",
                  normalisiereEndpoint(endpoint) ?? "",
                );
              }}
            />
            <Input
              aria-label="Azure api-version"
              placeholder="api-version"
              className="select-text font-mono text-xs"
              value={apiVersion}
              onChange={(e) => setApiVersion(e.target.value)}
              onBlur={() => {
                void appSettings().set("provider.azure-openai.api-version", apiVersion.trim());
              }}
            />
          </div>
        )}
        <div className="flex gap-2">
          <label htmlFor={feldId} className="sr-only">
            API-Key für {provider.name}
          </label>
          <Input
            id={feldId}
            type="password"
            autoComplete="off"
            placeholder={provider.keyPlatzhalter}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            className="select-text"
          />
          <Button
            disabled={beschaeftigt || !key.trim()}
            onClick={() =>
              aktion(async () => {
                await keySpeichern(provider.id, key.trim());
                setKey("");
                setTest(null);
              })
            }
          >
            Speichern
          </Button>
          {keyHinterlegt && (
            <Button
              variant="outline"
              disabled={beschaeftigt}
              onClick={() =>
                aktion(async () => {
                  await keyLoeschen(provider.id);
                  setTest(null);
                })
              }
            >
              Löschen
            </Button>
          )}
          {provider.testbar && (
            <Button
              variant="secondary"
              disabled={beschaeftigt || !keyHinterlegt}
              onClick={() =>
                aktion(async () => {
                  setTest(await verbindungTesten(provider.id));
                })
              }
            >
              {beschaeftigt ? <Loader2Icon className="animate-spin" /> : null}
              Verbindung testen
            </Button>
          )}
        </div>
        {test && (
          <p
            className={`flex items-center gap-1.5 text-sm ${test.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}
            role="status"
          >
            {test.ok ? <CheckCircle2Icon className="size-4" /> : <XCircleIcon className="size-4" />}
            {test.meldung}
            {test.status !== null && ` · ${test.dauer_ms} ms`}
          </p>
        )}
        {fehler && (
          <p className="text-sm text-destructive" role="alert">
            {fehler}
          </p>
        )}
        {provider.testbar || (
          <p className="text-xs text-muted-foreground">
            Verbindungstest folgt mit den Voice-/Register-Funktionen (6.x).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
