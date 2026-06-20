import { create } from "zustand";
import type {
  MindShape,
  MindWire,
  MindGraphDoc,
  SelectedItem,
  ShapeKind,
  Point,
  ArrowStyle,
  LineStyle,
  TextSize,
  ShapeOpacity,
  WireThickness,
} from "../types";
import { nextId, resetCounters } from "../utils/ids";
import { snapToGrid } from "../utils/geometry";
import {
  getWireIdsConnectedToShape,
  findClosestConnectionPoint,
  findNearestWireSegment,
  getShapeBounds,
  createDefaultShape,
  normalizeSizeForKind,
} from "../utils/shape";

interface HistoryEntry {
  shapes: MindShape[];
  wires: MindWire[];
}

const DEFAULT_SHAPE_COLOR = "#9CA3AF";
const DEFAULT_WIRE_COLOR = "#111827";

function normalizeOrthogonalPath(points: Point[]): Point[] {
  if (points.length < 2) return points;

  const result: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    // Skip zero-length segments
    if (curr.x === prev.x && curr.y === prev.y) continue;

    if (result.length >= 2) {
      const pp = result[result.length - 2];
      // Remove colinear redundant middle point
      if (
        (prev.x === pp.x && prev.x === curr.x) ||
        (prev.y === pp.y && prev.y === curr.y)
      ) {
        result.pop();
      }
    }
    result.push(curr);
  }
  return result;
}

const VALID_TEXT_SIZES: TextSize[] = ["S", "M", "L", "XL"];
const VALID_OPACITIES: ShapeOpacity[] = ["light", "medium", "solid"];
const VALID_THICKNESSES: WireThickness[] = ["normal", "thick"];

function isValidTextSize(v: unknown): v is TextSize {
  return typeof v === "string" && VALID_TEXT_SIZES.includes(v as TextSize);
}

function isValidOpacity(v: unknown): v is ShapeOpacity {
  return typeof v === "string" && VALID_OPACITIES.includes(v as ShapeOpacity);
}

function isValidWireThickness(v: unknown): v is WireThickness {
  return typeof v === "string" && VALID_THICKNESSES.includes(v as WireThickness);
}

export type EditorMode = "select" | "place" | "wire";

export interface MindGraphState {
  shapes: MindShape[];
  wires: MindWire[];
  selectedItem: SelectedItem;
  marqueeItems: Array<
    | { type: "shape"; id: string }
    | { type: "wire"; id: string }
  >;
  showGrid: boolean;
  fileName: string;
  fileHandle: unknown;
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
  propertySession: HistoryEntry | null;

  clipboard: { shape?: MindShape } | null;
  pasteOffset: number;
  lastMousePos: Point;

  wireMode: boolean;
  wireAnchor: Point | null;
  pendingPoints: Point[];
  previewPoint: Point | null;

  toolMode: EditorMode;
  defaultShapeKind: ShapeKind;

  setFileName: (name: string) => void;
  setFileHandle: (handle: unknown) => void;
  toggleGrid: () => void;
  setToolMode: (mode: EditorMode) => void;
  setDefaultShapeKind: (kind: ShapeKind) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  addShape: (kind: ShapeKind, x: number, y: number) => void;
  moveShape: (id: string, x: number, y: number) => void;
  commitMoveShape: (id: string, oldX: number, oldY: number) => void;
  startShapeDrag: (id: string) => void;
  updateShape: (id: string, patch: Partial<MindShape>) => void;

  selectItem: (item: SelectedItem) => void;
  selectInMarquee: (x1: number, y1: number, x2: number, y2: number) => void;
  clearMarquee: () => void;
  deleteSelected: () => void;

  copyToClipboard: () => void;
  pasteFromClipboard: () => void;
  setLastMousePos: (x: number, y: number) => void;
  nudgeSelected: (dx: number, dy: number) => void;

  toggleWireMode: () => void;
  addWirePoint: (x: number, y: number) => void;
  setPreviewPoint: (x: number, y: number) => void;
  cancelWireMode: () => void;
  updateWire: (id: string, patch: Partial<MindWire>) => void;

  beginPropertySession: () => void;
  previewPropertyPatch: (
    type: "shape" | "wire",
    id: string,
    patch: Partial<MindShape> | Partial<MindWire>
  ) => void;
  commitPropertySession: () => void;

