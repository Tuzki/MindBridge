import React, { useState, useEffect, useRef, useCallback } from "react";
import { useMindGraphStore } from "../store/mindGraphStore";
import { COLOR_PALETTE } from "../utils/color";
import { getShapeBounds, SHAPE_KINDS } from "../utils/shape";
import { SHAPE_SIZE_GRID, TEXT_SIZE_PX, SHAPE_SIZE_OPTIONS, TEXT_SIZE_OPTIONS, OPACITY_OPTIONS } from "../types";
import type { MindShape, MindWire, ShapeSize, TextSize, ShapeOpacity, SelectedItem, WireThickness } from "../types";
import "./PropertyDialog.css";

const opacityLabel: Record<ShapeOpacity, string> = {
  light: "Light 30%", medium: "Medium 60%", solid: "Solid 100%",
};

interface PropertyDialogProps {
  item: SelectedItem & { type: NonNullable<SelectedItem>["type"] };
  onClose: () => void;
}

const PropertyDialog: React.FC<PropertyDialogProps> = ({ item, onClose }) => {
  const beginPropertySession = useMindGraphStore((s) => s.beginPropertySession);
  const previewPropertyPatch = useMindGraphStore((s) => s.previewPropertyPatch);
  const commitPropertySession = useMindGraphStore((s) => s.commitPropertySession);
  const dialogRef = useRef<HTMLDivElement>(null);
  const sessionStarted = useRef(false);
  const dragState = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const [dialogOffset, setDialogOffset] = useState({ x: 0, y: 0 });

  // Local draft — initialized from store snapshot
  const [draft, setDraft] = useState<MindShape | MindWire | null>(() => {
    const state = useMindGraphStore.getState();
    const obj = item.type === "shape"
      ? state.shapes.find((s) => s.id === item.id)
      : state.wires.find((w) => w.id === item.id);
    return obj ? { ...(obj as MindShape | MindWire) } : null;
  });

  // Sync draft when item changes
  const itemKey = item.type + ":" + item.id;
  const prevItemKey = useRef(itemKey);
  useEffect(() => {
    if (prevItemKey.current !== itemKey) {
      prevItemKey.current = itemKey;
      const state = useMindGraphStore.getState();
      const obj = item.type === "shape"
        ? state.shapes.find((s) => s.id === item.id)
        : state.wires.find((w) => w.id === item.id);
      setDraft(obj ? { ...(obj as MindShape | MindWire) } : null);
    }
  }, [itemKey, item.type, item.id]);

  useEffect(() => {
    const sessionTimer = window.setTimeout(() => {
      if (!sessionStarted.current) {
        beginPropertySession();
        sessionStarted.current = true;
      }
    }, 0);

    return () => {
      window.clearTimeout(sessionTimer);
      if (sessionStarted.current) {
        commitPropertySession();
        sessionStarted.current = false;
      }
    };
  }, [beginPropertySession, commitPropertySession, item.type, item.id]);

  // Auto-focus dialog on first mount
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  const handleClose = useCallback(() => {
    if (sessionStarted.current) { commitPropertySession(); sessionStarted.current = false; }
    onClose();
  }, [commitPropertySession, onClose]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault(); e.stopPropagation(); handleClose();
    } else if (e.key === "Escape") {
      e.stopPropagation(); handleClose();
    }
  }, [handleClose]);

  const handleChange = useCallback((key: string, value: unknown) => {
    if (!sessionStarted.current) {
      beginPropertySession();
      sessionStarted.current = true;
    }
    previewPropertyPatch(item.type, item.id, { [key]: value });
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, [key]: value } as typeof prev;
    });
  }, [beginPropertySession, item.type, item.id, previewPropertyPatch]);

  const stopProp = (e: React.MouseEvent) => e.stopPropagation();

  const isInteractiveDragTarget = useCallback((target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest("input, select, textarea, button, label, option"));
  }, []);

  const clampDialogOffset = useCallback((x: number, y: number) => {
    const dialog = dialogRef.current;
    const parent = dialog?.parentElement;
    if (!dialog || !parent) return { x, y };
    const parentRect = parent.getBoundingClientRect();
    const dialogRect = dialog.getBoundingClientRect();
    const maxX = Math.max(0, (parentRect.width - dialogRect.width) / 2);
    const maxY = Math.max(0, (parentRect.height - dialogRect.height) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }, []);

  const handleDialogPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0 || isInteractiveDragTarget(e.target)) return;
    e.preventDefault();
    dragState.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: dialogOffset.x,
      originY: dialogOffset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add("dragging");
  }, [dialogOffset.x, dialogOffset.y, isInteractiveDragTarget]);

  const handleDialogPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== e.pointerId) return;
    e.preventDefault();
    const next = clampDialogOffset(
      state.originX + e.clientX - state.startX,
      state.originY + e.clientY - state.startY
    );
    setDialogOffset(next);
  }, [clampDialogOffset]);

  const endDialogDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragState.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    e.currentTarget.classList.remove("dragging");
  }, []);

  const handleOverlayPointerDown = useCallback((e: React.PointerEvent) => {
    if (dialogRef.current && !dialogRef.current.contains(e.target as Node)) {
      e.preventDefault(); e.stopPropagation(); handleClose();
    }
  }, [handleClose]);

  if (!draft) return null;

  return (
    <div className="property-dialog-overlay" onPointerDown={handleOverlayPointerDown} onContextMenu={(e) => e.preventDefault()}>
      <div
        className="property-dialog"
        ref={dialogRef}
        style={{ transform: `translate(${dialogOffset.x}px, ${dialogOffset.y}px)` }}
        onMouseDown={stopProp}
        onPointerDown={handleDialogPointerDown}
        onPointerMove={handleDialogPointerMove}
        onPointerUp={endDialogDrag}
        onPointerCancel={endDialogDrag}
        onKeyDown={handleKeyDown}
        tabIndex={0}
      >
        <div className="dialog-header">
          <span className="dialog-title">{item.type === "shape" ? "Node" : "Line"}</span>
        </div>
        <div className="dialog-body">
          {item.type === "shape" && <ShapeForm draft={draft as MindShape} onChange={handleChange} />}
          {item.type === "wire" && <WireForm draft={draft as MindWire} onChange={handleChange} />}
        </div>
      </div>
    </div>
  );
};

