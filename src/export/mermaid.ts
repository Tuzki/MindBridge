import type { MindShape, MindWire, Point } from "../types";
import { SHAPE_OPACITY_VALUE, TEXT_SIZE_PX } from "../types";
import { getShapeConnectionPoints, collectJunctionPoints } from "../utils/shape";

// ── Hex helpers ──

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const v = hex.replace("#", "");
  return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}

function compositeOnWhite(hex: string, opacity: number): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r * opacity + 255 * (1 - opacity), g * opacity + 255 * (1 - opacity), b * opacity + 255 * (1 - opacity));
}

// ── Types ──

export type MermaidExportWarning = {
  code: "FREE_WIRE_ENDPOINT" | "UNRESOLVED_TOPOLOGY" | "ELLIPSE_APPROXIMATED" | "STYLE_FALLBACK";
  objectId?: string;
  message: string;
};

export type MermaidExportResult = {
  text: string;
  warnings: MermaidExportWarning[];
};

interface ShapeNode {
  kind: "shape";
  id: string;
  sourceShapeId: string;
  shape: MindShape;
  styleClass: string;
}

interface JunctionNode {
  kind: "junction";
  id: string;
  point: Point;
}

type TopoNode = ShapeNode | JunctionNode;

interface TopoEdge {
  id: string;
  sourceWireId: string;
  from: string;
  to: string;
  startArrow: boolean;
  endArrow: boolean;
  label: string;
  hasLabel: boolean;
  stroke: string;
  strokeDasharray: string | null;
  textColor: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  thickness: MindWire["thickness"];
}

interface TopoGraph {
  nodes: TopoNode[];
  edges: TopoEdge[];
  warnings: MermaidExportWarning[];
  shapeIdToNid: Map<string, string>;
  styleClasses: Map<string, string>;
}

// ── Text escape ──

function escapeMermaidText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/#/g, "#")
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\|/g, "\\|");
}

function formatLabel(text: string, bold: boolean, italic: boolean): string {
  const e = escapeMermaidText(text);
  if (bold && italic) return '"`***' + e + '***`"';
  if (bold) return '"`**' + e + '**`"';
  if (italic) return '"`*' + e + '*`"';
  return '"' + e + '"';
}

// ── Shape → Mermaid node text ──

function shapeToNodeText(nid: string, shape: MindShape, cls: string): string {
  const label = formatLabel(shape.text || "", shape.textBold, shape.textItalic);
  switch (shape.kind) {
    case "rectangle": return "  " + nid + "[" + label + "]:::" + cls;
    case "circle":    return "  " + nid + "((" + label + ")):::" + cls;
    case "diamond":   return "  " + nid + "{" + label + "}:::" + cls;
    case "ellipse":   return "  " + nid + "([" + label + "]):::" + cls;
  }
}

// ── Wire splitting at junctions ──

interface WireSubpath {
  points: Point[];
  wire: MindWire;
}

function splitWireAtJunctions(wire: MindWire, junctions: Point[]): WireSubpath[] {
  // Insert junctions into wire path
  const augmented: Point[] = [wire.points[0]];
  for (let i = 1; i < wire.points.length; i++) {
    const a = wire.points[i - 1], b = wire.points[i];
    const onSeg: Point[] = [];
    for (const j of junctions) {
      if (a.x === b.x && j.x === a.x) {
        const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
        if (j.y > lo && j.y < hi) onSeg.push(j);
      } else if (a.y === b.y && j.y === a.y) {
        const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
        if (j.x > lo && j.x < hi) onSeg.push(j);
      }
    }
    if (a.x === b.x) onSeg.sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y));
    else onSeg.sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x));
    for (const j of onSeg) augmented.push(j);
    augmented.push(b);
  }

  // Split at junctions
  const jKeys = new Set(junctions.map((j) => j.x + "," + j.y));
  const subs: WireSubpath[] = [];
  let cur: Point[] = [];
  for (let i = 0; i < augmented.length; i++) {
    cur.push(augmented[i]);
    if (jKeys.has(augmented[i].x + "," + augmented[i].y) && cur.length >= 2) {
      subs.push({ points: [...cur], wire });
      cur = [augmented[i]];
    }
  }
  if (cur.length >= 2) subs.push({ points: cur, wire });
  return subs.length > 0 ? subs : [{ points: wire.points, wire }];
}

// ── Endpoint mapping ──

