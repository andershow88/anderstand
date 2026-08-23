import { describe, expect, it } from "vitest";
import { router } from "./router";
import { MODULE, modulNachId } from "@/core/shell/module";

describe("Router", () => {
  it("hat für jedes Modul eine Route und startet auf „/“", () => {
    const pfade = Object.keys(router.routesByPath);
    for (const modul of MODULE) {
      expect(pfade, `Route für ${modul.id}`).toContain(modul.pfad);
    }
    expect(router.state.location.pathname).toBe("/");
  });

  it("navigiert imperativ (Grundlage der Menüleiste)", async () => {
    await router.navigate({ to: modulNachId("chat").pfad });
    expect(router.state.location.pathname).toBe("/chat");
    await router.navigate({ to: "/" });
    expect(router.state.location.pathname).toBe("/");
  });
});
