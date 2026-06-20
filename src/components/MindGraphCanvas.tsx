import React, { useRef, useEffect, useCallback, useState } from "react";
import { useMindGraphStore } from "../store/mindGraphStore";
import type { MindShape, Point, SelectedItem } from "../types";
import { SHAPE_SIZE_GRID, TEXT_SIZE_PX, SHAPE_OPACITY_VALUE } from "../types";
import { GRID_SIZE } from "../utils/geometry";
import {
  getShapeBounds,
  getShapeConnectionPoints,
  findShapeAtWireEndpoint,
  findNearestWireSegment,
  computeWireLabelPlacement,
  collectJunctionPoints,
} from "../utils/shape";
import { isEditableTarget } from "../utils/keyboard";
import {
  newMindBridgeDocument,
  openMindBridgeDocument,
  saveMindBridgeDocument,
  saveMindBridgeDocumentAs,
} from "../actions/fileActions";
import PropertyDialog from "./PropertyDialog";
import "./MindGraphCanvas.css";

const CANVAS_WIDTH = 6000;
const CANVAS_HEIGHT = 4000;

function computePreviewPoints(anchor: Point, mouse: Point): { bend: Point; straight?: boolean } {
  const dx = Math.abs(mouse.x - anchor.x), dy = Math.abs(mouse.y - anchor.y);
  return dx >= dy
    ? { bend: { x: mouse.x, y: anchor.y }, straight: anchor.y === mouse.y }
    : { bend: { x: anchor.x, y: mouse.y }, straight: anchor.x === mouse.x };
}

