export type ShapeKind = "rectangle" | "circle" | "diamond" | "ellipse";

export type ShapeSize = "S" | "M" | "L" | "XL" | "XXL";
export type TextSize = "S" | "M" | "L" | "XL";
export type ShapeOpacity = "light" | "medium" | "solid";

export const SHAPE_SIZE_GRID: Record<ShapeSize, number> = {
  S: 2, M: 4, L: 6, XL: 8, XXL: 10,
} as const;

export const TEXT_SIZE_PX: Record<TextSize, number> = {
  S: 12, M: 20, L: 32, XL: 48,
} as const;

export const SHAPE_OPACITY_VALUE: Record<ShapeOpacity, number> = {
  light: 0.3, medium: 0.6, solid: 1,
} as const;

export const SHAPE_SIZE_OPTIONS: ShapeSize[] = ["S", "M", "L", "XL", "XXL"];
export const TEXT_SIZE_OPTIONS: TextSize[] = ["S", "M", "L", "XL"];
export const OPACITY_OPTIONS: ShapeOpacity[] = ["light", "medium", "solid"];

export type MindShape = {
  id: string;
  x: number;
  y: number;
  kind: ShapeKind;
  size: ShapeSize;
  text: string;
  fillColor: string;
  fillOpacity: ShapeOpacity;
  textSize: TextSize;
  textBold: boolean;
  textItalic: boolean;
};

export type Point = { x: number; y: number };

export type ArrowStyle = "none" | "toward-shape";
export type LineStyle = "solid" | "dashed";
export type WireThickness = "normal" | "thick";

export type MindWire = {
  id: string;
  points: Point[];
  text: string;
  color: string;
  lineStyle: LineStyle;
  startArrow: ArrowStyle;
  endArrow: ArrowStyle;
  textSize: TextSize;
  bold: boolean;
  italic: boolean;
  thickness: WireThickness;
};

export type SelectedItem =
  | { type: "shape"; id: string }
  | { type: "wire"; id: string }
  | null;

export type MindGraphDoc = {
  version: "mindbridge-1.1";
  shapes: MindShape[];
  wires: MindWire[];
  showGrid: boolean;
};
