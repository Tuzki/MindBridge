export const GRID_SIZE = 20;

export function snapToGrid(val: number): number {
  const result = Math.round(val / GRID_SIZE) * GRID_SIZE;
  return result === 0 ? 0 : result; // Normalize -0 to 0
}

export function snapPoint(x: number, y: number): { x: number; y: number } {
  return { x: snapToGrid(x), y: snapToGrid(y) };
}

export function rotatePoint(
  px: number,
  py: number,
  cx: number,
  cy: number,
  deg: 0 | 90 | 180 | 270
): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: snapToGrid(cx + dx * cos - dy * sin),
    y: snapToGrid(cy + dx * sin + dy * cos),
  };
}

export function getPinWorldPosition(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  rotation: 0 | 90 | 180 | 270,
  flipH: boolean = false,
  flipV: boolean = false
): { x: number; y: number } {
  const lx = flipH ? -dx : dx;
  const ly = flipV ? -dy : dy;
  return rotatePoint(cx + lx, cy + ly, cx, cy, rotation);
}
