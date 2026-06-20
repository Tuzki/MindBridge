import type { MindShape, Point, MindWire, ShapeKind } from "../types";
import { SHAPE_SIZE_GRID, TEXT_SIZE_PX } from "../types";
import { GRID_SIZE } from "./geometry";

export function getShapeBounds(
  shape: MindShape
): { x: number; y: number; width: number; height: number } {
  const g = SHAPE_SIZE_GRID[shape.size];
  const s = g * GRID_SIZE;
  switch (shape.kind) {
    case "rectangle":
    case "diamond":
    case "ellipse":
      return { x: shape.x - s, y: shape.y - s / 2, width: 2 * s, height: s };
    case "circle":
      return { x: shape.x - s, y: shape.y - s, width: 2 * s, height: 2 * s };
  }
}

export function getShapeConnectionPoints(shape: MindShape): {
  top: Point;
  right: Point;
  bottom: Point;
  left: Point;
} {
  const bounds = getShapeBounds(shape);
  const midX = bounds.x + bounds.width / 2;
  const midY = bounds.y + bounds.height / 2;
  return {
    top: { x: midX, y: bounds.y },
    right: { x: bounds.x + bounds.width, y: midY },
    bottom: { x: midX, y: bounds.y + bounds.height },
    left: { x: bounds.x, y: midY },
  };
}

export function verifyConnectionPointsOnGrid(shape: MindShape): boolean {
  const conns = getShapeConnectionPoints(shape);
  const pts = [conns.top, conns.right, conns.bottom, conns.left];
  return pts.every(
    (p) => p.x % GRID_SIZE === 0 && p.y % GRID_SIZE === 0
  );
}

const CONNECTION_TOLERANCE = 0.5;

function pointsEqual(a: Point, b: Point, tolerance: number): boolean {
  return Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance;
}

export function getWireIdsConnectedToShape(
  shape: MindShape,
  wires: MindWire[]
): string[] {
  const conns = getShapeConnectionPoints(shape);
  const connPoints = [conns.top, conns.right, conns.bottom, conns.left];
  const ids: string[] = [];

  for (const wire of wires) {
    if (wire.points.length < 2) continue;
    const first = wire.points[0];
    const last = wire.points[wire.points.length - 1];
    for (const cp of connPoints) {
      if (pointsEqual(first, cp, CONNECTION_TOLERANCE) ||
          pointsEqual(last, cp, CONNECTION_TOLERANCE)) {
        ids.push(wire.id);
        break;
      }
    }
  }
  return ids;
}

const SNAP_TOLERANCE = 12;

function pointDist(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function findClosestConnectionPoint(
  pt: Point,
  shapes: MindShape[]
): Point | null {
  let best: Point | null = null;
  let bestDist = Infinity;

  for (const shape of shapes) {
    const conns = getShapeConnectionPoints(shape);
    for (const cp of [conns.top, conns.right, conns.bottom, conns.left]) {
      const d = pointDist(pt, cp);
      if (d <= SNAP_TOLERANCE && d < bestDist) {
        best = cp;
        bestDist = d;
      }
    }
  }
  return best;
}

export function findShapeAtWireEndpoint(
  point: Point,
  shapes: MindShape[],
  tolerance: number = CONNECTION_TOLERANCE
): MindShape | null {
  for (const shape of shapes) {
    const conns = getShapeConnectionPoints(shape);
    const pts = [conns.top, conns.right, conns.bottom, conns.left];
    for (const cp of pts) {
      if (pointsEqual(point, cp, tolerance)) {
        return shape;
      }
    }
  }
  return null;
}

export function hitTestShape(
  px: number,
  py: number,
  shape: MindShape
): boolean {
  const bounds = getShapeBounds(shape);
  return (
    px >= bounds.x &&
    px <= bounds.x + bounds.width &&
    py >= bounds.y &&
    py <= bounds.y + bounds.height
  );
}

export function hitTestPointOnWireSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tolerance: number = 14
): boolean {
  if (x1 === x2) {
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    return Math.abs(px - x1) <= tolerance && py >= minY - tolerance && py <= maxY + tolerance;
  }
  if (y1 === y2) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    return Math.abs(py - y1) <= tolerance && px >= minX - tolerance && px <= maxX + tolerance;
  }
  return false;
}

export function hitTestWire(
  px: number,
  py: number,
  wire: MindWire,
  tolerance: number = 14
): boolean {
  for (let i = 1; i < wire.points.length; i++) {
    const a = wire.points[i - 1];
    const b = wire.points[i];
    if (hitTestPointOnWireSegment(px, py, a.x, a.y, b.x, b.y, tolerance)) {
      return true;
    }
  }
  return false;
}

export function getWireMidpoint(wire: MindWire): Point | null {
  if (wire.points.length < 2) return null;

  const lengths: number[] = [];
  let totalLen = 0;
  for (let i = 1; i < wire.points.length; i++) {
    const a = wire.points[i - 1];
    const b = wire.points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(len);
    totalLen += len;
  }

  const halfLen = totalLen / 2;
  let accum = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (accum + lengths[i] >= halfLen) {
      const ratio = (halfLen - accum) / lengths[i];
      const a = wire.points[i];
      const b = wire.points[i + 1];
      return {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio,
      };
    }
    accum += lengths[i];
  }

  return wire.points[wire.points.length - 1];
}

export const SHAPE_KINDS: { kind: MindShape["kind"]; label: string }[] = [
  { kind: "rectangle", label: "Rectangle" },
  { kind: "circle", label: "Circle" },
  { kind: "diamond", label: "Diamond" },
  { kind: "ellipse", label: "Ellipse" },
];

