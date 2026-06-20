import type {
  ArrowStyle,
  LineStyle,
  MindGraphDoc,
  MindShape,
  MindWire,
  ShapeKind,
  ShapeOpacity,
  ShapeSize,
  TextSize,
  WireThickness,
} from "../types";

export const MINDBRIDGE_MMD_EXTENSION = ".mindbridge.mmd";
export const DEFAULT_MINDBRIDGE_FILE_NAME = "untitled.mindbridge.mmd";
export const MINDBRIDGE_FORMAT = "mindbridge";
export const MINDBRIDGE_VERSION = "1.1";

const BEGIN_MARKER = "%% mindbridge-source:begin";
const END_MARKER = "%% mindbridge-source:end";

export type MindBridgeSourceEnvelope = {
  format: typeof MINDBRIDGE_FORMAT;
  version: typeof MINDBRIDGE_VERSION;
  visibleMermaidHash: `sha256:${string}`;
  document: MindGraphDoc;
};

export class MindBridgeMmdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MindBridgeMmdError";
  }
}

export function ensureMindBridgeMmdName(name: string): string {
  const trimmed = name.trim();
  const base = trimmed || DEFAULT_MINDBRIDGE_FILE_NAME;
  if (base.endsWith(MINDBRIDGE_MMD_EXTENSION)) return base;
  if (base.endsWith(".mmd")) return base.slice(0, -4) + MINDBRIDGE_MMD_EXTENSION;
  if (base.endsWith(".json")) return base.slice(0, -5) + MINDBRIDGE_MMD_EXTENSION;
  return base + MINDBRIDGE_MMD_EXTENSION;
}

export function normalizeVisibleMermaid(text: string): string {
  const normalizedLineEndings = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalizedLineEndings.split("\n").map((line) => line.replace(/[ \t]+$/g, ""));

  while (lines.length > 0 && lines[0] === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();

  return lines.join("\n") + "\n";
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashVisibleMermaid(text: string): Promise<`sha256:${string}`> {
  return `sha256:${await sha256Hex(normalizeVisibleMermaid(text))}`;
}

export async function encodeMindBridgeMmd(
  visibleMermaid: string,
  document: MindGraphDoc
): Promise<string> {
  const normalizedVisible = normalizeVisibleMermaid(visibleMermaid);
  const envelope: MindBridgeSourceEnvelope = {
    format: MINDBRIDGE_FORMAT,
    version: MINDBRIDGE_VERSION,
    visibleMermaidHash: await hashVisibleMermaid(normalizedVisible),
    document: validateMindGraphDoc(document),
  };

  const json = JSON.stringify(envelope, null, 2);
  const commentedJson = json.split("\n").map((line) => "%% " + line).join("\n");
  return normalizedVisible + "\n" + BEGIN_MARKER + "\n" + commentedJson + "\n" + END_MARKER + "\n";
}

export async function decodeMindBridgeMmd(content: string): Promise<MindGraphDoc> {
  const { visibleMermaid, envelope } = await parseMindBridgeMmd(content);
  const actualHash = await hashVisibleMermaid(visibleMermaid);
  if (envelope.visibleMermaidHash !== actualHash) {
    throw new MindBridgeMmdError("This MindBridge file was modified outside the application and cannot be opened.");
  }
  return validateMindGraphDoc(envelope.document);
}

export async function parseMindBridgeMmd(content: string): Promise<{
  visibleMermaid: string;
  envelope: MindBridgeSourceEnvelope;
}> {
  const begin = content.indexOf(BEGIN_MARKER);
  const end = content.indexOf(END_MARKER);
  if (begin < 0 || end < 0 || end <= begin) {
    throw new MindBridgeMmdError("This is not a MindBridge graph document.");
  }

  const visibleMermaid = content.slice(0, begin);
  const commentBlock = content.slice(begin + BEGIN_MARKER.length, end);
  const json = commentBlock
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      if (!line.startsWith("%%")) {
        throw new MindBridgeMmdError("This MindBridge graph document contains an invalid source block.");
      }
      return line.startsWith("%% ") ? line.slice(3) : line.slice(2);
    })
    .join("\n");

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new MindBridgeMmdError("This MindBridge graph document contains invalid source data.");
  }

  const envelope = validateEnvelope(parsed);
  return { visibleMermaid, envelope };
}

