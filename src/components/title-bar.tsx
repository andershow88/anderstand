import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Kopfzeile eines Bereichs unter der macOS-Overlay-Titelleiste.
 * Die gesamte Fläche inkl. Kinder ist Drag-Region („deep": Fenster verschieben, Doppelklick = Zoom);
 * interaktive Kinder unterbrechen das Ziehen automatisch.
 */
export function TitleBar({
  children,
  insetForTrafficLights = false,
  className,
}: {
  children?: ReactNode;
  /** Platz für die Fensterknöpfe (Traffic-Lights) links lassen. */
  insetForTrafficLights?: boolean;
  className?: string;
}) {
  return (
    <header
      data-tauri-drag-region="deep"
      className={cn(
        "flex h-11 shrink-0 items-center gap-2 pr-3 select-none",
        insetForTrafficLights ? "pl-22" : "pl-4",
        className,
      )}
    >
      {children}
    </header>
  );
}