export function createDefaultShape(kind: ShapeKind): Omit<MindShape, "id" | "x" | "y"> {
  return {
    kind,
    size: kind === "circle" ? "S" : "M",
    text: "输入文字",
    fillColor: "#9CA3AF",
    fillOpacity: "medium",
    textSize: "M",
    textBold: false,
    textItalic: false,
  };
}

export function wireMarqueeHit(
  wire: MindWire,
  left: number,
  right: number,
  top: number,
  bottom: number
): boolean {
  for (const pt of wire.points) {
    if (pt.x >= left && pt.x <= right && pt.y >= top && pt.y <= bottom) {
      return true;
    }
  }
  return false;
}

export function normalizeSizeForKind(
  size: unknown,
  kind: ShapeKind
): MindShape["size"] {
  const validSizes = ["S", "M", "L", "XL", "XXL"] as const;
  if (typeof size === "string" && validSizes.includes(size as MindShape["size"])) {
    return size as MindShape["size"];
  }
  // Map legacy numeric sizes 2/4/6/8/10 → S/M/L/XL/XXL
  if (typeof size === "number") {
    if (size === 2) return "S";
    if (size === 4) return "M";
    if (size === 6) return "L";
    if (size === 8) return "XL";
    if (size === 10) return "XXL";
  }
  return kind === "circle" ? "S" : "M";
}

// ── Wire segment hit testing ──

export type WireSegmentHit = {
  wireId: string;
  segmentIndex: number;
  point: Point;
  distance: number;
};

export function projectPointToOrthogonalSegment(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): Point | null {
  if (x1 === x2) {
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    if (py >= minY && py <= maxY) return { x: x1, y: Math.round(py / GRID_SIZE) * GRID_SIZE };
    return null;
  }
  if (y1 === y2) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    if (px >= minX && px <= maxX) return { x: Math.round(px / GRID_SIZE) * GRID_SIZE, y: y1 };
    return null;
  }
  return null;
}

export function findNearestWireSegment(
  pt: Point,
  wires: MindWire[],
  tolerance: number = 10,
  excludeWireId?: string
): WireSegmentHit | null {
  let best: WireSegmentHit | null = null;
  let bestDist = Infinity;

  for (const wire of wires) {
    if (excludeWireId && wire.id === excludeWireId) continue;
    for (let i = 1; i < wire.points.length; i++) {
      const a = wire.points[i - 1], b = wire.points[i];
      const proj = projectPointToOrthogonalSegment(pt.x, pt.y, a.x, a.y, b.x, b.y);
      if (!proj) continue;
      // Projected point must be within segment bounds
      const segMinX = Math.min(a.x, b.x), segMaxX = Math.max(a.x, b.x);
      const segMinY = Math.min(a.y, b.y), segMaxY = Math.max(a.y, b.y);
      if (proj.x < segMinX || proj.x > segMaxX || proj.y < segMinY || proj.y > segMaxY) continue;
      const dist = Math.abs(pt.x - proj.x) + Math.abs(pt.y - proj.y);
      if (dist <= tolerance && dist < bestDist) {
        best = { wireId: wire.id, segmentIndex: i - 1, point: proj, distance: dist };
        bestDist = dist;
      }
    }
  }
  return best;
}

export { TEXT_SIZE_PX };

// ── Wire label placement ──

export type WireLabelPlacement = {
  x: number;
  y: number;
  textAnchor: "middle" | "start";
  dominantBaseline: "alphabetic" | "central";
};

const WIRE_STROKE_WIDTH = 2;

export function computeWireLabelPlacement(wire: MindWire): WireLabelPlacement | null {
  if (wire.points.length < 2) return null;

  // Find the longest horizontal or vertical segment
  let bestIdx = 0;
  let bestLen = 0;
  for (let i = 1; i < wire.points.length; i++) {
    const a = wire.points[i - 1], b = wire.points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > bestLen) { bestLen = len; bestIdx = i - 1; }
  }

  const a = wire.points[bestIdx], b = wire.points[bestIdx + 1];
  const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
  const isHorizontal = a.y === b.y;

  if (isHorizontal) {
    return {
      x: midX,
      y: midY - (WIRE_STROKE_WIDTH / 2 + 2),
      textAnchor: "middle",
      dominantBaseline: "alphabetic",
    };
  }
  return {
    x: midX + (WIRE_STROKE_WIDTH / 2 + 2),
    y: midY,
    textAnchor: "start",
    dominantBaseline: "central",
  };
}

// ── Junction points ──

export function isPointOnOrthogonalSegment(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number,
  tolerance: number = 0.5
): boolean {
  if (x1 === x2) {
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    return Math.abs(px - x1) <= tolerance && py >= minY - tolerance && py <= maxY + tolerance;
  }
  if (y1 === y2) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    return Math.abs(py - y1) <= tolerance && px >= minX - tolerance && px <= maxX + tolerance;
  }
  return false;
}

export type JunctionPoint = { x: number; y: number };

export function collectJunctionPoints(wires: MindWire[]): JunctionPoint[] {
  const seen = new Set<string>();
  const result: JunctionPoint[] = [];

  for (const wire of wires) {
    if (wire.points.length < 2) continue;
    const start = wire.points[0], end = wire.points[wire.points.length - 1];

    // Check if this wire's start/end lands on another wire's segment
    for (const other of wires) {
      if (other.id === wire.id || other.points.length < 2) continue;
      for (const pt of [start, end]) {
        const key = `${pt.x},${pt.y}`;
        if (seen.has(key)) continue;
        for (let i = 1; i < other.points.length; i++) {
          const a = other.points[i - 1], b = other.points[i];
          if (isPointOnOrthogonalSegment(pt.x, pt.y, a.x, a.y, b.x, b.y)) {
            result.push(pt);
            seen.add(key);
            break;
          }
        }
      }
    }
  }
  return result;
}