const MindGraphCanvas: React.FC = () => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, w: 1200, h: 800 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragItemId, setDragItemId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoveredShapeId, setHoveredShapeId] = useState<string | null>(null);
  const dragStartPos = useRef<Point | null>(null);
  const dragStarted = useRef(false);
  const marqueeJustHandled = useRef(false);
  const [marqueeStart, setMarqueeStart] = useState<Point | null>(null);
  const [marqueeCurrent, setMarqueeCurrent] = useState<Point | null>(null);
  const [dialogItem, setDialogItem] = useState<SelectedItem>(null);

  const {
    shapes, wires, selectedItem, marqueeItems, showGrid, toolMode, defaultShapeKind,
    wireMode, wireAnchor, pendingPoints, previewPoint,
    addShape, selectItem, selectInMarquee, moveShape, deleteSelected,
    commitMoveShape, undo, redo,
    toggleWireMode, addWirePoint, setPreviewPoint, cancelWireMode,
    copyToClipboard, pasteFromClipboard, nudgeSelected, setLastMousePos, setToolMode, toggleGrid,
  } = useMindGraphStore();

  const getSvgCoords = useCallback((e: React.MouseEvent) => {
    const svg = svgRef.current; if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM(); if (!ctm) return { x: 0, y: 0 };
    const t = pt.matrixTransform(ctm.inverse()); return { x: t.x, y: t.y };
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const svg = svgRef.current; if (!svg) return;
    const point = svg.createSVGPoint(); point.x = e.clientX; point.y = e.clientY;
    const ctm = svg.getScreenCTM(); if (!ctm) return;
    const anchor = point.matrixTransform(ctm.inverse());
    setViewBox((prev) => {
      const unclampedW = prev.w * (e.deltaY > 0 ? 1.1 : 0.9);
      const newW = Math.min(CANVAS_WIDTH, Math.max(200, unclampedW));
      const s = newW / prev.w;
      return { x: anchor.x - (anchor.x - prev.x) * s, y: anchor.y - (anchor.y - prev.y) * s, w: newW, h: prev.h * s };
    });
  }, []);

  const handleSvgMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 1 || (e.button === 0 && e.ctrlKey)) { e.preventDefault(); setIsPanning(true); setPanStart({ x: e.clientX, y: e.clientY }); return; }
    if (e.button !== 0) return;
    if (wireMode) { addWirePoint(getSvgCoords(e).x, getSvgCoords(e).y); return; }
    const target = e.target as Element;
    const wireHit = target.closest(".wire-hitbox") as SVGElement | null;
    if (wireHit) { selectItem({ type: "wire", id: wireHit.getAttribute("data-wire-id") || "" }); return; }
    const wireTextHit = target.closest(".wire-text-hitbox") as SVGElement | null;
    if (wireTextHit) { selectItem({ type: "wire", id: wireTextHit.getAttribute("data-wire-id") || "" }); return; }
    const shapeHit = target.closest(".shape-hitbox") as SVGElement | null;
    if (shapeHit) {
      const shapeId = shapeHit.getAttribute("data-shape-id") || "";
      selectItem({ type: "shape", id: shapeId });
      if (toolMode === "select") {
        const coords = getSvgCoords(e);
        const shape = shapes.find((s) => s.id === shapeId);
        if (shape) {
          dragStartPos.current = { x: shape.x, y: shape.y };
          setDragging(true); setDragItemId(shapeId);
          setDragOffset({ x: coords.x - shape.x, y: coords.y - shape.y });
        }
      }
      return;
    }
    if (toolMode === "select") { e.stopPropagation(); e.preventDefault(); const c = getSvgCoords(e); setMarqueeStart(c); setMarqueeCurrent(c); }
  }, [wireMode, getSvgCoords, addWirePoint, selectItem, shapes, toolMode]);

  const handleSvgMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning) { const dx = e.clientX - panStart.x; setViewBox((p) => ({ ...p, x: p.x - dx, y: p.y - (e.clientY - panStart.y) })); setPanStart({ x: e.clientX, y: e.clientY }); return; }
    const coords = getSvgCoords(e); setLastMousePos(coords.x, coords.y);
    if (wireMode && wireAnchor) { setPreviewPoint(coords.x, coords.y); return; }
    if (dragging && dragItemId && toolMode === "select") {
      if (!dragStarted.current) { dragStarted.current = true; useMindGraphStore.getState().startShapeDrag(dragItemId); }
      moveShape(dragItemId, coords.x - dragOffset.x, coords.y - dragOffset.y);
      return;
    }
    if (marqueeStart) { setMarqueeCurrent(coords); return; }
    if (!wireMode) { const t = e.nativeEvent.target as Element; const sh = t?.closest?.(".shape-hitbox") as SVGElement | null; setHoveredShapeId(sh ? sh.getAttribute("data-shape-id") || "" : null); }
  }, [isPanning, panStart, wireMode, wireAnchor, dragging, dragItemId, dragOffset, marqueeStart, getSvgCoords, moveShape, setPreviewPoint, setLastMousePos, toolMode]);

  const handleSvgMouseUp = useCallback(() => {
    setIsPanning(false);
    if (marqueeStart && marqueeCurrent) {
      if (Math.abs(marqueeCurrent.x - marqueeStart.x) + Math.abs(marqueeCurrent.y - marqueeStart.y) >= 4) { selectInMarquee(marqueeStart.x, marqueeStart.y, marqueeCurrent.x, marqueeCurrent.y); marqueeJustHandled.current = true; }
      setMarqueeStart(null); setMarqueeCurrent(null); return;
    }
    if (dragging && dragItemId && dragStartPos.current) { commitMoveShape(dragItemId, dragStartPos.current.x, dragStartPos.current.y); dragStartPos.current = null; }
    setDragging(false); setDragItemId(null); dragStarted.current = false;
  }, [dragging, dragItemId, commitMoveShape, marqueeStart, marqueeCurrent, selectInMarquee]);

  const handleSvgClick = useCallback((e: React.MouseEvent) => {
    if (wireMode || dragging) return;
    if (toolMode === "place") { const c = getSvgCoords(e); addShape(defaultShapeKind, c.x, c.y); return; }
    const target = e.target as Element;
    if (!target.closest(".shape-hitbox, .wire-hitbox, .wire-text-hitbox, .conn-port") && !marqueeJustHandled.current) { useMindGraphStore.setState({ selectedItem: null, marqueeItems: [] }); }
    marqueeJustHandled.current = false;
  }, [wireMode, dragging, toolMode, getSvgCoords, addShape, defaultShapeKind]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const isFileModifier = e.metaKey || e.ctrlKey;

      if (isFileModifier && !e.shiftKey && key === "n") {
        e.preventDefault();
        void newMindBridgeDocument();
        return;
      }
      if (isFileModifier && !e.shiftKey && key === "o") {
        e.preventDefault();
        void openMindBridgeDocument();
        return;
      }
      if (isFileModifier && e.shiftKey && key === "s") {
        e.preventDefault();
        void saveMindBridgeDocumentAs();
        return;
      }
      if (isFileModifier && !e.shiftKey && key === "s") {
        e.preventDefault();
        void saveMindBridgeDocument();
        return;
      }

      if (isEditableTarget(e.target as EventTarget)) return;
      if (key === "c" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); copyToClipboard(); return; }
      if (key === "v" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); pasteFromClipboard(); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); nudgeSelected(-20, 0); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); nudgeSelected(20, 0); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); nudgeSelected(0, -20); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); nudgeSelected(0, 20); return; }
      if (key === "n" && !isFileModifier) { e.preventDefault(); const s = useMindGraphStore.getState(); if (s.wireMode) s.cancelWireMode(); s.setToolMode("place"); return; }
      if (key === "l" && !isFileModifier) { e.preventDefault(); const s = useMindGraphStore.getState(); if (!s.wireMode) s.toggleWireMode(); return; }
      if (key === "g" && !isFileModifier) { e.preventDefault(); toggleGrid(); return; }
      if (e.key === "Escape") { e.preventDefault(); const s = useMindGraphStore.getState(); if (s.toolMode !== "select") { s.setToolMode("select"); return; } if (s.wireMode) { s.cancelWireMode(); return; } s.selectItem(null); s.setToolMode("select"); return; }
      if (key === "z" && (e.metaKey || e.ctrlKey) && e.shiftKey) { e.preventDefault(); redo(); return; }
      if (key === "y" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); redo(); return; }
      if (key === "z" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undo(); return; }
      const curWire = useMindGraphStore.getState().wireMode; if (curWire) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); deleteSelected(); }
    };
    window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler);
  }, [wireMode, deleteSelected, toggleWireMode, cancelWireMode, undo, redo, copyToClipboard, pasteFromClipboard, nudgeSelected, toggleGrid]);

  const renderGrid = () => {
    const lines = [], sx = Math.floor(viewBox.x / GRID_SIZE) * GRID_SIZE, sy = Math.floor(viewBox.y / GRID_SIZE) * GRID_SIZE, ex = viewBox.x + viewBox.w + GRID_SIZE, ey = viewBox.y + viewBox.h + GRID_SIZE;
    for (let x = sx; x <= ex; x += GRID_SIZE) lines.push(<line key={`gx-${x}`} x1={x} y1={sy} x2={x} y2={ey} stroke="#e8e8e8" strokeWidth={0.5} />);
    for (let y = sy; y <= ey; y += GRID_SIZE) lines.push(<line key={`gy-${y}`} x1={sx} y1={y} x2={ex} y2={y} stroke="#e8e8e8" strokeWidth={0.5} />);
    return lines;
  };

  const marqueeShapeIds = new Set(marqueeItems.filter((m) => m.type === "shape").map((m) => m.id));
  const marqueeWireIds = new Set(marqueeItems.filter((m) => m.type === "wire").map((m) => m.id));

  const renderShapeConnPorts = (shape: MindShape) => {
    const conns = getShapeConnectionPoints(shape);
    return [conns.top, conns.right, conns.bottom, conns.left].map((pt, i) => (
      <circle key={i} className="conn-port" cx={pt.x} cy={pt.y} r={5} fill="#3498db" stroke="#fff" strokeWidth={1.5} style={{ cursor: wireMode ? "crosshair" : "pointer" }} />
    ));
  };

  const renderShape = (shape: MindShape) => {
    const bounds = getShapeBounds(shape);
    const isSelected = selectedItem?.type === "shape" && selectedItem.id === shape.id;
    const isMarquee = marqueeShapeIds.has(shape.id);
    const isHovered = hoveredShapeId === shape.id && !wireMode;
    const showPorts = wireMode || isSelected || isHovered;
    const fill = shape.fillColor, opacity = SHAPE_OPACITY_VALUE[shape.fillOpacity];
    const midX = bounds.x + bounds.width / 2, midY = bounds.y + bounds.height / 2;
    const fontSize = TEXT_SIZE_PX[shape.textSize];
    return (
      <g key={shape.id}>
        <rect className="shape-hitbox" data-shape-id={shape.id} x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill="transparent" stroke="none" style={{ cursor: toolMode === "place" ? "crosshair" : "pointer" }} />
        {(isSelected || isMarquee) && <rect x={bounds.x - 3} y={bounds.y - 3} width={bounds.width + 6} height={bounds.height + 6} fill="none" stroke="#3498db" strokeWidth={2} strokeDasharray="4 2" rx={4} style={{ pointerEvents: "none" }} />}
        <g style={{ pointerEvents: "none" }}>
          {shape.kind === "rectangle" && <rect x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height} fill={fill} fillOpacity={opacity} stroke="#111827" strokeWidth={1.5} rx={2} />}
          {shape.kind === "circle" && <circle cx={shape.x} cy={shape.y} r={SHAPE_SIZE_GRID[shape.size] * GRID_SIZE} fill={fill} fillOpacity={opacity} stroke="#111827" strokeWidth={1.5} />}
          {shape.kind === "diamond" && <polygon points={`${midX},${bounds.y} ${bounds.x + bounds.width},${midY} ${midX},${bounds.y + bounds.height} ${bounds.x},${midY}`} fill={fill} fillOpacity={opacity} stroke="#111827" strokeWidth={1.5} />}
          {shape.kind === "ellipse" && <ellipse cx={midX} cy={midY} rx={bounds.width / 2} ry={bounds.height / 2} fill={fill} fillOpacity={opacity} stroke="#111827" strokeWidth={1.5} />}
          <text x={midX} y={midY} textAnchor="middle" dominantBaseline="central" fontSize={fontSize} fontWeight={shape.textBold ? "bold" : "normal"} fontStyle={shape.textItalic ? "italic" : "normal"} fill="#111827" style={{ userSelect: "none", pointerEvents: "none" }}>{shape.text}</text>
        </g>
        {showPorts && renderShapeConnPorts(shape)}
      </g>
    );
  };

  const renderWires = () => {
    const junctionPts = collectJunctionPoints(wires);
    const junctionKeys = new Set(junctionPts.map((j) => `${j.x},${j.y}`));
    const junctionRadius = 2; // WIRE_STROKE_WIDTH

    return wires.map((wire) => {
    if (wire.points.length < 2) return null;
    const isSelected = selectedItem?.type === "wire" && selectedItem.id === wire.id;
    const isMarquee = marqueeWireIds.has(wire.id);
    const isHighlighted = isSelected || isMarquee;
    const label = computeWireLabelPlacement(wire);
    return (
      <g key={wire.id}>
        {wire.points.slice(0, -1).map((pt, i) => {
          const next = wire.points[i + 1], isFirst = i === 0, isLast = i === wire.points.length - 2;
          const baseStrokeWidth = wire.thickness === "thick" ? 4 : 2;
          const visibleStrokeWidth = isHighlighted ? baseStrokeWidth + 1 : baseStrokeWidth;
          return (
            <g key={i}>
              <line className="wire-hitbox" data-wire-id={wire.id} x1={pt.x} y1={pt.y} x2={next.x} y2={next.y} stroke="transparent" strokeWidth={14} style={{ cursor: "pointer" }} />
              <line x1={pt.x} y1={pt.y} x2={next.x} y2={next.y} stroke={isHighlighted ? "#e74c3c" : wire.color} strokeWidth={visibleStrokeWidth} strokeDasharray={wire.lineStyle === "dashed" ? "6 3" : undefined} strokeLinecap="round"
                markerStart={isFirst && wire.startArrow !== "none" ? "url(#arrow-start)" : undefined}
                markerEnd={isLast && wire.endArrow !== "none" ? "url(#arrow-end)" : undefined}
                style={{ pointerEvents: "none" }} />
              {/* Junction dot at wire endpoints */}
              {junctionKeys.has(`${pt.x},${pt.y}`) && (
                <circle cx={pt.x} cy={pt.y} r={junctionRadius} fill={wire.color} style={{ pointerEvents: "none" }} />
              )}
            </g>
          );
        })}
        {/* Last point junction check */}
        {junctionKeys.has(`${wire.points[wire.points.length - 1].x},${wire.points[wire.points.length - 1].y}`) && (
          <circle cx={wire.points[wire.points.length - 1].x} cy={wire.points[wire.points.length - 1].y} r={junctionRadius} fill={wire.color} style={{ pointerEvents: "none" }} />
        )}
        {wire.text && label && (
          <g data-wire-id={wire.id} className="wire-text-hitbox">
            <text
              x={label.x} y={label.y}
              textAnchor={label.textAnchor}
              dominantBaseline={label.dominantBaseline}
              fontSize={TEXT_SIZE_PX[wire.textSize]}
              fontWeight={wire.bold ? "bold" : "normal"}
              fontStyle={wire.italic ? "italic" : "normal"}
              fill={wire.color}
              style={{ pointerEvents: "none", userSelect: "none" }}
            >{wire.text}</text>
            <rect x={label.x - 40} y={label.y - 14} width={80} height={28} fill="transparent" stroke="none" style={{ cursor: "pointer" }} />
          </g>
        )}
      </g>
    );
  });
  };

  const renderPendingWire = () => {
    if (!wireMode) return null;
    const color = "#3498db";
    // Show junction hover dot if preview point is near a wire segment
    let junctionPreview: Point | null = null;
    if (previewPoint) {
      const hit = findNearestWireSegment(previewPoint, wires, 10);
      if (hit && !findShapeAtWireEndpoint(hit.point, shapes)) {
        junctionPreview = hit.point;
      }
    }
    return (
      <g>
        {pendingPoints.length >= 2 && pendingPoints.slice(0, -1).map((pt, i) => {
          const next = pendingPoints[i + 1];
          return <line key={i} x1={pt.x} y1={pt.y} x2={next.x} y2={next.y} stroke={color} strokeWidth={2} strokeLinecap="round" style={{ pointerEvents: "none" }} />;
        })}
        {wireAnchor && <circle cx={wireAnchor.x} cy={wireAnchor.y} r={4} fill={color} stroke="#fff" strokeWidth={1.5} style={{ pointerEvents: "none" }} />}
        {wireAnchor && previewPoint && (() => { const { bend } = computePreviewPoints(wireAnchor, previewPoint); if (bend.x === wireAnchor.x && bend.y === wireAnchor.y) return null; return <line x1={wireAnchor.x} y1={wireAnchor.y} x2={bend.x} y2={bend.y} stroke={color} strokeWidth={2} strokeDasharray="4 3" strokeLinecap="round" style={{ pointerEvents: "none" }} />; })()}
        {junctionPreview && (
          <circle cx={junctionPreview.x} cy={junctionPreview.y} r={5} fill="none" stroke={color} strokeWidth={2} style={{ pointerEvents: "none" }} />
        )}
      </g>
    );
  };

  const modeLabel = wireMode ? "LINE" : toolMode === "place" ? "NODE" : "SELECT";
  const gridLabel = showGrid ? "Grid" : "Plain";
  const commandKey = /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? "⌘" : "Ctrl+";

  return (
    <div className="mindgraph-canvas" ref={containerRef}>
      <div className="canvas-mode-indicator">{modeLabel}</div>
      <div className="shortcut-hints">
        <div><strong>{commandKey}N</strong> New</div>
        <div><strong>{commandKey}O</strong> Open</div>
        <div><strong>{commandKey}S</strong> Save</div>
        <div><strong>{commandKey}⇧S</strong> Save As</div>
        <div className="shortcut-gap" />
        <div><strong>Esc</strong> Select</div>
        <div><strong>N</strong> Node</div>
        <div><strong>L</strong> Line</div>
        <div><strong>G</strong> {gridLabel}</div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
        className={`canvas-svg ${wireMode ? "wire-mode" : ""} ${toolMode === "place" ? "node-mode" : ""}`}
        onMouseDown={handleSvgMouseDown} onMouseMove={handleSvgMouseMove} onMouseUp={handleSvgMouseUp} onMouseLeave={handleSvgMouseUp}
        onWheel={handleWheel} onClick={handleSvgClick}
        onContextMenu={(e) => {
          e.preventDefault();
          if (wireMode) { cancelWireMode(); return; }
          if (toolMode === "place") { setToolMode("select"); return; }
          const target = e.target as Element;
          const shapeHit = target.closest(".shape-hitbox") as SVGElement | null;
          const wireHit = target.closest(".wire-hitbox") as SVGElement | null;
          const wireTextHit = target.closest(".wire-text-hitbox") as SVGElement | null;
          if (shapeHit) { const id = shapeHit.getAttribute("data-shape-id") || ""; useMindGraphStore.setState({ selectedItem: { type: "shape", id } }); setDialogItem({ type: "shape", id }); }
          else if (wireHit || wireTextHit) { const el = (wireHit || wireTextHit) as SVGElement; const id = el.getAttribute("data-wire-id") || ""; useMindGraphStore.setState({ selectedItem: { type: "wire", id } }); setDialogItem({ type: "wire", id }); }
        }}
      >
        <defs>
          <marker id="arrow-end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 Z" /></marker>
          <marker id="arrow-start" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 Z" /></marker>
        </defs>
        <rect className="canvas-bg" x={-CANVAS_WIDTH / 2} y={-CANVAS_HEIGHT / 2} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} fill="#fafafa" />
        {showGrid && renderGrid()}
        {renderWires()}
        {renderPendingWire()}
        {[...shapes].reverse().map(renderShape)}
        {marqueeStart && marqueeCurrent && (() => { const x = Math.min(marqueeStart.x, marqueeCurrent.x), y = Math.min(marqueeStart.y, marqueeCurrent.y), w = Math.abs(marqueeCurrent.x - marqueeStart.x), h = Math.abs(marqueeCurrent.y - marqueeStart.y); if (w < 2 && h < 2) return null; return <rect x={x} y={y} width={w} height={h} fill="rgba(52,152,219,0.12)" stroke="#3498db" strokeWidth={1} strokeDasharray="4 2" style={{ pointerEvents: "none" }} />; })()}
      </svg>

      {dialogItem && <PropertyDialog item={dialogItem as SelectedItem & { type: NonNullable<SelectedItem>["type"] }} onClose={() => setDialogItem(null)} />}
    </div>
  );
};

export default MindGraphCanvas;
