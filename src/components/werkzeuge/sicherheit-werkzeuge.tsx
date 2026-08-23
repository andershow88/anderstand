// Werkzeuge „Sicherheit & Datenschutz" (5.3/5.5): Verschlüsseln, Metadaten, Hash, Passwörter.
import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AusfuehrenButton, DateiFeld, WerkzeugKarte } from "./rahmen";
import { basisname, ergebnisSpeichern, useLauf, type GewaehlteDatei } from "./lauf";
import {
  pdfEntschluesseln,
  pdfKomprimieren,
  pdfVerschluesseln,
  useExterneWerkzeuge,
} from "@/app/werkzeuge";
import { pdfInfo, pdfMetadatenEntfernen } from "@/core/werkzeuge/pdf";
import { hashBerechnen } from "@/core/werkzeuge/hash";
import { md5Hex } from "@/core/werkzeuge/md5";
import { passwoerterErzeugen, passwortErzeugen } from "@/core/werkzeuge/passwort";

function KopierWert({ wert, kennzeichnung }: { wert: string; kennzeichnung: string }) {
  const [kopiert, setKopiert] = useState(false);
  return (
    <button
      type="button"
      className="flex w-full items-center gap-2 rounded border bg-muted/40 px-2 py-1 text-left font-mono text-xs hover:bg-accent"
      aria-label={`${kennzeichnung} kopieren`}
      onClick={() => {
        void navigator.clipboard.writeText(wert);
        setKopiert(true);
        setTimeout(() => setKopiert(false), 1200);
      }}
    >
      <span className="min-w-0 flex-1 truncate select-text">{wert}</span>
      {kopiert ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
    </button>
  );
}

export function VerschluesselnWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [passwort, setPasswort] = useState("");
  const [genutzt, setGenutzt] = useState<string | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const extern = useExterneWerkzeuge();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="PDF verschlüsseln"
      beschreibung="AES-256 über qpdf. Ohne Passwort wird ein sicheres 16-Zeichen-Passwort erzeugt."
      fehler={fehler}
    >
      {extern.data && !extern.data.qpdf && (
        <p className="text-xs text-amber-600 dark:text-amber-500">
          qpdf ist nicht installiert (`brew install qpdf`) – das Werkzeug meldet das beim Start.
        </p>
      )}
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <Input
        className="select-text"
        type="text"
        aria-label="Passwort (leer = automatisch)"
        placeholder="Passwort (leer = automatisch erzeugen)"
        value={passwort}
        onChange={(e) => setPasswort(e.target.value)}
      />
      {genutzt && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">
            Verwendetes Passwort – getrennt vom PDF weitergeben:
          </p>
          <KopierWert wert={genutzt} kennzeichnung="Passwort" />
        </div>
      )}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const verwendet = passwort || passwortErzeugen({ laenge: 16, sonderzeichen: true });
            const pdf = await pdfVerschluesseln(datei.bytes, verwendet);
            setGenutzt(verwendet);
            await ergebnisSpeichern(
              `${basisname(datei.name)}_verschluesselt.pdf`,
              "PDF",
              ["pdf"],
              pdf,
            );
          })
        }
      >
        Verschlüsseln
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function EntschluesselnWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [passwort, setPasswort] = useState("");
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="PDF entschlüsseln"
      beschreibung="Entfernt den Passwortschutz dauerhaft (qpdf)."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <Input
        className="select-text"
        type="password"
        aria-label="Passwort"
        placeholder="Passwort des PDFs"
        value={passwort}
        onChange={(e) => setPasswort(e.target.value)}
      />
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei || !passwort}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await pdfEntschluesseln(datei.bytes, passwort);
            await ergebnisSpeichern(
              `${basisname(datei.name)}_entschluesselt.pdf`,
              "PDF",
              ["pdf"],
              pdf,
            );
          })
        }
      >
        Entschlüsseln
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function KomprimierenWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [ersparnis, setErsparnis] = useState<string | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const extern = useExterneWerkzeuge();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="PDF komprimieren"
      beschreibung="Ghostscript (/ebook): Bilder werden neu abgetastet – oft deutlich kleiner."
      fehler={fehler}
    >
      {extern.data && !extern.data.ghostscript && (
        <p className="text-xs text-amber-600 dark:text-amber-500">
          Ghostscript ist nicht installiert (`brew install ghostscript`).
        </p>
      )}
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      {ersparnis && <p className="text-xs text-muted-foreground">{ersparnis}</p>}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await pdfKomprimieren(datei.bytes);
            const vorher = datei.bytes.byteLength;
            const prozent = vorher > 0 ? Math.round((1 - pdf.byteLength / vorher) * 100) : 0;
            setErsparnis(
              `${(vorher / 1024).toFixed(0)} KB → ${(pdf.byteLength / 1024).toFixed(0)} KB (−${prozent} %)`,
            );
            await ergebnisSpeichern(
              `${basisname(datei.name)}_komprimiert.pdf`,
              "PDF",
              ["pdf"],
              pdf,
            );
          })
        }
      >
        Komprimieren
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function MetadatenWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Metadaten anzeigen & entfernen"
      beschreibung="Titel, Autor, Erstellungsdatum u. a. einsehen und dauerhaft löschen."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      {info && <pre className="rounded bg-muted/40 p-2 text-xs whitespace-pre-wrap">{info}</pre>}
      <div className="flex gap-2">
        <AusfuehrenButton
          beschaeftigt={beschaeftigt}
          disabled={!datei}
          onClick={() =>
            void ausfuehren(async () => {
              const i = await pdfInfo(datei.bytes);
              setInfo(
                [
                  `Seiten: ${i.seiten}`,
                  `Titel: ${i.titel ?? "–"}`,
                  `Autor: ${i.autor ?? "–"}`,
                  `Betreff: ${i.betreff ?? "–"}`,
                  `Erzeugt mit: ${i.ersteller ?? "–"} / ${i.produzent ?? "–"}`,
                  `Erstellt: ${i.erstelltAm?.toLocaleString("de-DE") ?? "–"}`,
                  `Geändert: ${i.geaendertAm?.toLocaleString("de-DE") ?? "–"}`,
                ].join("\n"),
              );
            })
          }
        >
          Anzeigen
        </AusfuehrenButton>
        <Button
          variant="outline"
          disabled={!datei || beschaeftigt}
          onClick={() =>
            void ausfuehren(async () => {
              const pdf = await pdfMetadatenEntfernen(datei.bytes);
              await ergebnisSpeichern(`${basisname(datei.name)}_clean.pdf`, "PDF", ["pdf"], pdf);
            })
          }
        >
          Metadaten entfernen
        </Button>
      </div>
    </WerkzeugKarte>
  );
}

