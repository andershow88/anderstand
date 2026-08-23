import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { VoicesRepository } from "./voices";

let repo: VoicesRepository;

beforeEach(() => {
  const { proxy } = testDatenbank();
  repo = new VoicesRepository(createDb(proxy));
});

describe("VoicesRepository", () => {
  it("liefert die drei geseedeten Azure-Systemstimmen", async () => {
    const alle = await repo.liste();
    expect(alle).toHaveLength(3);
    expect(alle.every((s) => s.istSystem && s.provider === "azure-speech")).toBe(true);
    expect(alle.map((s) => s.externeVoiceId)).toContain("de-DE-KatjaNeural");
  });

  it("legt geklonte Stimmen an und schützt Systemstimmen vor dem Löschen", async () => {
    const id = await repo.anlegen({
      name: "Meine Stimme",
      provider: "elevenlabs",
      externeVoiceId: "voice42",
      samplePfad: "files/2026/08/probe.mp3",
    });
    expect((await repo.nachId(id))?.istSystem).toBe(false);
    await repo.loeschen(id);
    expect(await repo.nachId(id)).toBeUndefined();

    const system = (await repo.liste())[0];
    await expect(repo.loeschen(system.id)).rejects.toThrow(/System-Stimmen/);
  });

  it("pflegt den Soundtrack je Stimme (setzen, ändern, Cascade beim Löschen)", async () => {
    const id = await repo.anlegen({
      name: "S",
      provider: "elevenlabs",
      externeVoiceId: "v",
      samplePfad: null,
    });
    await repo.soundtrackSetzen(id, {
      pfad: "files/2026/08/lied.mp3",
      lautstaerke: 500,
      startModus: "klick",
    });
    let st = await repo.soundtrackFuer(id);
    expect(st?.lautstaerke).toBe(100); // geklemmt
    expect(st?.startModus).toBe("klick");

    await repo.soundtrackSetzen(id, {
      pfad: "files/2026/08/anderes.mp3",
      lautstaerke: 40,
      startModus: "stimme",
    });
    await repo.soundtrackEinstellungen(id, 0, "klick");
    st = await repo.soundtrackFuer(id);
    expect(st?.pfad).toBe("files/2026/08/anderes.mp3");
    expect(st?.lautstaerke).toBe(1);

    await repo.loeschen(id);
    expect(await repo.alleSoundtracks()).toEqual([]);
  });
});
