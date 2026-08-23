import { describe, expect, it } from "vitest";
import { SseParser } from "./sse";

const enc = new TextEncoder();

describe("SseParser", () => {
  it("liest einfache data-Events", () => {
    const parser = new SseParser();
    const events = parser.chunk(enc.encode('data: {"a":1}\n\ndata: [DONE]\n\n'));
    expect(events).toEqual([
      { event: "message", data: '{"a":1}' },
      { event: "message", data: "[DONE]" },
    ]);
  });

  it("puffert Events über Chunk-Grenzen", () => {
    const parser = new SseParser();
    expect(parser.chunk(enc.encode("data: hal"))).toEqual([]);
    expect(parser.chunk(enc.encode("lo\n"))).toEqual([]);
    expect(parser.chunk(enc.encode("\n"))).toEqual([{ event: "message", data: "hallo" }]);
  });

  it("setzt Multi-Byte-UTF-8 über Chunk-Grenzen korrekt zusammen", () => {
    const parser = new SseParser();
    const bytes = enc.encode("data: Bütti sagt „hallo“\n\n");
    // mitten im ü trennen
    const schnitt = 8;
    const events = [
      ...parser.chunk(bytes.slice(0, schnitt)),
      ...parser.chunk(bytes.slice(schnitt)),
    ];
    expect(events).toEqual([{ event: "message", data: "Bütti sagt „hallo“" }]);
  });

  it("fügt mehrere data-Zeilen mit \\n zusammen und beachtet event-Namen", () => {
    const parser = new SseParser();
    const events = parser.chunk(enc.encode("event: fehler\ndata: zeile1\ndata: zeile2\n\n"));
    expect(events).toEqual([{ event: "fehler", data: "zeile1\nzeile2" }]);
  });

  it("ignoriert Kommentar-/Heartbeat-Zeilen und CRLF", () => {
    const parser = new SseParser();
    const events = parser.chunk(enc.encode(": ping\r\ndata: ok\r\n\r\n"));
    expect(events).toEqual([{ event: "message", data: "ok" }]);
  });

  it("liefert zeilenterminierte Daten ohne Abschluss-Leerzeile beim flush", () => {
    const parser = new SseParser();
    expect(parser.chunk(enc.encode("data: rest\n"))).toEqual([]);
    expect(parser.flush()).toEqual([{ event: "message", data: "rest" }]);
  });

  it("liefert einen Rest ohne Abschluss-Leerzeile beim flush", () => {
    const parser = new SseParser();
    expect(parser.chunk(enc.encode("data: rest"))).toEqual([]);
    expect(parser.flush()).toEqual([{ event: "message", data: "rest" }]);
    expect(parser.flush()).toEqual([]);
  });
});
