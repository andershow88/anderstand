// Werkzeuge „Konvertieren" (5.4): Office↔PDF und PDF/A über installiertes LibreOffice.
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AusfuehrenButton, DateiFeld, WerkzeugKarte } from "./rahmen";
import { basisname, ergebnisSpeichern, useLauf, type GewaehlteDatei } from "./lauf";
import { officeZuPdf, pdfZuOffice, pdfZuPdfa, useExterneWerkzeuge } from "@/app/werkzeuge";

function SofficeHinweis() {
  const extern = useExterneWerkzeuge();
  if (!extern.data || extern.data.soffice) return null;
  return (
    <p className="text-xs text-amber-600 dark:text-amber-500">
      LibreOffice ist nicht installiert (`brew install --cask libreoffice`).
    </p>
  );
}

export function OfficeZuPdfWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="Office → PDF"
      beschreibung="Word, Excel, PowerPoint, ODF, RTF, HTML oder Text in ein PDF wandeln."
      fehler={fehler}
    >
      <SofficeHinweis />
      <DateiFeld
        akzeptiert=".docx,.doc,.xlsx,.xls,.pptx,.ppt,.odt,.ods,.odp,.rtf,.txt,.html,.csv"
        dateien={dateien}
        onDateien={setDateien}
      />
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const endung = datei.name.split(".").pop() ?? "";
            const pdf = await officeZuPdf(datei.bytes, endung);
            await ergebnisSpeichern(`${basisname(datei.name)}.pdf`, "PDF", ["pdf"], pdf);
          })
        }
      >
        Konvertieren
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

const ZIEL_FORMATE = ["docx", "xlsx", "html", "odt", "rtf", "txt"] as const;

export function PdfZuOfficeWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const [ziel, setZiel] = useState<(typeof ZIEL_FORMATE)[number]>("docx");
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="PDF → Office"
      beschreibung="PDF in Word, Excel & Co. wandeln – Layouttreue hängt vom Dokument ab."
      fehler={fehler}
    >
      <SofficeHinweis />
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <Select value={ziel} onValueChange={(z) => setZiel(z as typeof ziel)}>
        <SelectTrigger className="w-36" aria-label="Zielformat">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ZIEL_FORMATE.map((f) => (
            <SelectItem key={f} value={f}>
              {f.toUpperCase()}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const ausgabe = await pdfZuOffice(datei.bytes, ziel);
            await ergebnisSpeichern(
              `${basisname(datei.name)}.${ziel}`,
              ziel.toUpperCase(),
              [ziel],
              ausgabe,
            );
          })
        }
      >
        Konvertieren
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}

export function PdfaWerkzeug() {
  const [dateien, setDateien] = useState<GewaehlteDatei[]>([]);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  const datei = dateien[0];
  return (
    <WerkzeugKarte
      titel="PDF → PDF/A"
      beschreibung="Langzeitarchivierbares PDF/A-2 über LibreOffice."
      fehler={fehler}
    >
      <SofficeHinweis />
      <DateiFeld akzeptiert=".pdf" dateien={dateien} onDateien={setDateien} />
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!datei}
        onClick={() =>
          void ausfuehren(async () => {
            const pdf = await pdfZuPdfa(datei.bytes);
            await ergebnisSpeichern(`${basisname(datei.name)}_pdfa.pdf`, "PDF", ["pdf"], pdf);
          })
        }
      >
        Konvertieren
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}
