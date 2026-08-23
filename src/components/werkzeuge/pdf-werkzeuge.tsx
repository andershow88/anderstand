// PDF-Werkzeuge „Bearbeiten" (5.1): zusammenführen, Seiten, rotieren, Wasserzeichen, Bilder↔PDF.
import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AusfuehrenButton, DateiFeld, WerkzeugKarte } from "./rahmen";
import { basisname, ergebnisSpeichern, useLauf, type GewaehlteDatei } from "./lauf";
import {
  bilderZuPdf,
  pdfAufteilen,
  pdfSeitenExtrahieren,
  pdfSeitenLoeschen,
  pdfSeitenRotieren,
  pdfWasserzeichen,
  pdfZusammenfuehren,
} from "@/core/werkzeuge/pdf";
import { zipErstellen } from "@/core/werkzeuge/zip";
import { pdfSeitenAlsPng } from "@/lib/pdf-bilder";

export function ZusammenfuehrenWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  return (
    <WerkzeugKarte
      titel="PDFs zusammenführen"
      beschreibung="Mehrere PDFs in der gewählten Reihenfolge zu einer Datei verbinden."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" mehrere dateien={dateien} onDateien={setDateien} />
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={dateien.length < 2}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await pdfZusammenfuehren(dateien.map((d) => d.bytes));
            await ergebnisSpeichern("zusammengefuehrt.pdf", "PDF", ["pdf"], pdf);
          })
        }
      >
        Zusammenführen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function SeitenWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [ausdruck, setAusdruck] = useState("");
  const [aktion, setAktion] = useState<"extrahieren" | "loeschen" | "aufteilen">("extrahieren");
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Seiten extrahieren, löschen, aufteilen"
      beschreibung="Seitenangabe wie „1-3,5“ – Extrahieren übernimmt auch die Reihenfolge (z. B. „3,1,2“)."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <div className="flex gap-2">
        <Select value={aktion} onValueChange={(a) => setAktion(a as typeof aktion)}>
          <SelectTrigger className="w-40" aria-label="Aktion">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="extrahieren">Extrahieren</SelectItem>
            <SelectItem value="loeschen">Löschen</SelectItem>
            <SelectItem value="aufteilen">Einzelseiten (ZIP)</SelectItem>
          </SelectContent>
        </Select>
        {aktion !== "aufteilen" && (
          <Input
            className="select-text"
            aria-label="Seiten"
            placeholder="z. B. 1-3,5"
            value={ausdruck}
            onChange={(e) => setAusdruck(e.target.value)}
          />
        )}
      </div>
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei || (aktion !== "aufteilen" && !ausdruck.trim())}
        onClick={() =>
          void ausfuehren(async () => {
            if (aktion === "aufteilen") {
              const seiten = await pdfAufteilen(datei.bytes);
              const zip = zipErstellen(
                seiten.map((s) => ({
                  name: `seite_${String(s.seite).padStart(3, "0")}.pdf`,
                  bytes: s.bytes,
                })),
              );
              await ergebnisSpeichern(`${basisname(datei.name)}_seiten.zip`, "ZIP", ["zip"], zip);
              return;
            }
            const pdf =
              aktion === "extrahieren"
                ? await pdfSeitenExtrahieren(datei.bytes, ausdruck)
                : await pdfSeitenLoeschen(datei.bytes, ausdruck);
            await ergebnisSpeichern(`${basisname(datei.name)}_neu.pdf`, "PDF", ["pdf"], pdf);
          })
        }
      >
        Ausführen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function RotierenWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [grad, setGrad] = useState<"90" | "180" | "270">("90");
  const [seiten, setSeiten] = useState("alle");
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Seiten drehen"
      beschreibung="Dreht die angegebenen Seiten (oder „alle“) im Uhrzeigersinn."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <div className="flex gap-2">
        <Select value={grad} onValueChange={(g) => setGrad(g as typeof grad)}>
          <SelectTrigger className="w-28" aria-label="Winkel">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="90">90°</SelectItem>
            <SelectItem value="180">180°</SelectItem>
            <SelectItem value="270">270°</SelectItem>
          </SelectContent>
        </Select>
        <Input
          className="select-text"
          aria-label="Seiten"
          value={seiten}
          onChange={(e) => setSeiten(e.target.value)}
        />
      </div>
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei || !seiten.trim()}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await pdfSeitenRotieren(
              datei.bytes,
              Number(grad) as 90 | 180 | 270,
              seiten,
            );
            await ergebnisSpeichern(`${basisname(datei.name)}_gedreht.pdf`, "PDF", ["pdf"], pdf);
          })
        }
      >
        Drehen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

