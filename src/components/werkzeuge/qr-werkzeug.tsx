// QR-Code-Werkzeug (5.5): Vorlagen wie die Referenz, PNG-Render über Canvas.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AusfuehrenButton, WerkzeugKarte } from "./rahmen";
import { ergebnisSpeichern, useLauf } from "./lauf";
import { QR_VORLAGEN, qrMatrix } from "@/core/werkzeuge/qr";

/** Zeichnet die QR-Matrix auf ein Canvas und liefert PNG-Bytes + Data-URL. */
async function qrAlsPng(
  text: string,
  modulGroesse: number,
  farbe: string,
): Promise<{ bytes: Uint8Array; dataUrl: string }> {
  const m = qrMatrix(text, { modulGroesse, farbe });
  const canvas = document.createElement("canvas");
  canvas.width = m.groesse * m.modulGroesse;
  canvas.height = m.groesse * m.modulGroesse;
  const kontext = canvas.getContext("2d");
  if (!kontext) throw new Error("Canvas steht nicht zur Verfügung.");
  kontext.fillStyle = "#ffffff";
  kontext.fillRect(0, 0, canvas.width, canvas.height);
  kontext.fillStyle = m.farbe;
  for (let y = 0; y < m.groesse; y++) {
    for (let x = 0; x < m.groesse; x++) {
      if (m.module[y][x]) {
        kontext.fillRect(x * m.modulGroesse, y * m.modulGroesse, m.modulGroesse, m.modulGroesse);
      }
    }
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("QR-Code konnte nicht gerendert werden.");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), dataUrl: canvas.toDataURL() };
}

export function QrWerkzeug() {
  const [text, setText] = useState("");
  const [groesse, setGroesse] = useState(20);
  const [farbe, setFarbe] = useState("#000000");
  const [bild, setBild] = useState<{ bytes: Uint8Array; dataUrl: string } | null>(null);
  const { beschaeftigt, fehler, ausfuehren } = useLauf();
  return (
    <WerkzeugKarte
      titel="QR-Code erzeugen"
      beschreibung="Link, WLAN, Kontakt, Termin oder Freitext als QR-Code (Fehlerkorrektur Q)."
      fehler={fehler}
    >
      <div className="flex flex-wrap gap-1.5" aria-label="Vorlagen">
        {QR_VORLAGEN.map((v) => (
          <Button key={v.id} variant="outline" size="sm" onClick={() => setText(v.inhalt)}>
            {v.titel}
          </Button>
        ))}
      </div>
      <Textarea
        className="select-text"
        rows={4}
        aria-label="QR-Inhalt"
        placeholder="Inhalt des QR-Codes…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs">
          Modulgröße
          <Input
            type="number"
            className="w-20"
            min={5}
            max={50}
            value={groesse}
            onChange={(e) => setGroesse(Number(e.target.value))}
            aria-label="Modulgröße"
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs">
          Farbe
          <Input
            type="text"
            className="w-28 select-text"
            maxLength={7}
            placeholder="#00515A"
            value={farbe}
            onChange={(e) => setFarbe(e.target.value)}
            aria-label="Farbe (Hex)"
          />
        </label>
      </div>
      {bild && (
        <div className="flex flex-col items-start gap-2">
          <img src={bild.dataUrl} alt="Erzeugter QR-Code" className="max-w-56 rounded border" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void ergebnisSpeichern("qrcode.png", "PNG", ["png"], bild.bytes)}
          >
            PNG speichern
          </Button>
        </div>
      )}
      <AusfuehrenButton
        beschaeftigt={beschaeftigt}
        disabled={!text.trim()}
        onClick={() =>
          void ausfuehren(async () => {
            setBild(await qrAlsPng(text, groesse, farbe));
          })
        }
      >
        Erzeugen
      </AusfuehrenButton>
    </WerkzeugKarte>
  );
}