// Form components unchanged — stable across re-renders via React.memo
const ShapeForm: React.FC<{ draft: MindShape; onChange: (k: string, v: unknown) => void }> = React.memo(({ draft, onChange }) => {
  const sb = getShapeBounds(draft);
  return (
    <div className="dialog-form">
      <label className="form-field"><span className="form-label">Node Label</span><input className="form-input" type="text" value={draft.text} onChange={(e) => onChange("text", e.target.value)} /></label>
      <label className="form-field"><span className="form-label">Node Shape</span><select className="form-input" value={draft.kind} onChange={(e) => onChange("kind", e.target.value)}>{SHAPE_KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}</select></label>
      <label className="form-field"><span className="form-label">Size</span><select className="form-input" value={draft.size} onChange={(e) => onChange("size", e.target.value as ShapeSize)}>{SHAPE_SIZE_OPTIONS.map((sz) => <option key={sz} value={sz}>{sz} ({SHAPE_SIZE_GRID[sz]} grids)</option>)}</select></label>
      <div className="form-hint">{draft.kind === "circle" ? `Circle radius: ${SHAPE_SIZE_GRID[draft.size]} grids` : `Height: ${SHAPE_SIZE_GRID[draft.size]} grids · Width: ${SHAPE_SIZE_GRID[draft.size] * 2} grids (${sb.height}×${sb.width}px)`}</div>
      <div className="form-field"><span className="form-label">Fill color</span><div className="color-swatch-row">{COLOR_PALETTE.map((c) => <button key={c.value} className={`color-swatch ${draft.fillColor === c.value ? "selected" : ""}`} style={{ backgroundColor: c.value }} title={c.name} onClick={() => onChange("fillColor", c.value)} />)}</div></div>
      <label className="form-field"><span className="form-label">Opacity</span><select className="form-input" value={draft.fillOpacity} onChange={(e) => onChange("fillOpacity", e.target.value as ShapeOpacity)}>{OPACITY_OPTIONS.map((o) => <option key={o} value={o}>{opacityLabel[o]}</option>)}</select></label>
      <label className="form-field"><span className="form-label">Text size</span><select className="form-input" value={draft.textSize} onChange={(e) => onChange("textSize", e.target.value as TextSize)}>{TEXT_SIZE_OPTIONS.map((ts) => <option key={ts} value={ts}>{ts} ({TEXT_SIZE_PX[ts]}px)</option>)}</select></label>
      <label className="form-field form-field-row"><span className="form-label">Bold</span><input type="checkbox" checked={draft.textBold} onChange={(e) => onChange("textBold", e.target.checked)} /></label>
      <label className="form-field form-field-row"><span className="form-label">Italic</span><input type="checkbox" checked={draft.textItalic} onChange={(e) => onChange("textItalic", e.target.checked)} /></label>
    </div>
  );
});

