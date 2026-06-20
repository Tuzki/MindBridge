// Unified file service — picks browser or Tauri depending on runtime
import { ensureMindBridgeMmdName } from "../file/mindbridgeMmdCodec";

export interface OpenedFile {
  content: string;
  name: string;
  handle?: unknown; // browser: FileSystemFileHandle, tauri: path string
}

export interface SavedFile {
  name: string;
  handle?: unknown;
}

export type PlatformType = "web" | "tauri";

function formatUnknownError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try { return JSON.stringify(error); } catch { return String(error); }
}

type WritableFileHandle = {
  name: string;
  createWritable: () => Promise<{
    write: (content: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
};

export async function detectPlatform(): Promise<PlatformType> {
  try {
    const { isTauri } = await import("@tauri-apps/api/core");
    if (isTauri()) return "tauri";
  } catch { /* not Tauri */ }
  return "web";
}

// ── Open ──

async function tauriOpen(): Promise<OpenedFile | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const { readTextFile } = await import("@tauri-apps/plugin-fs");

  const path = await open({
    multiple: false,
    directory: false,
    filters: [
      { name: "MindBridge Mermaid Document", extensions: ["mindbridge.mmd", "mmd"] },
      { name: "Legacy MindBridge JSON", extensions: ["json"] },
    ],
  });

  if (!path) return null;

  const content = await readTextFile(path as string);
  const name = (path as string).split("/").pop() || "untitled.mindbridge.mmd";
  return { content, name, handle: path };
}

async function webOpen(): Promise<OpenedFile | null> {
  if ("showOpenFilePicker" in window) {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        startIn: "downloads",
        types: [{ description: "MindBridge Document", accept: { "text/plain": [".mindbridge.mmd", ".mmd"] } }],
      });
      const file = await handle.getFile();
      const content = await file.text();
      return { content, name: handle.name, handle };
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === "AbortError") return null;
      throw e instanceof Error ? e : new Error(formatUnknownError(e));
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".mmd";
    input.style.display = "none";
    document.body.appendChild(input);
    input.onchange = async () => {
      const file = input.files?.[0];
      document.body.removeChild(input);
      if (file) {
        const content = await file.text();
        resolve({ content, name: file.name });
      } else resolve(null);
    };
    input.oncancel = () => { document.body.removeChild(input); resolve(null); };
    input.click();
  });
}

export async function openMindGraph(): Promise<OpenedFile | null> {
  const platform = await detectPlatform();
  return platform === "tauri" ? tauriOpen() : webOpen();
}

// ── Save ──

// 关键不变量:在 Tauri 端,writeTextFile 的目标路径必须严格等于 dialog.save() 返回值。
// Tauri 2 的 dialog 插件仅把"对话框实际返回的路径"临时注入 fs runtime scope,
// 任何对该路径的事后改写(例如强制补 .mindbridge.mmd 后缀)都会导致写入路径
// 脱离 scope,被 capability 拒绝。扩展名规范化必须由 OS 原生 saveFile 对话框
// 通过 defaultPath + filters 在用户确认前完成,而不是事后修改。
async function tauriSave(content: string, suggestedName: string, existingHandle?: unknown): Promise<SavedFile | null> {
  const { save } = await import("@tauri-apps/plugin-dialog");
  const { writeTextFile } = await import("@tauri-apps/plugin-fs");
  const defaultPath = ensureMindBridgeMmdName(suggestedName);

  if (typeof existingHandle === "string") {
    await writeTextFile(existingHandle, content);
    const name = existingHandle.split(/[\\/]/).pop() || defaultPath;
    return { name, handle: existingHandle };
  }

  const path = await save({
    defaultPath,
    filters: [{ name: "MindBridge Mermaid Document", extensions: ["mindbridge.mmd", "mmd"] }],
  });
  if (!path) return null;
  // 严禁改写:writeTextFile 的目标路径必须与 dialog.save 返回值完全一致。
  const finalPath = path as string;

  console.debug("[MindBridge save]", { runtime: "tauri", selectedPath: finalPath, contentLength: content.length });

  await writeTextFile(finalPath, content);

  const baseName = finalPath.split(/[\\/]/).pop() || defaultPath;
  // 仅用于 UI 显示与下次保存的默认建议名,不影响磁盘真实文件名
  const name = ensureMindBridgeMmdName(baseName);
  return { name, handle: finalPath };
}

async function webSave(content: string, suggestedName: string, existingHandle?: unknown): Promise<SavedFile | null> {
  const normalizedName = ensureMindBridgeMmdName(suggestedName);

  if (existingHandle && typeof existingHandle === "object" && "createWritable" in existingHandle) {
    const handle = existingHandle as WritableFileHandle;
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return { name: handle.name, handle };
  }

  if ("showSaveFilePicker" in window) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: normalizedName,
        startIn: "downloads",
        types: [{ description: "MindBridge Document", accept: { "text/plain": [".mindbridge.mmd", ".mmd"] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return { name: handle.name, handle };
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === "AbortError") return null;
      throw e;
    }
  }

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = normalizedName;
  a.click();
  URL.revokeObjectURL(url);
  return { name: normalizedName };
}

export async function saveMindGraph(content: string, suggestedName: string, existingHandle?: unknown): Promise<SavedFile | null> {
  const platform = await detectPlatform();
  return platform === "tauri" ? tauriSave(content, suggestedName, existingHandle) : webSave(content, suggestedName, existingHandle);
}

export { formatUnknownError };
