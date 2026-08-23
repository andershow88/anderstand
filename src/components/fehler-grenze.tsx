// Error-Boundary (7.3/M-11): Ein Render-Fehler in einem Screen soll nie die ganze App
// leer lassen – stattdessen ein Hinweis mit Reset und Weg zurück zum Start.
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface Zustand {
  fehler: Error | null;
}

export class FehlerGrenze extends Component<
  { children: ReactNode; onReset?: () => void },
  Zustand
> {
  state: Zustand = { fehler: null };

  static getDerivedStateFromError(fehler: Error): Zustand {
    return { fehler };
  }

  componentDidCatch(fehler: Error, info: ErrorInfo): void {
    console.error("Unerwarteter Fehler:", fehler, info.componentStack);
  }

  render() {
    if (!this.state.fehler) return this.props.children;
    return (
      <div
        role="alert"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-8 text-center"
      >
        <p className="text-lg font-medium">Da ist etwas schiefgelaufen.</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Diese Ansicht konnte nicht angezeigt werden. Deine Daten sind davon nicht betroffen.
        </p>
        <pre className="max-w-lg overflow-x-auto rounded bg-muted/40 p-2 text-left text-xs select-text">
          {this.state.fehler.message}
        </pre>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() =>
              void navigator.clipboard.writeText(
                `${this.state.fehler?.message}\n${this.state.fehler?.stack ?? ""}`,
              )
            }
          >
            Fehlerdetails kopieren
          </Button>
          <Button
            onClick={() => {
              // Erst navigieren, dann den Fehler leeren – sonst rendert der kaputte Screen
              // noch einmal, bevor die Route wechselt
              this.props.onReset?.();
              queueMicrotask(() => this.setState({ fehler: null }));
            }}
          >
            Zum Start
          </Button>
        </div>
      </div>
    );
  }
}