function mapEndpoint(
  pt: Point,
  shapes: MindShape[],
  shapeIdToNid: Map<string, string>,
  junctionMap: Map<string, string>
): { nodeId: string | null; warning: MermaidExportWarning | null } {
  // 1. Shape ports (priority)
  for (const shape of shapes) {
    const conns = getShapeConnectionPoints(shape);
    for (const cp of [conns.top, conns.right, conns.bottom, conns.left]) {
      if (cp.x === pt.x && cp.y === pt.y) {
        return { nodeId: shapeIdToNid.get(shape.id) || null, warning: null };
      }
    }
  }
  // 2. Junction
  const jid = junctionMap.get(pt.x + "," + pt.y);
  if (jid) return { nodeId: jid, warning: null };
  // 3. Free
  return { nodeId: null, warning: { code: "FREE_WIRE_ENDPOINT", message: "Endpoint at (" + pt.x + "," + pt.y + ") not connected" } };
}

// ── Compile: doc → TopoGraph ──

function buildTopology(shapes: MindShape[], wires: MindWire[]): TopoGraph {
  const warnings: MermaidExportWarning[] = [];
  const nodes: TopoNode[] = [];
  const edges: TopoEdge[] = [];
  const shapeIdToNid = new Map<string, string>();
  const styleClasses = new Map<string, string>();

  // Shape nodes
  shapes.forEach((shape, i) => {
    const nid = "N" + (i + 1);
    shapeIdToNid.set(shape.id, nid);
    const fill = compositeOnWhite(shape.fillColor, SHAPE_OPACITY_VALUE[shape.fillOpacity]);
    const fs = TEXT_SIZE_PX[shape.textSize];
    const sig = fill + "|" + fs + "|" + (shape.textBold ? "1" : "0") + "|" + (shape.textItalic ? "1" : "0");
    let cls = styleClasses.get(sig);
    if (!cls) { cls = "ns" + (styleClasses.size + 1); styleClasses.set(sig, cls); }
    nodes.push({ kind: "shape", id: nid, sourceShapeId: shape.id, shape, styleClass: cls });
    if (shape.kind === "ellipse") {
      warnings.push({ code: "ELLIPSE_APPROXIMATED", objectId: shape.id, message: 'Ellipse "' + shape.text + '" → Stadium' });
    }
  });

  // Junctions
  const junctionPts = collectJunctionPoints(wires);
  junctionPts.sort((a, b) => a.y - b.y || a.x - b.x);
  const junctionMap = new Map<string, string>();
  junctionPts.forEach((jp, i) => {
    const jid = "J" + (i + 1);
    junctionMap.set(jp.x + "," + jp.y, jid);
    nodes.push({ kind: "junction", id: jid, point: jp });
  });

  // Wire → subpaths → edges
  let eIdx = 0;
  const wireLabelPlaced = new Set<string>();

  wires.forEach((wire) => {
    if (wire.points.length < 2) return;
    const subs = splitWireAtJunctions(wire, junctionPts);
    // Place label on longest subpath
    let labelSubIdx = -1;
    let labelSubLen = 0;
    subs.forEach((sub, si) => {
      let len = 0;
      for (let i = 1; i < sub.points.length; i++) {
        len += Math.hypot(sub.points[i].x - sub.points[i - 1].x, sub.points[i].y - sub.points[i - 1].y);
      }
      if (len > labelSubLen) { labelSubLen = len; labelSubIdx = si; }
    });

    subs.forEach((sub, si) => {
      const startPt = sub.points[0];
      const endPt = sub.points[sub.points.length - 1];
      const sm = mapEndpoint(startPt, shapes, shapeIdToNid, junctionMap);
      const em = mapEndpoint(endPt, shapes, shapeIdToNid, junctionMap);
      if (sm.warning) warnings.push(sm.warning);
      if (em.warning) warnings.push(em.warning);
      if (!sm.nodeId || !em.nodeId || sm.nodeId === em.nodeId) return;

      const isFirst = si === 0;
      const isLast = si === subs.length - 1;
      const hasStartArrow = isFirst && wire.startArrow !== "none";
      const hasEndArrow = isLast && wire.endArrow !== "none";
      const label = (si === labelSubIdx && wire.text && !wireLabelPlaced.has(wire.id)) ? wire.text : "";
      if (label) wireLabelPlaced.add(wire.id);

      edges.push({
        id: "E" + eIdx,
        sourceWireId: wire.id,
        from: sm.nodeId,
        to: em.nodeId,
        startArrow: hasStartArrow,
        endArrow: hasEndArrow,
        label,
        hasLabel: !!label,
        stroke: wire.color,
        strokeDasharray: wire.lineStyle === "dashed" ? "6 4" : null,
        textColor: wire.color,
        fontSize: TEXT_SIZE_PX[wire.textSize],
        bold: wire.bold,
        italic: wire.italic,
        thickness: wire.thickness,
      });
      eIdx++;
    });
  });

  return { nodes, edges, warnings, shapeIdToNid, styleClasses };
}