const WireForm: React.FC<{ draft: MindWire; onChange: (k: string, v: unknown) => void }> = React.memo(({ draft, onChange }) => {
  return (
    <div className="dialog-form">
      <label className="form-field"><span className="form-label">Line Label</span><input className="form-input" type="text" value={draft.text} onChange={(e) => onChange("text", e.target.value)} /></label>
      <label className="form-field"><span className="form-label">Text size</span><select className="form-input" value={draft.textSize} onChange={(e) => onChange("textSize", e.target.value as TextSize)}>{TEXT_SIZE_OPTIONS.map((ts) => <option key={ts} value={ts}>{ts} ({TEXT_SIZE_PX[ts]}px)</option>)}</select></label>
      <label className="form-field form-field-row"><span className="form-label">Bold</span><input type="checkbox" checked={draft.bold} onChange={(e) => onChange("bold", e.target.checked)} /></label>
      <label className="form-field form-field-row"><span className="form-label">Italic</span><input type="checkbox" checked={draft.italic} onChange={(e) => onChange("italic", e.target.checked)} /></label>
      <div className="form-field"><span className="form-label">Color</span><div className="color-swatch-row">{COLOR_PALETTE.map((c) => <button key={c.value} className={`color-swatch ${draft.color === c.value ? "selected" : ""}`} style={{ backgroundColor: c.value }} title={c.name} onClick={() => onChange("color", c.value)} />)}</div></div>
      <label className="form-field"><span className="form-label">Line Style</span><select className="form-input" value={draft.lineStyle} onChange={(e) => onChange("lineStyle", e.target.value)}><option value="solid">Solid</option><option value="dashed">Dashed</option></select></label>
      <label className="form-field"><span className="form-label">Thickness</span><select className="form-input" value={draft.thickness} onChange={(e) => onChange("thickness", e.target.value as WireThickness)}><option value="normal">Normal</option><option value="thick">Thick</option></select></label>
      <label className="form-field"><span className="form-label">Start arrow</span><select className="form-input" value={draft.startArrow} onChange={(e) => onChange("startArrow", e.target.value)}><option value="none">None</option><option value="toward-shape">Toward endpoint</option></select></label>
      <label className="form-field"><span className="form-label">End arrow</span><select className="form-input" value={draft.endArrow} onChange={(e) => onChange("endArrow", e.target.value)}><option value="none">None</option><option value="toward-shape">Toward endpoint</option></select></label>
    </div>
  );
});

export default PropertyDialog;
