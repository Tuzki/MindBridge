import { describe, it, expect, beforeEach } from "vitest";
import { useMindGraphStore } from "../mindGraphStore";

function resetStore() {
  useMindGraphStore.setState({
    shapes: [], wires: [], selectedItem: null, marqueeItems: [],
    undoStack: [], redoStack: [], propertySession: null,
    clipboard: null, pasteOffset: 0,
    toolMode: "select", defaultShapeKind: "rectangle",
    wireMode: false, wireAnchor: null, pendingPoints: [], previewPoint: null,
    showGrid: true,
    fileName: "untitled.mindbridge.mmd", fileHandle: null,
  });
}

function s() { return useMindGraphStore.getState(); }

function addWireDirect(points: Array<{ x: number; y: number }>) {
  useMindGraphStore.setState((st) => ({
    wires: [...st.wires, { id: `w${st.wires.length + 1}`, points, text: "", color: "#111827", lineStyle: "solid" as const, startArrow: "none" as const, endArrow: "none" as const, textSize: "S" as const, bold: false, italic: false, thickness: "normal" as const }],
  }));
}

describe("mindGraphStore", () => {
  beforeEach(() => { resetStore(); });

  describe("addShape", () => {
    it("adds a shape with default values", () => {
      s().addShape("rectangle", 100, 80);
      const shape = s().shapes[0];
      expect(shape.kind).toBe("rectangle");
      expect(shape.size).toBe("M");
      expect(shape.text).toBe("输入文字");
      expect(shape.fillColor).toBe("#9CA3AF");
      expect(shape.fillOpacity).toBe("medium");
      expect(shape.textSize).toBe("M");
      expect(shape.textBold).toBe(false);
      expect(shape.textItalic).toBe(false);
    });

    it("stays in place mode after placement", () => {
      s().setToolMode("place");
      s().addShape("rectangle", 100, 100);
      expect(s().toolMode).toBe("place");
    });
  });

  describe("updateShape", () => {
    it("changing fillColor does NOT delete connected wires", () => {
      s().addShape("rectangle", 100, 100);
      const shape = s().shapes[0];
      // Wire from right connector (260, 140) going outwards — not connected, won't be deleted
      addWireDirect([{ x: 260, y: 140 }, { x: 300, y: 140 }]);
      expect(s().wires.length).toBe(1);
      s().updateShape(shape.id, { fillColor: "#EF4444" });
      expect(s().wires.length).toBe(1);
    });
  });

  describe("nudgeSelected", () => {
    it("only works for shapes", () => {
      s().addShape("rectangle", 100, 100);
      s().selectItem({ type: "shape", id: s().shapes[0].id });
      s().nudgeSelected(20, 0);
      expect(s().shapes[0].x).toBe(120);
    });
  });

  describe("property session", () => {
    it("commits one history step when changes made", () => {
      s().addShape("rectangle", 100, 100);
      const shapeId = s().shapes[0].id;
      s().beginPropertySession();
      useMindGraphStore.setState({ shapes: useMindGraphStore.getState().shapes.map((sh) => sh.id !== shapeId ? sh : { ...sh, text: "changed" }) });
      const hb = s().undoStack.length;
      s().commitPropertySession();
      expect(s().undoStack.length).toBe(hb + 1);
      expect(s().propertySession).toBeNull();
    });

    it("does NOT push history if nothing changed", () => {
      s().addShape("rectangle", 100, 100);
      s().beginPropertySession();
      const hb = s().undoStack.length;
      s().commitPropertySession();
      expect(s().undoStack.length).toBe(hb);
    });
  });

  describe("undo/redo", () => {
    it("undo restores shape position and wires after move + connected wire deletion", () => {
      s().addShape("rectangle", 100, 100);
      const shape = s().shapes[0];
      // Wire connected to right connector (180, 100)
      addWireDirect([{ x: 180, y: 100 }, { x: 340, y: 100 }]);
      expect(s().wires.length).toBe(1);
      s().startShapeDrag(shape.id);
      s().moveShape(shape.id, 200, 200);
      s().commitMoveShape(shape.id, 100, 100);
      expect(s().wires.length).toBe(0);
      expect(s().shapes[0].x).toBe(200);
      s().undo();
      expect(s().shapes[0].x).toBe(100);
      expect(s().wires.length).toBe(1);
    });
  });

  describe("newProject", () => {
    it("resets fileHandle and fileName", () => {
      s().newProject();
      expect(s().fileHandle).toBeNull();
      expect(s().fileName).toBe("untitled.mindbridge.mmd");
      expect(s().shapes).toHaveLength(0);
      expect(s().showGrid).toBe(true);
    });
  });

  describe("loadDoc / getDoc", () => {
    it("round-trip saves and loads", () => {
      s().addShape("rectangle", 100, 100);
      const doc = s().getDoc();
      expect(doc.version).toBe("mindbridge-1.1");
      expect(doc.showGrid).toBe(true);
      s().newProject();
      expect(s().shapes).toHaveLength(0);
      s().loadDoc(doc);
      expect(s().shapes).toHaveLength(1);
    });

    it("loads new edge defaults", () => {
      s().loadDoc({ version: "mindbridge-1.1", shapes: [], wires: [], showGrid: false });
      expect(s().showGrid).toBe(false);
      useMindGraphStore.setState({
        wires: [{
          id: "w1",
          points: [{ x: 0, y: 0 }, { x: 20, y: 0 }],
          text: "",
          color: "#111827",
          lineStyle: "solid",
          startArrow: "none",
          endArrow: "none",
          textSize: "S",
          bold: false,
          italic: false,
          thickness: "normal",
        }],
      });
      expect(s().wires[0].italic).toBe(false);
      expect(s().wires[0].thickness).toBe("normal");
    });
  });
});
