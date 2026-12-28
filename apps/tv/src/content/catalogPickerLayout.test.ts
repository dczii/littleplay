import { describe, expect, it } from "vitest";
import { pickerGridLayout, showStarterPicks } from "./catalogPickerLayout";

describe("picker grid", () => {
  it.each([[240, 1], [320, 2], [550, 2], [580, 3], [760, 3], [929, 3], [930, 4], [1100, 4]])("fits touch width %i in %i columns", (width, expected) => {
    const {columns, gap, cardWidth} = pickerGridLayout(width, true);
    expect(columns).toBe(expected);
    expect(columns * cardWidth + (columns - 1) * gap).toBeLessThanOrEqual(width);
    expect(cardWidth).toBeGreaterThan(0);
  });
  it("keeps a four-column TV grid within the measured width", () => {
    const {columns, gap, cardWidth} = pickerGridLayout(1728, false);
    expect(columns).toBe(4);
    expect(columns * cardWidth + (columns - 1) * gap).toBeLessThanOrEqual(1728);
  });
});

describe("starter picks", () => {
  it("only appears on Popular after an empty or unavailable request", () => {
    expect(showStarterPicks("popular", false, 0)).toBe(true);
    expect(showStarterPicks("popular", true, 0)).toBe(false);
    expect(showStarterPicks("popular", false, 10)).toBe(false);
    for (const tab of ["new", "selected", "search"]) expect(showStarterPicks(tab, false, 0)).toBe(false);
  });
});