  loadDoc: (doc: MindGraphDoc) => void;
  newProject: () => void;
  getDoc: () => MindGraphDoc;
}

const MAX_HISTORY = 50;

export const useMindGraphStore = create<MindGraphState>((set, get) => ({
  shapes: [],
  wires: [],
  selectedItem: null,
  marqueeItems: [],
  showGrid: true,
  fileName: "untitled.mindbridge.mmd",
  fileHandle: null,
  undoStack: [],
  redoStack: [],
  propertySession: null,

  clipboard: null,
  pasteOffset: 0,
  lastMousePos: { x: 0, y: 0 },

  wireMode: false,
  toolMode: "select",
  defaultShapeKind: "rectangle",
  wireAnchor: null,
  pendingPoints: [],
  previewPoint: null,

  setFileName: (name) => set({ fileName: name }),
  setFileHandle: (handle) => set({ fileHandle: handle }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),

  setToolMode: (mode) => {
    set({
      toolMode: mode,
      wireMode: mode === "wire",
      wireAnchor: null,
      pendingPoints: [],
      previewPoint: null,
      selectedItem: null,
      propertySession: null,
    });
  },

  setDefaultShapeKind: (kind) => set({ defaultShapeKind: kind }),

  pushHistory: () => {
    const { shapes, wires, undoStack } = get();
    const entry: HistoryEntry = {
      shapes: JSON.parse(JSON.stringify(shapes)),
      wires: JSON.parse(JSON.stringify(wires)),
    };
    const newUndo = [...undoStack, entry];
    if (newUndo.length > MAX_HISTORY) newUndo.shift();
    set({ undoStack: newUndo, redoStack: [] });
  },

  undo: () => {
    const { undoStack, redoStack, shapes, wires } = get();
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    const current: HistoryEntry = {
      shapes: JSON.parse(JSON.stringify(shapes)),
      wires: JSON.parse(JSON.stringify(wires)),
    };
    const newRedo = [...redoStack, current];
    if (newRedo.length > MAX_HISTORY) newRedo.shift();
    set({
      shapes: prev.shapes,
      wires: prev.wires,
      undoStack: undoStack.slice(0, -1),
      redoStack: newRedo,
      selectedItem: null,
      propertySession: null,
    });
  },

  redo: () => {
    const { undoStack, redoStack, shapes, wires } = get();
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const current: HistoryEntry = {
      shapes: JSON.parse(JSON.stringify(shapes)),
      wires: JSON.parse(JSON.stringify(wires)),
    };
    const newUndo = [...undoStack, current];
    if (newUndo.length > MAX_HISTORY) newUndo.shift();
    set({
      shapes: next.shapes,
      wires: next.wires,
      undoStack: newUndo,
      redoStack: redoStack.slice(0, -1),
      selectedItem: null,
      propertySession: null,
    });
  },

  addShape: (kind, x, y) => {
    const snappedX = snapToGrid(x);
    const snappedY = snapToGrid(y);
    const id = nextId();
    const defaults = createDefaultShape(kind);
    const shape: MindShape = { id, x: snappedX, y: snappedY, ...defaults };
    get().pushHistory();
    set((state) => ({
      shapes: [...state.shapes, shape],
      selectedItem: { type: "shape", id },
    }));
  },

  moveShape: (id, x, y) => {
    const snappedX = snapToGrid(x);
    const snappedY = snapToGrid(y);
    set((state) => ({
      shapes: state.shapes.map((s) =>
        s.id !== id ? s : { ...s, x: snappedX, y: snappedY }
      ),
    }));
  },

  commitMoveShape: (id, oldX, oldY) => {
    const shape = get().shapes.find((s) => s.id === id);
    if (!shape || (shape.x === oldX && shape.y === oldY)) return;
  },

  startShapeDrag: (id) => {
    const state = get();
    const shape = state.shapes.find((s) => s.id === id);
    if (!shape) return;
    const wireIds = getWireIdsConnectedToShape(shape, state.wires);
    get().pushHistory();
    if (wireIds.length > 0) {
      set((s) => ({ wires: s.wires.filter((w) => !wireIds.includes(w.id)) }));
    }
  },

  updateShape: (id, patch) => {
    const state = get();
    const shape = state.shapes.find((s) => s.id === id);
    if (!shape) return;

    const hasGeometryChange = "kind" in patch || "size" in patch || "x" in patch || "y" in patch;
    get().pushHistory();

    if (hasGeometryChange) {
      const wireIds = getWireIdsConnectedToShape(shape, state.wires);
      set((s) => ({
        shapes: s.shapes.map((sh) => (sh.id !== id ? sh : { ...sh, ...patch })),
        wires: s.wires.filter((w) => !wireIds.includes(w.id)),
      }));
    } else {
      set((s) => ({
        shapes: s.shapes.map((sh) => (sh.id !== id ? sh : { ...sh, ...patch })),
      }));
    }
  },

  selectItem: (item) => set({ selectedItem: item, marqueeItems: [] }),

  selectInMarquee: (x1, y1, x2, y2) => {
    const { shapes, wires } = get();
    const left = Math.min(x1, x2), right = Math.max(x1, x2);
    const top = Math.min(y1, y2), bottom = Math.max(y1, y2);
    const items: Array<{ type: "shape"; id: string } | { type: "wire"; id: string }> = [];

    for (const shape of shapes) {
      const bounds = getShapeBounds(shape);
      if (bounds.x >= left && bounds.x + bounds.width <= right &&
          bounds.y >= top && bounds.y + bounds.height <= bottom) {
        items.push({ type: "shape", id: shape.id });
      }
    }
    for (const wire of wires) {
      if (wire.points.length > 0 && wire.points.every((p) => p.x >= left && p.x <= right && p.y >= top && p.y <= bottom)) {
        items.push({ type: "wire", id: wire.id });
      }
    }
    set({ marqueeItems: items, selectedItem: null, toolMode: "select" });
  },

  clearMarquee: () => set({ marqueeItems: [], selectedItem: null }),

  deleteSelected: () => {
    const { selectedItem, marqueeItems } = get();
    if (!selectedItem && marqueeItems.length === 0) return;
    get().pushHistory();

    const shapeIds = new Set(marqueeItems.filter((m) => m.type === "shape").map((m) => m.id));
    const wireIds = new Set(marqueeItems.filter((m) => m.type === "wire").map((m) => m.id));
    if (selectedItem?.type === "shape") shapeIds.add(selectedItem.id);
    if (selectedItem?.type === "wire") wireIds.add(selectedItem.id);

    const state = get();
    for (const shape of state.shapes) {
      if (shapeIds.has(shape.id)) {
        getWireIdsConnectedToShape(shape, state.wires).forEach((id) => wireIds.add(id));
      }
    }

    set((s) => ({
      shapes: s.shapes.filter((sh) => !shapeIds.has(sh.id)),
      wires: s.wires.filter((w) => !wireIds.has(w.id)),
      selectedItem: null,
      marqueeItems: [],
    }));
  },

  copyToClipboard: () => {
    const { selectedItem, shapes } = get();
    if (selectedItem?.type === "shape") {
      const shape = shapes.find((s) => s.id === selectedItem.id);
      if (shape) set({ clipboard: { shape: JSON.parse(JSON.stringify(shape)) }, pasteOffset: 0 });
    }
  },

  pasteFromClipboard: () => {
    const { clipboard, pasteOffset, lastMousePos } = get();
    if (!clipboard?.shape) return;
    get().pushHistory();
    const baseX = snapToGrid(lastMousePos.x);
    const baseY = snapToGrid(lastMousePos.y);
    const newShape: MindShape = { ...clipboard.shape, id: nextId(), x: baseX + pasteOffset * 20, y: baseY + pasteOffset * 20 };
    set((s) => ({
      shapes: [...s.shapes, newShape],
      selectedItem: { type: "shape", id: newShape.id },
      pasteOffset: pasteOffset + 1,
    }));
  },

  setLastMousePos: (x, y) => set({ lastMousePos: { x, y } }),

  nudgeSelected: (dx, dy) => {
    const { selectedItem } = get();
    if (selectedItem?.type !== "shape") return;
    const state = get();
    const shape = state.shapes.find((s) => s.id === selectedItem.id);
    if (!shape) return;
    const newX = snapToGrid(shape.x + dx), newY = snapToGrid(shape.y + dy);
    if (newX === shape.x && newY === shape.y) return;
    const wireIds = getWireIdsConnectedToShape(shape, state.wires);
    get().pushHistory();
    set((s) => ({
      shapes: s.shapes.map((sh) => (sh.id !== selectedItem.id ? sh : { ...sh, x: newX, y: newY })),
      wires: s.wires.filter((w) => !wireIds.includes(w.id)),
    }));
  },

  toggleWireMode: () => {
    const { wireMode } = get();
    if (wireMode) {
      set({ wireMode: false, toolMode: "select", wireAnchor: null, pendingPoints: [], previewPoint: null, selectedItem: null });
    } else {
      set({ wireMode: true, toolMode: "wire", wireAnchor: null, pendingPoints: [], previewPoint: null, selectedItem: null });
    }
  },

  addWirePoint: (x, y) => {
    const { wireAnchor, pendingPoints, shapes, wires: storeWires } = get();
    let tx = snapToGrid(x), ty = snapToGrid(y);

    const connPt = findClosestConnectionPoint({ x: tx, y: ty }, shapes);
    if (connPt) { tx = connPt.x; ty = connPt.y; }

    // Check wire segment hit
    let wireSegmentHit = false;
    const segHit = findNearestWireSegment({ x: tx, y: ty }, storeWires);
    if (segHit && !connPt) {
      tx = segHit.point.x;
      ty = segHit.point.y;
      wireSegmentHit = true;
    }

    const isTerminal = !!connPt || wireSegmentHit;

    if (!wireAnchor) {
      set({ wireAnchor: { x: tx, y: ty }, pendingPoints: [{ x: tx, y: ty }] });
      return;
    }
    if (tx === wireAnchor.x && ty === wireAnchor.y) return;

    const dx = Math.abs(tx - wireAnchor.x), dy = Math.abs(ty - wireAnchor.y);
    const bendX = dx >= dy ? tx : wireAnchor.x;
    const bendY = dx >= dy ? wireAnchor.y : ty;
    if (bendX === wireAnchor.x && bendY === wireAnchor.y) return;

    const newPoints = [...pendingPoints];
    if (isTerminal) {
      if (bendX !== tx || bendY !== ty) newPoints.push({ x: bendX, y: bendY });
      newPoints.push({ x: tx, y: ty });
      const wire: MindWire = {
        id: nextId(),
        points: normalizeOrthogonalPath(newPoints),
        text: "",
        color: DEFAULT_WIRE_COLOR,
        lineStyle: "solid",
        startArrow: "none",
        endArrow: "none",
        textSize: "S",
        bold: false,
        italic: false,
        thickness: "normal",
      };
      get().pushHistory();
      set({ wires: [...storeWires, wire], wireAnchor: null, pendingPoints: [], previewPoint: null });
      return;
    }
    newPoints.push({ x: bendX, y: bendY });
    set({ pendingPoints: newPoints, wireAnchor: { x: bendX, y: bendY } });
  },

  setPreviewPoint: (x, y) => set({ previewPoint: { x: snapToGrid(x), y: snapToGrid(y) } }),

  cancelWireMode: () => {
    set({ wireMode: false, toolMode: "select", wireAnchor: null, pendingPoints: [], previewPoint: null, selectedItem: null });
  },

  updateWire: (id, patch) => {
    get().pushHistory();
    set((s) => ({ wires: s.wires.map((w) => (w.id !== id ? w : { ...w, ...patch })) }));
  },

  beginPropertySession: () => {
    const { shapes, wires } = get();
    set({ propertySession: { shapes: JSON.parse(JSON.stringify(shapes)), wires: JSON.parse(JSON.stringify(wires)) } });
  },

  previewPropertyPatch: (type, id, patch) => {
    const { propertySession } = get();
    if (!propertySession) return;

    if (type === "shape") {
      const shapePatch = patch as Partial<MindShape>;
      const isGeometry = "kind" in shapePatch || "size" in shapePatch;

      if (isGeometry) {
        // Geometry: start from baseline for wire deletion tracking,
        // but preserve non-geometry fields from current live state
        const current = get();
        const currentShape = current.shapes.find((s) => s.id === id);
        if (!currentShape) return;
        let shapes = JSON.parse(JSON.stringify(propertySession.shapes)) as MindShape[];
        let wires = JSON.parse(JSON.stringify(propertySession.wires)) as MindWire[];
        const baseShape = shapes.find((s) => s.id === id);
        if (!baseShape) return;
        wires = wires.filter((w) => !getWireIdsConnectedToShape(baseShape, wires).includes(w.id));
        shapes = shapes.map((s) => (s.id !== id ? s : { ...s, ...currentShape, ...shapePatch }));
        set((prev) => ({ ...prev, shapes, wires }));
      } else {
        // Non-geometry: accumulate from current live state
        const current = get();
        let shapes = JSON.parse(JSON.stringify(current.shapes)) as MindShape[];
      const wires = JSON.parse(JSON.stringify(current.wires)) as MindWire[];
        shapes = shapes.map((s) => (s.id !== id ? s : { ...s, ...shapePatch }));
        set((prev) => ({ ...prev, shapes, wires }));
      }
    } else {
      // Wire: accumulate from current live state
      const current = get();
      let wires = JSON.parse(JSON.stringify(current.wires)) as MindWire[];
      wires = wires.map((w) => (w.id !== id ? w : { ...w, ...(patch as Partial<MindWire>) }));
      set((prev) => ({ ...prev, wires }));
    }
  },

  commitPropertySession: () => {
    const { propertySession, shapes, wires } = get();
    if (!propertySession) return;
    if (JSON.stringify(shapes) !== JSON.stringify(propertySession.shapes) ||
        JSON.stringify(wires) !== JSON.stringify(propertySession.wires)) {
      get().pushHistory();
    }
    set({ propertySession: null });
  },

  loadDoc: (doc) => {
    resetCounters();

    set({
      shapes: (doc.shapes || []).map((s) => ({
          ...s,
          kind: s.kind ?? "rectangle",
          size: normalizeSizeForKind(s.size, s.kind ?? "rectangle"),
          text: typeof s.text === "string" ? s.text : "输入文字",
          fillColor: s.fillColor ?? DEFAULT_SHAPE_COLOR,
          fillOpacity: isValidOpacity((s as Record<string, unknown>).fillOpacity) ? (s as Record<string, unknown>).fillOpacity as ShapeOpacity : "medium",
          textSize: isValidTextSize((s as Record<string, unknown>).textSize) ? (s as Record<string, unknown>).textSize as TextSize : "M",
          textBold: typeof (s as Record<string, unknown>).textBold === "boolean" ? (s as Record<string, unknown>).textBold as boolean : false,
          textItalic: typeof (s as Record<string, unknown>).textItalic === "boolean" ? (s as Record<string, unknown>).textItalic as boolean : false,
        })),
      wires: (doc.wires || []).map((w) => ({
        ...w,
        points: w.points || [],
        text: w.text ?? "",
        color: w.color ?? DEFAULT_WIRE_COLOR,
        lineStyle: (w.lineStyle as LineStyle) ?? "solid",
        startArrow: (w.startArrow as ArrowStyle) ?? "none",
        endArrow: (w.endArrow as ArrowStyle) ?? "none",
        textSize: isValidTextSize((w as Record<string, unknown>).textSize) ? (w as Record<string, unknown>).textSize as TextSize : "S",
        bold: typeof (w as Record<string, unknown>).bold === "boolean" ? (w as Record<string, unknown>).bold as boolean : false,
        italic: typeof (w as Record<string, unknown>).italic === "boolean" ? (w as Record<string, unknown>).italic as boolean : false,
        thickness: isValidWireThickness((w as Record<string, unknown>).thickness) ? (w as Record<string, unknown>).thickness as WireThickness : "normal",
      })),
      selectedItem: null,
      showGrid: typeof (doc as Record<string, unknown>).showGrid === "boolean" ? doc.showGrid : true,
      toolMode: "select",
      wireMode: false,
      wireAnchor: null,
      pendingPoints: [],
      previewPoint: null,
      undoStack: [],
      redoStack: [],
      propertySession: null,
    });
  },

  newProject: () => {
    resetCounters();
    set({
      shapes: [], wires: [], selectedItem: null, showGrid: true, toolMode: "select",
      wireMode: false, wireAnchor: null, pendingPoints: [], previewPoint: null,
      fileName: "untitled.mindbridge.mmd", fileHandle: null,
      undoStack: [], redoStack: [], propertySession: null,
    });
  },

  getDoc: () => {
    const { shapes, wires } = get();
    const { showGrid } = get();
    return { version: "mindbridge-1.1", shapes, wires, showGrid };
  },
}));
