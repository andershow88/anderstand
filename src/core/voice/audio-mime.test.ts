import { describe, expect, it } from "vitest";
import { audioMimeAusName } from "./audio-mime";

describe("audioMimeAusName", () => {
  it("ordnet die erlaubten Endungen dem richtigen MIME-Typ zu", () => {
    expect(audioMimeAusName("probe.MP3")).toBe("audio/mpeg");
    expect(audioMimeAusName("probe.wav")).toBe("audio/wav");
    expect(audioMimeAusName("probe.m4a")).toBe("audio/mp4");
    expect(audioMimeAusName("probe.flac")).toBe("audio/flac");
    expect(audioMimeAusName("ohne-endung")).toBe("audio/mpeg");
  });
});
