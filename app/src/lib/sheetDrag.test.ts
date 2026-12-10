import { describe, expect, it } from "vitest";
import { sheetDragResult } from "./sheetDrag";

describe("sheetDragResult", () => {
  it("closes an open sheet dragged down far enough", () => {
    expect(sheetDragResult(true, 120, 440)).toBe(false);
  });
  it("uses a quarter of a short sheet as the threshold", () => {
    expect(sheetDragResult(true, 30, 100)).toBe(false);
    expect(sheetDragResult(true, 20, 100)).toBeNull();
  });
  it("leaves an open sheet open on a short or upward drag", () => {
    expect(sheetDragResult(true, 40, 440)).toBeNull();
    expect(sheetDragResult(true, -100, 440)).toBeNull();
  });
  it("opens a collapsed sheet dragged up", () => {
    expect(sheetDragResult(false, -50, 74)).toBe(true);
    expect(sheetDragResult(false, -10, 74)).toBeNull();
    expect(sheetDragResult(false, 60, 74)).toBeNull();
  });
});