export function HashWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [hashes, setHashes] = useState<{ name: string; wert: string }[] | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Datei-Hash berechnen"
      beschreibung="MD5, SHA-1 und SHA-256 – z. B. für den Vergleich mit Hash-Listen."
      fehler={fehler}
    >
      <DateiFeld akzeptiert="*" dateien={dateien} onDateien={setDateien} />
      {hashes && (
        <div className="flex flex-col gap-1.5">
          {hashes.map((h) => (
            <div key={h.name} className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-xs text-muted-foreground">{h.name}</span>
              <KopierWert wert={h.wert} kennzeichnung={h.name} />
            </div>
          ))}
        </div>
      )}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            // Spinner erst rendern lassen – MD5 rechnet synchron
            await new Promise((r) => setTimeout(r, 0));
            setHashes([
              { name: "MD5", wert: md5Hex(datei.bytes) },
              { name: "SHA-1", wert: await hashBerechnen(datei.bytes, "SHA-1") },
              { name: "SHA-256", wert: await hashBerechnen(datei.bytes, "SHA-256") },
            ]);
          })
        }
      >
        Berechnen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function PasswortWerkzeug() {
  const [laenge, setLaenge] = useState(16);
  const [anzahl, setAnzahl] = useState(5);
  const [sonderzeichen, setSonderzeichen] = useState(true);
  const [passwoerter, setPasswoerter] = useState<string[]>([]);
  return (
    <WerkzeugKarte
      titel="Passwort-Generator"
      beschreibung="Verwechslungsarme Zeichen (ohne l/I/O/0/1), kryptografisch sicherer Zufall."
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs">
          Länge
          <Input
            type="number"
            className="w-20"
            min={8}
            max={64}
            value={laenge}
            onChange={(e) => setLaenge(Number(e.target.value))}
            aria-label="Länge"
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          Anzahl
          <Input
            type="number"
            className="w-20"
            min={1}
            max={10}
            value={anzahl}
            onChange={(e) => setAnzahl(Number(e.target.value))}
            aria-label="Anzahl"
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          Sonderzeichen
          <Switch
            checked={sonderzeichen}
            onCheckedChange={setSonderzeichen}
            aria-label="Sonderzeichen verwenden"
          />
        </label>
      </div>
      {passwoerter.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Klicken kopiert in die Zwischenablage:</p>
          {passwoerter.map((p, i) => (
            <KopierWert key={i} wert={p} kennzeichnung={`Passwort ${i + 1}`} />
          ))}
        </div>
      )}
      <AusfuehrenButton
        beschaeftigt={false}
        onClick={() => setPasswoerter(passwoerterErzeugen(anzahl, { laenge, sonderzeichen }))}
      >
        Erzeugen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}
