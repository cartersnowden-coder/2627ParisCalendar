import { describe, expect, it } from "vitest";
import { defaultStreams, refreshDefaultStreamColors } from "./defaults";

describe("refreshed category palette", () => {
  it("upgrades saved original colors without changing stream details or custom colors", () => {
    const original = {
      ...defaultStreams[2],
      name: "Operations crew",
      active: false,
      color: "#4b6b58",
    };
    const custom = { ...defaultStreams[0], color: "#123456" };
    const added = {
      ...defaultStreams[1],
      id: "custom-travel",
      color: "#247BA0",
    };
    expect(refreshDefaultStreamColors([original, custom, added])).toEqual([
      { ...original, color: defaultStreams[2].color },
      custom,
      added,
    ]);
    expect(original.color).toBe("#4b6b58");
  });
  it("leaves the refreshed palette unchanged on subsequent loads", () => {
    expect(refreshDefaultStreamColors(defaultStreams)).toEqual(defaultStreams);
  });
});
