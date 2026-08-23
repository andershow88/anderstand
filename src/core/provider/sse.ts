// Server-Sent-Events-Parser (UI-frei): Bytes → Events. Puffert unvollständige Zeilen
// und Multi-Byte-UTF-8 über Chunk-Grenzen (TextDecoder im Stream-Modus).

export interface SseEvent {
  /** Wert des `event:`-Felds, Standard "message". */
  event: string;
  /** Zusammengefügte `data:`-Zeilen des Events. */
  data: string;
}

/** Zerlegt einen Byte-Strom in SSE-Events. Nach dem letzten Chunk `flush()` aufrufen. */
export class SseParser {
  private readonly decoder = new TextDecoder("utf-8");
  private puffer = "";
  private eventName = "message";
  private datenZeilen: string[] = [];

  /** Verarbeitet einen Chunk und liefert alle darin abgeschlossenen Events. */
  chunk(bytes: Uint8Array): SseEvent[] {
    this.puffer += this.decoder.decode(bytes, { stream: true });
    return this.verarbeitePuffer();
  }

  /** Schließt den Strom ab (verarbeitet einen letzten Zeilenrest). */
  flush(): SseEvent[] {
    this.puffer += this.decoder.decode();
    // Ein Datenrest ohne abschließende Leerzeile ist laut Spezifikation verworfen –
    // wir verarbeiten ihn tolerant, falls der Server das letzte \n\n weggelassen hat.
    // Auch bereits zeilenterminierte Daten ohne Abschluss-Leerzeile zählen dazu.
    if (this.puffer !== "" || this.datenZeilen.length > 0) {
      this.puffer += "\n\n";
    }
    const events = this.verarbeitePuffer();
    this.puffer = "";
    return events;
  }

  private verarbeitePuffer(): SseEvent[] {
    const events: SseEvent[] = [];
    let index: number;
    // Zeilenweise verarbeiten; \r\n und \n zulassen
    while ((index = this.puffer.search(/\r?\n/)) >= 0) {
      const zeile = this.puffer.slice(0, index);
      this.puffer = this.puffer.slice(index + (this.puffer[index] === "\r" ? 2 : 1));
      if (zeile === "") {
        // Leerzeile = Event-Ende
        if (this.datenZeilen.length > 0) {
          events.push({ event: this.eventName, data: this.datenZeilen.join("\n") });
        }
        this.eventName = "message";
        this.datenZeilen = [];
        continue;
      }
      if (zeile.startsWith(":")) continue; // Kommentar/Heartbeat
      const doppelpunkt = zeile.indexOf(":");
      const feld = doppelpunkt === -1 ? zeile : zeile.slice(0, doppelpunkt);
      let wert = doppelpunkt === -1 ? "" : zeile.slice(doppelpunkt + 1);
      if (wert.startsWith(" ")) wert = wert.slice(1);
      if (feld === "data") this.datenZeilen.push(wert);
      else if (feld === "event") this.eventName = wert;
      // id/retry werden für unsere Anbieter nicht gebraucht
    }
    return events;
  }
}
