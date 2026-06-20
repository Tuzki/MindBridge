import { exportMindGraphToMermaid } from "../export/mermaid";
import {
  DEFAULT_MINDBRIDGE_FILE_NAME,
  decodeMindBridgeMmd,
  encodeMindBridgeMmd,
  ensureMindBridgeMmdName,
} from "../file/mindbridgeMmdCodec";
import { openMindGraph, saveMindGraph, formatUnknownError } from "../platform/fileService";
import { useMindGraphStore } from "../store/mindGraphStore";

export function newMindBridgeDocument(): void {
  const state = useMindGraphStore.getState();
  if (state.wireMode) state.cancelWireMode();
  state.newProject();
  state.setFileHandle(null);
  state.setFileName(DEFAULT_MINDBRIDGE_FILE_NAME);
}

export async function openMindBridgeDocument(): Promise<void> {
  const state = useMindGraphStore.getState();
  if (state.wireMode) state.cancelWireMode();

  try {
    const result = await openMindGraph();
    if (!result) return;

    try {
      const doc = await decodeMindBridgeMmd(result.content);
      useMindGraphStore.getState().loadDoc(doc);
      useMindGraphStore.getState().setFileName(ensureMindBridgeMmdName(result.name));
      if (result.handle) useMindGraphStore.getState().setFileHandle(result.handle);
    } catch (decodeErr) {
      console.error("Failed to decode MindBridge file", { error: decodeErr, name: result.name });
      alert(formatUnknownError(decodeErr));
    }
  } catch (err) {
    const detail = formatUnknownError(err);
    console.error("Failed to open file", { error: err });
    alert("Failed to open file:\n" + detail);
  }
}

async function saveMindBridgeDocumentWithHandle(fileHandle: unknown): Promise<void> {
  try {
    const state = useMindGraphStore.getState();
    const mermaid = exportMindGraphToMermaid(state.shapes, state.wires).text;
    const content = await encodeMindBridgeMmd(mermaid, state.getDoc());
    const suggestedName = ensureMindBridgeMmdName(state.fileName || DEFAULT_MINDBRIDGE_FILE_NAME);
    const result = await saveMindGraph(content, suggestedName, fileHandle);
    if (!result) return;
    useMindGraphStore.getState().setFileName(ensureMindBridgeMmdName(result.name));
    if (result.handle) useMindGraphStore.getState().setFileHandle(result.handle);
  } catch (err) {
    const detail = formatUnknownError(err);
    console.error("Failed to save file", { error: err });
    alert("Failed to save file:\n" + detail);
  }
}

export async function saveMindBridgeDocument(): Promise<void> {
  const state = useMindGraphStore.getState();
  await saveMindBridgeDocumentWithHandle(state.fileHandle);
}

export async function saveMindBridgeDocumentAs(): Promise<void> {
  await saveMindBridgeDocumentWithHandle(null);
}