const WASSERZEICHEN_FARBEN = ["#C0392B", "#00515A", "#C8A96E", "#000000", "#666666", "#E67E22"];

export function WasserzeichenWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [text, setText] = useState("VERTRAULICH");
  const [variante, setVariante] = useState<"diagonal" | "horizontal">("diagonal");
  const [farbe, setFarbe] = useState(WASSERZEICHEN_FARBEN[0]);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Wasserzeichen"
      beschreibung="Halbtransparenter Text über jeder Seite – diagonal oder horizontal."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-48 select-text"
          aria-label="Wasserzeichen-Text"
          maxLength={80}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Select value={variante} onValueChange={(v) => setVariante(v as typeof variante)}>
          <SelectTrigger className="w-36" aria-label="Variante">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="diagonal">Diagonal</SelectItem>
            <SelectItem value="horizontal">Horizontal</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-1" role="radiogroup" aria-label="Farbe">
          {WASSERZEICHEN_FARBEN.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={farbe === f}
              aria-label={`Farbe ${f}`}
              className={`size-6 rounded-full border-2 ${farbe === f ? "border-ring" : "border-transparent"}`}
              style={{ backgroundColor: f }}
              onClick={() => setFarbe(f)}
            />
          ))}
        </div>
      </div>
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await pdfWasserzeichen(datei.bytes, text, { variante, farbe });
            await ergebnisSpeichern(
              `${basisname(datei.name)}_wasserzeichen.pdf`,
              "PDF",
              ["pdf"],
              pdf,
            );
          })
        }
      >
        Anwenden
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function BilderZuPdfWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  return (
    <WerkzeugKarte
      titel="Bilder → PDF"
      beschreibung="PNG/JPEG-Bilder zu einem PDF verbinden – eine Seite je Bild."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".png,.jpg,.jpeg" mehrere dateien={dateien} onDateien={setDateien} />
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={dateien.length === 0}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await bilderZuPdf(dateien);
            await ergebnisSpeichern("bilder.pdf", "PDF", ["pdf"], pdf);
          })
        }
      >
        PDF erzeugen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function PdfZuBildernWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [aufloesung, setAufloesung] = useState<"1" | "2" | "3">("2");
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="PDF → Bilder (ZIP)"
      beschreibung="Jede Seite als PNG rendern und als ZIP-Archiv speichern."
      fehler={fehler}
    >
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <Select value={aufloesung} onValueChange={(a) => setAufloesung(a as typeof aufloesung)}>
        <SelectTrigger className="w-44" aria-label="Auflösung">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="1">Normal (~72 dpi)</SelectItem>
          <SelectItem value="2">Hoch (~144 dpi)</SelectItem>
          <SelectItem value="3">Sehr hoch (~216 dpi)</SelectItem>
        </SelectContent>
      </Select>
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const seiten = await pdfSeitenAlsPng(datei.bytes, null, Number(aufloesung));
            const zip = zipErstellen(
              seiten.map((s) => ({
                name: `seite_${String(s.seite).padStart(3, "0")}.png`,
                bytes: s.bytes,
              })),
            );
            await ergebnisSpeichern(`${basisname(datei.name)}_bilder.zip`, "ZIP", ["zip"], zip);
          })
        }
      >
        Exportieren
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}