// ── Text generation ──

function generateText(g: TopoGraph): string {
  const lines: string[] = [];
  lines.push("%% Generated by MindBridge 1.0");
  lines.push("%% Mermaid target: 11.3+");
  lines.push("flowchart LR");
  lines.push("");

  const shapeNodes = g.nodes.filter((n): n is ShapeNode => n.kind === "shape");
  const junctionNodes = g.nodes.filter((n): n is JunctionNode => n.kind === "junction");

  if (shapeNodes.length > 0) {
    lines.push("  %% Shapes");
    shapeNodes.forEach((n) => lines.push(shapeToNodeText(n.id, n.shape, n.styleClass)));
    lines.push("");
  }

  if (junctionNodes.length > 0) {
    lines.push("  %% Junctions");
    junctionNodes.forEach((n) => lines.push("  " + n.id + "@{ shape: f-circ, label: \"\" }"));
    const jIds = junctionNodes.map((n) => n.id).join(",");
    lines.push("  class " + jIds + " junction");
    lines.push("");
  }

  if (g.edges.length > 0) {
    lines.push("  %% Lines");
    g.edges.forEach((e) => {
      const l = e.hasLabel ? "|" + formatLabel(e.label, e.bold, e.italic) + "|" : "";
      if (e.startArrow && e.endArrow) lines.push("  " + e.from + " <-->" + l + " " + e.to);
      else if (e.startArrow) lines.push("  " + e.to + " -->" + l + " " + e.from);
      else if (e.endArrow) lines.push("  " + e.from + " -->" + l + " " + e.to);
      else lines.push("  " + e.from + " ---" + l + " " + e.to);
    });
    lines.push("");
  }

  // classDef for shapes
  if (g.styleClasses.size > 0) {
    lines.push("  %% Node styles");
    g.styleClasses.forEach((cls, sig) => {
      const [fill, fs, b, i] = sig.split("|");
      const p: string[] = ["fill:" + fill, "stroke:#111827", "color:#111827", "font-size:" + fs + "px"];
      if (b === "1") p.push("font-weight:700");
      if (i === "1") p.push("font-style:italic");
      lines.push("  classDef " + cls + " " + p.join(","));
    });
    lines.push("");
  }

  // classDef for junctions
  if (junctionNodes.length > 0) {
    lines.push("  classDef junction fill:#1f2937,stroke:#1f2937,color:transparent");
    lines.push("");
  }

  // linkStyle for edges
  const edgeStyleMap = new Map<string, number[]>();
  g.edges.forEach((e, i) => {
    const sig = [
      e.stroke,
      e.strokeDasharray || "",
      e.textColor,
      String(e.fontSize),
      e.bold ? "1" : "0",
      e.italic ? "1" : "0",
      e.thickness,
    ].join("|");
    if (!edgeStyleMap.has(sig)) edgeStyleMap.set(sig, []);
    edgeStyleMap.get(sig)!.push(i);
  });

  if (edgeStyleMap.size > 0) {
    lines.push("  %% Line styles");
    edgeStyleMap.forEach((idxs, sig) => {
      const [stroke, dash, tc, fs, b, i, thickness] = sig.split("|");
      const strokeWidth = thickness === "thick" ? "4px" : "2px";
      const p: string[] = ["stroke:" + stroke, "stroke-width:" + strokeWidth, "color:" + tc, "font-size:" + fs + "px"];
      if (b === "1") p.push("font-weight:700");
      if (i === "1") p.push("font-style:italic");
      if (dash) p.push("stroke-dasharray:6 4");
      lines.push("  linkStyle " + idxs.join(",") + " " + p.join(","));
    });
    lines.push("");
  }

  if (g.warnings.length > 0) {
    g.warnings.forEach((w) => lines.push("%% " + w.code + ": " + w.message));
  }

  return lines.join("\n") + "\n";
}

// ── Public API ──

export function exportMindGraphToMermaid(shapes: MindShape[], wires: MindWire[]): MermaidExportResult {
  const g = buildTopology(shapes, wires);
  return { text: generateText(g), warnings: g.warnings };
}
