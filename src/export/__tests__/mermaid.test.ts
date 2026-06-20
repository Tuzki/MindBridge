import { describe, it, expect } from "vitest";
import { exportMindGraphToMermaid } from "../mermaid";
import type { MindShape, MindWire } from "../../types";

function shape(overrides: Partial<MindShape> & { id: string; x: number; y: number }): MindShape {
  return { kind: "rectangle", size: "M", text: "输入文字", fillColor: "#9CA3AF", fillOpacity: "medium", textSize: "M", textBold: false, textItalic: false, ...overrides };
}
function wire(overrides: Partial<MindWire> & { id: string; points: Array<{ x: number; y: number }> }): MindWire {
  return { text: "", color: "#111827", lineStyle: "solid", startArrow: "none", endArrow: "none", textSize: "S", bold: false, italic: false, thickness: "normal", ...overrides };
}

describe("mermaid export", () => {
  it("empty doc", () => {
    const r = exportMindGraphToMermaid([], []);
    expect(r.text).toContain("flowchart LR");
    expect(r.warnings.length).toBeGreaterThanOrEqual(0);
  });

  it("single shape has label", () => {
    const r = exportMindGraphToMermaid([shape({ id: "s1", x: 0, y: 0, text: "Hello" })], []);
    expect(r.text).toContain("Hello");
    expect(r.text).toContain("N1");
    expect(r.text).toContain("classDef");
  });

  it("four shape kinds produce correct brackets", () => {
    const ss: MindShape[] = [
      shape({ id: "a", x: 0, y: 0, kind: "rectangle", text: "R" }),
      shape({ id: "b", x: 0, y: 80, kind: "circle", text: "C" }),
      shape({ id: "c", x: 0, y: 160, kind: "diamond", text: "D" }),
      shape({ id: "d", x: 0, y: 240, kind: "ellipse", text: "E" }),
    ];
    const r = exportMindGraphToMermaid(ss, []);
    expect(r.text).toContain('N1["');
    expect(r.text).toContain("N2((");
    expect(r.text).toContain("N3{");
    expect(r.text).toContain("N4([");
    expect(r.warnings.some((w) => w.code === "ELLIPSE_APPROXIMATED")).toBe(true);
  });

  it("Chinese and special chars preserved", () => {
    const r = exportMindGraphToMermaid([shape({ id: "s1", x: 0, y: 0, text: '通胀 "test"' })], []);
    expect(r.text).toContain("通胀");
  });

  it("bold labels contain ** markers", () => {
    const r = exportMindGraphToMermaid([shape({ id: "s1", x: 0, y: 0, text: "Bold", textBold: true })], []);
    expect(r.text).toContain("**Bold**");
  });

  it("italic and bold italic labels use Mermaid markdown strings", () => {
    const r = exportMindGraphToMermaid(
      [
        shape({ id: "s1", x: 0, y: 0, text: "Italic", textItalic: true }),
        shape({ id: "s2", x: 320, y: 0, text: "Both", textBold: true, textItalic: true }),
      ],
      [wire({ id: "w", points: [{ x: 80, y: 0 }, { x: 240, y: 0 }], text: "Line", italic: true })]
    );
    expect(r.text).toContain("`*Italic*`");
    expect(r.text).toContain("`***Both***`");
    expect(r.text).toContain("|\"`*Line*`\"|");
    expect(r.text).toContain("font-style:italic");
  });

  it("shape→shape with correct N ids", () => {
    const ss = [shape({ id: "s1", x: 100, y: 100 }), shape({ id: "s2", x: 300, y: 100 })];
    const w = wire({ id: "w", points: [{ x: 180, y: 100 }, { x: 220, y: 100 }] });
    const r = exportMindGraphToMermaid(ss, [w]);
    expect(r.text).toContain("N1");
    expect(r.text).toContain("N2");
    expect(r.text).toMatch(/N[12] ---/);
  });

  it("arrow styles: dual arrow produces <-->", () => {
    const ss = [shape({ id: "s1", x: 100, y: 100 }), shape({ id: "s2", x: 300, y: 100 })];
    const w1 = wire({ id: "w", points: [{ x: 180, y: 100 }, { x: 220, y: 100 }], startArrow: "toward-shape", endArrow: "toward-shape" });
    const r1 = exportMindGraphToMermaid(ss, [w1]);
    expect(r1.text).toContain("<-->");

    const w2 = wire({ id: "w", points: [{ x: 180, y: 100 }, { x: 220, y: 100 }], endArrow: "toward-shape" });
    const r2 = exportMindGraphToMermaid(ss, [w2]);
    expect(r2.text).toContain("-->");

    const w3 = wire({ id: "w", points: [{ x: 180, y: 100 }, { x: 220, y: 100 }], startArrow: "toward-shape" });
    const r3 = exportMindGraphToMermaid(ss, [w3]);
    expect(r3.text).toContain("-->"); // start arrow reverses direction

    const w4 = wire({ id: "w", points: [{ x: 180, y: 100 }, { x: 220, y: 100 }] });
    const r4 = exportMindGraphToMermaid(ss, [w4]);
    expect(r4.text).toContain("---");
    expect(r4.text).not.toContain("-->");
  });

  it("junction nodes use class syntax with classDef", () => {
    const wa = wire({ id: "wa", points: [{ x: 80, y: 80 }, { x: 200, y: 80 }] });
    const wb = wire({ id: "wb", points: [{ x: 140, y: 40 }, { x: 140, y: 80 }] });
    const r = exportMindGraphToMermaid([], [wa, wb]);
    expect(r.text).toContain("f-circ");
    expect(r.text).toMatch(/class J\d+.*junction/);
    expect(r.text).toContain("classDef junction");
  });

  it("no junction class or classDef when no junctions", () => {
    const r = exportMindGraphToMermaid([shape({ id: "s1", x: 0, y: 0 })], []);
    expect(r.text).not.toContain("class J");
    expect(r.text).not.toContain("classDef junction");
  });

  it("colors, classDef and linkStyle present", () => {
    const ss = [
      shape({ id: "s1", x: 100, y: 100, fillColor: "#EF4444", textSize: "L", textBold: true }),
      shape({ id: "s2", x: 300, y: 100, fillColor: "#3B82F6" }),
    ];
    const w = wire({ id: "w", points: [{ x: 180, y: 100 }, { x: 220, y: 100 }], color: "#EF4444", lineStyle: "dashed", textSize: "M", bold: true });
    const r = exportMindGraphToMermaid(ss, [w]);
    expect(r.text).toContain("classDef");
    expect(r.text).toContain("linkStyle");
    expect(r.text).toContain("stroke-dasharray");
  });

  it("thick edge emits doubled stroke width", () => {
    const ss = [shape({ id: "s1", x: 0, y: 0 }), shape({ id: "s2", x: 320, y: 0 })];
    const w = wire({ id: "w", points: [{ x: 80, y: 0 }, { x: 240, y: 0 }], thickness: "thick" });
    const r = exportMindGraphToMermaid(ss, [w]);
    expect(r.text).toContain("stroke-width:4px");
  });

  it("thick edge applies to all junction-split segments", () => {
    const ss = [shape({ id: "s1", x: 0, y: 0 }), shape({ id: "s2", x: 320, y: 0 })];
    const ws = [
      wire({ id: "main", points: [{ x: 80, y: 0 }, { x: 240, y: 0 }], thickness: "thick" }),
      wire({ id: "tap", points: [{ x: 160, y: 80 }, { x: 160, y: 0 }] }),
    ];
    const r = exportMindGraphToMermaid(ss, ws);
    expect(r.text).toContain("f-circ");
    expect(r.text).toMatch(/linkStyle \d+(,\d+)? .*stroke-width:4px/);
  });

  it("free endpoint produces warning", () => {
    const r = exportMindGraphToMermaid(
      [shape({ id: "s1", x: 0, y: 0 })],
      [wire({ id: "w", points: [{ x: 200, y: 200 }, { x: 300, y: 200 }], text: "Free" })]
    );
    expect(r.warnings.some((w) => w.code === "FREE_WIRE_ENDPOINT")).toBe(true);
  });

  // ── Economy diagram ──
  it("economy diagram: 6 shapes, junctions, dual arrow, classDef, linkStyle", () => {
    // Circle center at (540,40), M=4 grids → radius=80, bounds: (460,-40,160,160)
    // Connectors: top=(540,-40), right=(620,40), bottom=(540,120), left=(460,40)
    const ss: MindShape[] = [
      shape({ id: "rate",      x: 100,  y: 40,  kind: "diamond",   text: "加息",     fillColor: "#EF4444" }),
      shape({ id: "inflation", x: 320,  y: 40,  kind: "rectangle", text: "通胀",     fillColor: "#F97316" }),
      shape({ id: "cpi",       x: 540,  y: 40,  kind: "circle",    text: "CPI",      fillColor: "#3B82F6" }),
      shape({ id: "gdp",       x: 540,  y: 260, kind: "rectangle", text: "GDP",      fillColor: "#22C55E" }),
      shape({ id: "ue",        x: 100,  y: 260, kind: "rectangle", text: "失业率",    fillColor: "#8B5CF6" }),
      shape({ id: "welfare",   x: 100,  y: 480, kind: "rectangle", text: "社会福利",  fillColor: "#EC4899" }),
    ];

    const ws: MindWire[] = [
      wire({ id: "L1", points: [{ x: 180, y: 40 }, { x: 240, y: 40 }], text: "L1" }),
      wire({ id: "L2", points: [{ x: 400, y: 40 }, { x: 460, y: 40 }], text: "L2" }),
      wire({ id: "L3", points: [{ x: 540, y: 220 }, { x: 540, y: 120 }], text: "L3", startArrow: "toward-shape", endArrow: "toward-shape" }),
      wire({ id: "L4", points: [{ x: 180, y: 260 }, { x: 400, y: 260 }], text: "" }),
      wire({ id: "L5", points: [{ x: 400, y: 260 }, { x: 400, y: 480 }, { x: 180, y: 480 }], text: "L5" }),
      wire({ id: "L6", points: [{ x: 100, y: 440 }, { x: 100, y: 80 }, { x: 320, y: 80 }], text: "L6", endArrow: "toward-shape" }),
      wire({ id: "L7", points: [{ x: 180, y: 480 }, { x: 180, y: 260 }], text: "L7" }),
      wire({ id: "L8", points: [{ x: 540, y: 120 }, { x: 540, y: 220 }], text: "L8" }),
    ];
    const r = exportMindGraphToMermaid(ss, ws);

    expect(r.text).toContain("N1{");  // diamond
    expect(r.text).toContain("((");   // circle
    expect(r.text).toContain("f-circ"); // junctions
    expect(r.text).toContain("<-->"); // dual arrow
    expect(r.text).toContain("classDef");
    expect(r.text).toContain("linkStyle");
    // Labels
    expect(r.text).toContain("L1");
    expect(r.text).toContain("L2");
    expect(r.text).toContain("L3");
    expect(r.text).toContain("L8");
  });
});
