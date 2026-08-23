import { describe, expect, it } from "vitest";
import { begruessung } from "./begruessung";

describe("begruessung", () => {
  it("folgt den Merkuly-Schwellen 11 und 18 Uhr", () => {
    expect(begruessung(0)).toBe("Guten Morgen");
    expect(begruessung(10)).toBe("Guten Morgen");
    expect(begruessung(11)).toBe("Guten Tag");
    expect(begruessung(17)).toBe("Guten Tag");
    expect(begruessung(18)).toBe("Guten Abend");
    expect(begruessung(23)).toBe("Guten Abend");
  });
});
