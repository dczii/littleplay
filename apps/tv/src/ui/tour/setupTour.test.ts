import { describe, expect, it } from "vitest";
import { moveSetupTour, setupTourSteps, shouldUseTouchTour } from "./setupTour";

describe("touch tutorial pilot", () => {
  it("guides the parent through the three real timer controls", () => {
    expect(setupTourSteps.map(step => step.id)).toEqual(["watch", "break", "save"]);
    expect(moveSetupTour(0, 1)).toBe(1);
    expect(moveSetupTour(1, 1)).toBe(2);
    expect(moveSetupTour(2, 1)).toBeNull();
  });

  it("supports previous and exits from the first step on Android Back", () => {
    expect(moveSetupTour(2, -1)).toBe(1);
    expect(moveSetupTour(1, -1)).toBe(0);
    expect(moveSetupTour(0, -1)).toBeNull();
  });

  it("never enables the pilot for TV even when explicitly requested", () => {
    expect(shouldUseTouchTour(true, "1", true)).toBe(false);
    expect(shouldUseTouchTour(true, undefined, false)).toBe(false);
  });

  it("enables development builds and explicitly opted-in touch previews only", () => {
    expect(shouldUseTouchTour(false, undefined, true)).toBe(true);
    expect(shouldUseTouchTour(false, "0", true)).toBe(false);
    expect(shouldUseTouchTour(false, undefined, false)).toBe(false);
    expect(shouldUseTouchTour(false, "1", false)).toBe(true);
  });
});
