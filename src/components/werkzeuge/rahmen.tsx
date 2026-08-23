// Gemeinsame UI-Bausteine der Werkzeuge (5.x): Karte, Dateiauswahl, Buttons.
import { FileIcon, Loader2Icon, UploadIcon } from "lucide-react";
import { useRef, type DragEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";
import type { GewaehlteDatei } from "./lauf";
import { MAX_DATEI_BYTES } from "@/core/dokumente/extraktion";

export function WerkzeugKarte({
  titel,
  beschreibung,
  fehler,
  children,
}: {
  titel: string;
  beschreibung: string;
  fehler?: string | null;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{titel}</CardTitle>
        <p className="text-xs text-muted-foreground">{beschreibung}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {children}
        {fehler && (
          <p role="alert" className="text-sm text-destructive">
            {fehler}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Dateiauswahl mit Drop-Zone; `mehrere` erlaubt Mehrfachauswahl. */
export function DateiFeld({
  akzeptiert,
  mehrere = false,
  dateien,
  onDateien,
  maxBytes = MAX_DATEI_BYTES,
}: {
  akzeptiert: string;
  mehrere?: boolean;
  dateien: GewaehlteDatei[];
  onDateien: (dateien: GewaehlteDatei[]) => void;
  /** Obergrenze je Datei – große Dateien liegen sonst mehrfach im Speicher (Base64-IPC). */
  maxBytes?: number;
}) {
  const wahl = useRef<HTMLInputElement>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  async function lesen(liste: FileList | File[]) {
    setFehler(null);
    const alle = Array.from(liste);
    const zuGross = alle.find((f) => f.size > maxBytes);
    if (zuGross) {
      setFehler(
        `„${zuGross.name}" ist zu groß (maximal ${Math.round(maxBytes / 1024 / 1024)} MB).`,
      );
      return;
    }
    const neue = await Promise.all(
      alle.map(async (f) => ({
        name: f.name,
        bytes: new Uint8Array(await f.arrayBuffer()),
      })),
    );
    onDateien(mehrere ? [...dateien, ...neue] : neue.slice(0, 1));
  }
  function onDrop(event: DragEvent) {
    event.preventDefault();
    void lesen(event.dataTransfer.files);
  }
  return (
    <>
      <button
        type="button"
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => wahl.current?.click()}
        className="flex flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-5 text-muted-foreground hover:bg-accent/40"
      >
        {dateien.length > 0 ? (
          <>
            <FileIcon className="size-5" />
            <span className="max-w-full truncate text-xs font-medium text-foreground">
              {dateien.map((d) => d.name).join(", ")}
            </span>
            <span className="text-[10px]">klicken zum Wechseln</span>
          </>
        ) : (
          <>
            <UploadIcon className="size-5" />
            <span className="text-xs">
              {mehrere ? "Dateien" : "Datei"} hierher ziehen oder klicken
            </span>
          </>
        )}
      </button>
      {fehler && (
        <p role="alert" className="text-xs text-destructive">
          {fehler}
        </p>
      )}
      <input
        ref={wahl}
        type="file"
        accept={akzeptiert}
        multiple={mehrere}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void lesen(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}

export function AusfuehrenButton({
  beschaeftigt,
  disabled,
  onClick,
  children,
}: {
  beschaeftigt: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button className="self-start" disabled={disabled || beschaeftigt} onClick={onClick}>
      {beschaeftigt && <Loader2Icon className="animate-spin" />}
      {children}
    </Button>
  );
}
