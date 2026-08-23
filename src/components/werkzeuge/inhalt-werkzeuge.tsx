// Werkzeuge „Inhalt & Analyse" (5.1/5.2/5.5): Text, OCR, durchsuchbares PDF, KI-Stichpunkte.
import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/chat/markdown";
import { AusfuehrenButton, DateiFeld, WerkzeugKarte } from "./rahmen";
import { basisname, ergebnisSpeichern, useLauf, type GewaehlteDatei } from "./lauf";
import { kiStichpunkte, ocrErkennen } from "@/app/werkzeuge";
import { extrahiereText } from "@/core/dokumente/extraktion";
import { durchsuchbaresPdf, type OcrZeile } from "@/core/werkzeuge/durchsuchbar";
import { pdfSeitenAlsPng } from "@/lib/pdf-bilder";

function TextErgebnis({ text, dateiname }: { text: string; dateiname: string }) {
  const [kopiert, setKopiert] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <pre className="max-h-64 overflow-y-auto rounded bg-muted/40 p-2 text-xs whitespace-pre-wrap select-text">
        {text}
      </pre>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            setKopiert(true);
            setTimeout(() => setKopiert(false), 1500);
          }}
        >
          {kopiert ? <CheckIcon /> : <CopyIcon />}
          {kopiert ? "Kopiert" : "Kopieren"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            void ergebnisSpeichern(
              `${dateiname}.txt`,
              "Text",
              ["txt"],
              new TextEncoder().encode(text),
            )
          }
        >
          Als .txt speichern
        </Button>
      </div>
    </div>
  );
}

export function TextWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [text, setText] = useState<string | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Text extrahieren"
      beschreibung="Liest den eingebetteten Text aus PDF, DOCX, TXT oder Markdown."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf,.docx,.txt,.md" dateien={dateien} onDateien={setDateien} />
      {text !== null && <TextErgebnis text={text} dateiname={basisname(datei?.name ?? "text")} />}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const ergebnis = await extrahiereText(datei.name, datei.bytes);
            setText(ergebnis.text || "(kein Text gefunden – vermutlich ein Scan, siehe OCR)");
          })
        }
      >
        Extrahieren
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

/** OCR über alle Seiten eines PDFs bzw. ein einzelnes Bild. */
async function ocrDurchlauf(
  datei: GewaehlteDatei,
): Promise<{ zeilen: OcrZeile[][]; text: string }> {
  const istPdf = /\.pdf$/i.test(datei.name);
  const seiten = istPdf
    ? await pdfSeitenAlsPng(datei.bytes, null, 3)
    : [{ seite: 1, bytes: datei.bytes, breite: 0, hoehe: 0 }];
  const zeilen: OcrZeile[][] = [];
  const teile: string[] = [];
  for (const seite of seiten) {
    const erkannt = await ocrErkennen(seite.bytes);
    zeilen.push(erkannt);
    const konfidenz =
      erkannt.length > 0
        ? Math.round((erkannt.reduce((s, z) => s + z.konfidenz, 0) / erkannt.length) * 100)
        : 0;
    teile.push(
      `--- Seite ${seite.seite} (Erkennungskonfidenz: ${konfidenz} %) ---\n${erkannt
        .map((z) => z.text)
        .join("\n")}`,
    );
  }
  return { zeilen, text: teile.join("\n\n") };
}

export function OcrWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [text, setText] = useState<string | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="OCR – Text erkennen"
      beschreibung="macOS Vision liest gescannte PDFs und Bilder (Deutsch/Englisch, komplett lokal)."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf,.png,.jpg,.jpeg" dateien={dateien} onDateien={setDateien} />
      {text !== null && <TextErgebnis text={text} dateiname={basisname(datei?.name ?? "ocr")} />}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const ergebnis = await ocrDurchlauf(datei);
            setText(ergebnis.text);
          })
        }
      >
        Text erkennen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function DurchsuchbarWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Durchsuchbares PDF"
      beschreibung="Legt den per OCR erkannten Text unsichtbar über den Scan – Suche und Auswahl funktionieren."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const { zeilen } = await ocrDurchlauf(datei);
            const pdf = await durchsuchbaresPdf(datei.bytes, zeilen);
            await ergebnisSpeichern(
              `${basisname(datei.name)}_durchsuchbar.pdf`,
              "PDF",
              ["pdf"],
              pdf,
            );
          })
        }
      >
        Erzeugen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function StichpunkteWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [anweisung, setAnweisung] = useState("");
  const [antwort, setAntwort] = useState<{ text: string; modell: string } | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Text + KI-Stichpunkte"
      beschreibung="Bütti fasst den Dokumentinhalt in Stichpunkten zusammen – eigene Anweisung möglich."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf,.docx,.txt,.md" dateien={dateien} onDateien={setDateien} />
      <Textarea
        className="select-text"
        rows={2}
        aria-label="Eigene Anweisung (optional)"
        placeholder="z. B. Extrahiere alle Fristen und Beträge als Tabelle"
        value={anweisung}
        onChange={(e) => setAnweisung(e.target.value)}
      />
      {antwort && (
        <div className="rounded border bg-card p-3">
          <p className="pb-2 text-[10px] text-muted-foreground">Modell: {antwort.modell}</p>
          <Markdown inhalt={antwort.text} />
        </div>
      )}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const extrakt = await extrahiereText(datei.name, datei.bytes);
            const ergebnis = await kiStichpunkte(extrakt.text, anweisung || undefined);
            setAntwort({ text: ergebnis.antwort, modell: ergebnis.modell });
          })
        }
      >
        Zusammenfassen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}
