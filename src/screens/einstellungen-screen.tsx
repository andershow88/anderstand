import { CheckCircle2Icon, Loader2Icon, XCircleIcon } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PROVIDER, type Provider, type ProviderId } from "@/core/provider/provider";
import {
  keyLoeschen,
  keySpeichern,
  keyVorhanden,
  verbindungTesten,
  type TestErgebnis,
} from "@/lib/keychain";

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
        <p className="text-sm text-muted-foreground">
          Anbieter &amp; Keys — API-Keys liegen ausschließlich im macOS-Schlüsselbund.
        </p>
      </header>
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
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [test, setTest] = useState<TestErgebnis | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const feldId = useId();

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
            Verbindungstest folgt mit den Adaptern (Aufgabe 1.4/6.x).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
