import { describe, expect, it } from "vitest";
import { createDefaultShape, getShapeBounds } from "../shape";
import type { MindShape } from "../../types";

const cases = [
  ["circle", "S"],
  ["rectangle", "M"],
  ["diamond", "M"],
  ["ellipse", "M"],
] as const;

const baseShape: MindShape = {
  id: "s1",
  kind: "rectangle",
  x: 100,
  y: 80,
  size: "M",
  text: "Node",
  fillColor: "#9CA3AF",
  fillOpacity: "medium",
  textSize: "M",
  textBold: false,
  textItalic: false,
};

describe("createDefaultShape", () => {
  it.each(cases)("uses %s default size %s", (kind, size) => {
    expect(createDefaultShape(kind).size).toBe(size);
  });
});

describe("getShapeBounds", () => {
  it.each(["rectangle", "diamond", "ellipse"] as const)("uses %s x/y as the center point", (kind) => {
    expect(getShapeBounds({ ...baseShape, kind })).toEqual({
      x: 20,
      y: 40,
      width: 160,
      height: 80,
    });
  });

  it("uses circle x/y as the center point", () => {
    expect(getShapeBounds({ ...baseShape, kind: "circle" })).toEqual({
      x: 20,
      y: 0,
      width: 160,
      height: 160,
    });
  });
});