function validateEnvelope(value: unknown): MindBridgeSourceEnvelope {
  if (!isRecord(value)) {
    throw new MindBridgeMmdError("This is not a MindBridge graph document.");
  }
  if (value.format !== MINDBRIDGE_FORMAT) {
    throw new MindBridgeMmdError("This is not a MindBridge graph document.");
  }
  if (value.version !== MINDBRIDGE_VERSION) {
    throw new MindBridgeMmdError("This MindBridge file version is not supported.");
  }
  if (typeof value.visibleMermaidHash !== "string" || !value.visibleMermaidHash.startsWith("sha256:")) {
    throw new MindBridgeMmdError("This MindBridge graph document contains invalid source data.");
  }
  return {
    format: MINDBRIDGE_FORMAT,
    version: MINDBRIDGE_VERSION,
    visibleMermaidHash: value.visibleMermaidHash as `sha256:${string}`,
    document: validateMindGraphDoc(value.document),
  };
}

function validateMindGraphDoc(value: unknown): MindGraphDoc {
  if (!isRecord(value) || value.version !== "mindbridge-1.1") {
    throw new MindBridgeMmdError("This MindBridge graph document contains invalid source data.");
  }
  if (!Array.isArray(value.shapes) || !Array.isArray(value.wires)) {
    throw new MindBridgeMmdError("This MindBridge graph document contains invalid source data.");
  }

  return {
    version: "mindbridge-1.1",
    shapes: value.shapes.map(validateShape),
    wires: value.wires.map(validateWire),
    showGrid: typeof value.showGrid === "boolean" ? value.showGrid : true,
  };
}

function validateShape(value: unknown): MindShape {
  if (!isRecord(value)) throw invalidSourceData();
  const kind = oneOf<ShapeKind>(value.kind, ["rectangle", "circle", "diamond", "ellipse"]);
  const size = oneOf<ShapeSize>(value.size, ["S", "M", "L", "XL", "XXL"]);
  const fillOpacity = oneOf<ShapeOpacity>(value.fillOpacity, ["light", "medium", "solid"]);
  const textSize = oneOf<TextSize>(value.textSize, ["S", "M", "L", "XL"]);

  if (
    typeof value.id !== "string" ||
    typeof value.x !== "number" ||
    typeof value.y !== "number" ||
    typeof value.text !== "string" ||
    typeof value.fillColor !== "string" ||
    typeof value.textBold !== "boolean" ||
    typeof value.textItalic !== "boolean"
  ) {
    throw invalidSourceData();
  }

  return {
    id: value.id,
    x: value.x,
    y: value.y,
    kind,
    size,
    text: value.text,
    fillColor: value.fillColor,
    fillOpacity,
    textSize,
    textBold: value.textBold,
    textItalic: value.textItalic,
  };
}

function validateWire(value: unknown): MindWire {
  if (!isRecord(value)) throw invalidSourceData();
  const lineStyle = oneOf<LineStyle>(value.lineStyle, ["solid", "dashed"]);
  const startArrow = oneOf<ArrowStyle>(value.startArrow, ["none", "toward-shape"]);
  const endArrow = oneOf<ArrowStyle>(value.endArrow, ["none", "toward-shape"]);
  const textSize = oneOf<TextSize>(value.textSize, ["S", "M", "L", "XL"]);
  const thickness = oneOf<WireThickness>(value.thickness, ["normal", "thick"]);

  if (
    typeof value.id !== "string" ||
    !Array.isArray(value.points) ||
    typeof value.text !== "string" ||
    typeof value.color !== "string" ||
    typeof value.bold !== "boolean" ||
    typeof value.italic !== "boolean"
  ) {
    throw invalidSourceData();
  }

  return {
    id: value.id,
    points: value.points.map(validatePoint),
    text: value.text,
    color: value.color,
    lineStyle,
    startArrow,
    endArrow,
    textSize,
    bold: value.bold,
    italic: value.italic,
    thickness,
  };
}

function validatePoint(value: unknown) {
  if (!isRecord(value) || typeof value.x !== "number" || typeof value.y !== "number") {
    throw invalidSourceData();
  }
  return { x: value.x, y: value.y };
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw invalidSourceData();
  }
  return value as T;
}

function invalidSourceData(): MindBridgeMmdError {
  return new MindBridgeMmdError("This MindBridge graph document contains invalid source data.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
