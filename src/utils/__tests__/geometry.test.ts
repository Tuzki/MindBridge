import { describe, it, expect } from "vitest";
import { snapToGrid, getPinWorldPosition } from "../geometry";

describe("snapToGrid", () => {
  it("snaps to nearest grid point", () => {
    expect(snapToGrid(0)).toBe(0);
    expect(snapToGrid(9)).toBe(0);
    expect(snapToGrid(11)).toBe(20);
    expect(snapToGrid(19)).toBe(20);
    expect(snapToGrid(21)).toBe(20);
    expect(snapToGrid(30)).toBe(40);
    expect(snapToGrid(-9)).toBe(0);
    expect(snapToGrid(-11)).toBe(-20);
  });
});

describe("getPinWorldPosition", () => {
  const cx = 100;
  const cy = 100;

  describe("rotation 0", () => {
    it("pin above center (no flip)", () => {
      const result = getPinWorldPosition(cx, cy, 0, -40, 0);
      expect(result).toEqual({ x: 100, y: 60 });
    });

    it("pin below center (no flip)", () => {
      const result = getPinWorldPosition(cx, cy, 0, 40, 0);
      expect(result).toEqual({ x: 100, y: 140 });
    });

    it("pin to the right (control port, no flip)", () => {
      // dx=40 is grid-aligned (cx+dx = 140, snaps to 140)
      const result = getPinWorldPosition(cx, cy, 40, 0, 0);
      expect(result).toEqual({ x: 140, y: 100 });
    });
  });

  describe("rotation 90 CW", () => {
    it("pin originally above center rotates to right of center", () => {
      const result = getPinWorldPosition(cx, cy, 0, -40, 90);
      expect(result).toEqual({ x: 140, y: 100 });
    });

    it("pin originally below center rotates to left of center", () => {
      const result = getPinWorldPosition(cx, cy, 0, 40, 90);
      expect(result).toEqual({ x: 60, y: 100 });
    });

    it("pin originally right of center rotates to below center", () => {
      // dx=40: local (140, 100), rotate 90 → (100, 140)
      const result = getPinWorldPosition(cx, cy, 40, 0, 90);
      expect(result).toEqual({ x: 100, y: 140 });
    });
  });

  describe("rotation 180", () => {
    it("pin above center goes below", () => {
      const result = getPinWorldPosition(cx, cy, 0, -40, 180);
      expect(result).toEqual({ x: 100, y: 140 });
    });

    it("pin below center goes above", () => {
      const result = getPinWorldPosition(cx, cy, 0, 40, 180);
      expect(result).toEqual({ x: 100, y: 60 });
    });
  });

  describe("rotation 270 CW (= 90 CCW)", () => {
    it("pin originally above center goes to left of center", () => {
      const result = getPinWorldPosition(cx, cy, 0, -40, 270);
      expect(result).toEqual({ x: 60, y: 100 });
    });

    it("pin originally below center goes to right of center", () => {
      const result = getPinWorldPosition(cx, cy, 0, 40, 270);
      expect(result).toEqual({ x: 140, y: 100 });
    });
  });

  describe("flipH", () => {
    it("flipH mirrors local x across component center (rotation 0)", () => {
      // Local dx=40 → flipH makes dx=-40 → world (60, 100)
      const result = getPinWorldPosition(cx, cy, 40, 0, 0, true, false);
      expect(result).toEqual({ x: 60, y: 100 });
    });

    it("pin at dx=-40 with flipH becomes dx=40 world", () => {
      const result = getPinWorldPosition(cx, cy, -40, 0, 0, true, false);
      expect(result).toEqual({ x: 140, y: 100 });
    });

    it("flipH with rotation 90: right pin flips to left, then rotates to above", () => {
      // Local dx=40, flipH → dx=-40, rotate 90 → (-40, 0) around center → (cx-40*s0 - 0*s1, cy-40*s1+0*s0) = (100, 60)
      const result = getPinWorldPosition(cx, cy, 40, 0, 90, true, false);
      expect(result).toEqual({ x: 100, y: 60 });
    });
  });

  describe("flipV", () => {
    it("flipV mirrors local y across component center (rotation 0)", () => {
      // Local dy=-40 → flipV makes dy=40 → world (100, 140)
      const result = getPinWorldPosition(cx, cy, 0, -40, 0, false, true);
      expect(result).toEqual({ x: 100, y: 140 });
    });

    it("flipV with rotation 90: top pin flips to bottom, then rotates to left", () => {
      // Local (0, -40), flipV → (0, 40), rotate 90 → x = cx - 40 = 60
      const result = getPinWorldPosition(cx, cy, 0, -40, 90, false, true);
      expect(result).toEqual({ x: 60, y: 100 });
    });
  });

  describe("flipH + flipV combined", () => {
    it("both flips invert both local axes (rotation 0)", () => {
      // dx=40, dy=-40 → flipH: -40, -40 → flipV: -40, 40 → world (60, 140)
      const result = getPinWorldPosition(cx, cy, 40, -40, 0, true, true);
      expect(result).toEqual({ x: 60, y: 140 });
    });

    it("both flips with rotation 180", () => {
      // Local (40, -40) → flipH (-40, -40) → flipV (-40, 40) → rotate 180: (140, 60)
      const result = getPinWorldPosition(cx, cy, 40, -40, 180, true, true);
      expect(result).toEqual({ x: 140, y: 60 });
    });
  });

  describe("CCW rotation via 270", () => {
    it("270 degree rotation matches 90 CCW", () => {
      const cw90 = getPinWorldPosition(cx, cy, 0, -40, 90);
      const ccw90 = getPinWorldPosition(cx, cy, 0, -40, 270);
      // 90 CW: above → right (140, 100)
      // 270 CW (=90 CCW): above → left (60, 100)
      expect(cw90).not.toEqual(ccw90);
      expect(ccw90).toEqual({ x: 60, y: 100 });
    });
  });
});
