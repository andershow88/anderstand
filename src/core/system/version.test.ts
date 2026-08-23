import { describe, expect, it } from "vitest";
import { istNeuereVersion, versionParsen } from "./version";

describe("istNeuereVersion", () => {
  it("vergleicht numerisch und nicht als String", () => {
    expect(istNeuereVersion("1.9.0", "1.10.0")).toBe(true);
    expect(istNeuereVersion("1.10.0", "1.9.0")).toBe(false);
    expect(istNeuereVersion("1.0.0", "v1.0.1")).toBe(true);
    expect(istNeuereVersion("1.0.0", "1.0.0")).toBe(false);
  });

  it("bietet nie ein Downgrade oder eine Vorabversion an und lehnt Unsinn ab", () => {
    expect(istNeuereVersion("1.0.0", "0.9.9")).toBe(false);
    expect(istNeuereVersion("1.0.0", "1.0.0-beta.1")).toBe(false);
    expect(istNeuereVersion("1.0.0-beta.1", "1.0.0")).toBe(true);
    expect(istNeuereVersion("1.0.0", "latest")).toBe(false);
    expect(versionParsen("1.2")).toBeNull();
  });
});
