import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// ── Mocks for Tauri dynamic imports ──
const dialogSaveMock = vi.fn();
const dialogOpenMock = vi.fn();
const writeTextFileMock = vi.fn();
const readTextFileMock = vi.fn();
const isTauriMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => isTauriMock(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: (...args: unknown[]) => dialogSaveMock(...args),
  open: (...args: unknown[]) => dialogOpenMock(...args),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  writeTextFile: (...args: unknown[]) => writeTextFileMock(...args),
  readTextFile: (...args: unknown[]) => readTextFileMock(...args),
}));

import { saveMindGraph } from "../fileService";

beforeEach(() => {
  dialogSaveMock.mockReset();
  dialogOpenMock.mockReset();
  writeTextFileMock.mockReset();
  readTextFileMock.mockReset();
  isTauriMock.mockReset();
});

// ─────────────────────────────────────────
// R1 / R2:tauriSave 不能改写 dialog.save 返回路径
// ─────────────────────────────────────────
describe("tauriSave — 不改写 dialog.save 返回的路径(回归 bug)", () => {
  beforeEach(() => {
    isTauriMock.mockReturnValue(true);
    writeTextFileMock.mockResolvedValue(undefined);
  });

  it("R1:输入 FAE工作梳理.mmd(中文 + .mmd)时,writeTextFile 路径必须等于 dialog.save 返回值", async () => {
    const dialogReturnedPath = "/Users/me/FAE工作梳理.mmd";
    dialogSaveMock.mockResolvedValueOnce(dialogReturnedPath);

    const result = await saveMindGraph("hello", "FAE工作梳理.mmd");

    // 关键断言:writeTextFile 收到的路径必须严格等于 dialog 返回值,而非补 .mindbridge.mmd 后的版本
    expect(writeTextFileMock).toHaveBeenCalledTimes(1);
    expect(writeTextFileMock.mock.calls[0][0]).toBe(dialogReturnedPath);
    expect(writeTextFileMock.mock.calls[0][1]).toBe("hello");

    // SavedFile.handle 等于真实磁盘路径
    expect(result?.handle).toBe(dialogReturnedPath);
    // SavedFile.name 是 UI 显示用的规范化名(并不影响磁盘真实文件名)
    expect(result?.name).toBe("FAE工作梳理.mindbridge.mmd");
  });

  it("R2:遍历 4 类对话框输入,writeTextFile 路径始终等于 dialog.save 返回路径", async () => {
    const cases = [
      "/abs/FAE工作梳理.mmd",
      "/abs/图.mindbridge.mmd",
      "/abs/图.json",
      "/abs/图",
    ];

    for (const dialogReturnedPath of cases) {
      writeTextFileMock.mockReset();
      dialogSaveMock.mockReset();
      dialogSaveMock.mockResolvedValueOnce(dialogReturnedPath);
      writeTextFileMock.mockResolvedValue(undefined);

      const result = await saveMindGraph("data", "untitled.mindbridge.mmd");

      expect(writeTextFileMock).toHaveBeenCalledTimes(1);
      expect(writeTextFileMock.mock.calls[0][0]).toBe(dialogReturnedPath);
      expect(result?.handle).toBe(dialogReturnedPath);
    }
  });

  it("R2 补充:Windows 反斜杠路径也不被改写", async () => {
    const dialogReturnedPath = "C\\\\Users\\me\\图.mmd";
    dialogSaveMock.mockResolvedValueOnce(dialogReturnedPath);

    const result = await saveMindGraph("x", "untitled.mindbridge.mmd");

    expect(writeTextFileMock.mock.calls[0][0]).toBe(dialogReturnedPath);
    expect(result?.handle).toBe(dialogReturnedPath);
  });

  it("用户取消对话框时返回 null,且不写入", async () => {
    dialogSaveMock.mockResolvedValueOnce(null);
    const result = await saveMindGraph("x", "untitled.mindbridge.mmd");
    expect(result).toBeNull();
    expect(writeTextFileMock).not.toHaveBeenCalled();
  });

  it("dialog.save 调用参数:filters 使用 mindbridge.mmd 扩展", async () => {
    dialogSaveMock.mockResolvedValueOnce("/abs/x.mindbridge.mmd");
    await saveMindGraph("x", "untitled.mindbridge.mmd");
    const callArg = dialogSaveMock.mock.calls[0][0];
    expect(callArg.filters).toEqual([
      { name: "MindBridge Mermaid Document", extensions: ["mindbridge.mmd", "mmd"] },
    ]);
    expect(callArg.defaultPath).toBe("untitled.mindbridge.mmd");
  });
});

// ─────────────────────────────────────────
// R3:existingHandle 字符串路径(覆盖保存)
// ─────────────────────────────────────────
describe("tauriSave — existingHandle 覆盖保存", () => {
  beforeEach(() => {
    isTauriMock.mockReturnValue(true);
    writeTextFileMock.mockResolvedValue(undefined);
  });

  it("R3:已有路径 handle 时不调用 dialog.save,直接 writeTextFile(existingHandle, content)", async () => {
    const existing = "/abs/已存在的图.mindbridge.mmd";
    const result = await saveMindGraph("payload", "ignored.mindbridge.mmd", existing);

    expect(dialogSaveMock).not.toHaveBeenCalled();
    expect(writeTextFileMock).toHaveBeenCalledTimes(1);
    expect(writeTextFileMock.mock.calls[0][0]).toBe(existing);
    expect(writeTextFileMock.mock.calls[0][1]).toBe("payload");
    expect(result?.handle).toBe(existing);
    expect(result?.name).toBe("已存在的图.mindbridge.mmd");
  });
});

// ─────────────────────────────────────────
// R4 / R5:webSave
// ─────────────────────────────────────────
describe("webSave — 浏览器端", () => {
  let originalWindow: unknown;
  let originalDocument: unknown;
  let originalURL: unknown;
  let originalBlob: unknown;

  beforeEach(() => {
    isTauriMock.mockReturnValue(false);
    originalWindow = (globalThis as Record<string, unknown>).window;
    originalDocument = (globalThis as Record<string, unknown>).document;
    originalURL = (globalThis as Record<string, unknown>).URL;
    originalBlob = (globalThis as Record<string, unknown>).Blob;
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).window = originalWindow;
    (globalThis as Record<string, unknown>).document = originalDocument;
    (globalThis as Record<string, unknown>).URL = originalURL;
    (globalThis as Record<string, unknown>).Blob = originalBlob;
  });

  it("R4:showSaveFilePicker 分支以 ensureMindBridgeMmdName(input) 为 suggestedName,handle.createWritable 写入并回填 handle", async () => {
    const writeMock = vi.fn().mockResolvedValue(undefined);
    const closeMock = vi.fn().mockResolvedValue(undefined);
    const fakeHandle = {
      name: "图.mindbridge.mmd",
      createWritable: vi.fn().mockResolvedValue({ write: writeMock, close: closeMock }),
    };
    const showSaveFilePickerMock = vi.fn().mockResolvedValue(fakeHandle);

    (globalThis as Record<string, unknown>).window = { showSaveFilePicker: showSaveFilePickerMock };

    const result = await saveMindGraph("data-1", "图.mmd");

    expect(showSaveFilePickerMock).toHaveBeenCalledTimes(1);
    const arg = showSaveFilePickerMock.mock.calls[0][0];
    expect(arg.suggestedName).toBe("图.mindbridge.mmd");
    expect(arg.types).toEqual([
      { description: "MindBridge Document", accept: { "text/plain": [".mindbridge.mmd", ".mmd"] } },
    ]);

    expect(fakeHandle.createWritable).toHaveBeenCalledTimes(1);
    expect(writeMock).toHaveBeenCalledWith("data-1");
    expect(closeMock).toHaveBeenCalledTimes(1);

    expect(result?.handle).toBe(fakeHandle);
    expect(result?.name).toBe("图.mindbridge.mmd");
  });

  it("R4 补充:已有 FileSystemFileHandle 覆盖保存不再弹出 picker", async () => {
    const writeMock = vi.fn().mockResolvedValue(undefined);
    const closeMock = vi.fn().mockResolvedValue(undefined);
    const existingHandle = {
      name: "old.mindbridge.mmd",
      createWritable: vi.fn().mockResolvedValue({ write: writeMock, close: closeMock }),
    };
    const showSaveFilePickerMock = vi.fn();
    (globalThis as Record<string, unknown>).window = { showSaveFilePicker: showSaveFilePickerMock };

    const result = await saveMindGraph("data-2", "ignored.mmd", existingHandle);

    expect(showSaveFilePickerMock).not.toHaveBeenCalled();
    expect(existingHandle.createWritable).toHaveBeenCalledTimes(1);
    expect(writeMock).toHaveBeenCalledWith("data-2");
    expect(result?.handle).toBe(existingHandle);
    expect(result?.name).toBe("old.mindbridge.mmd");
  });

  it("R5:不支持 showSaveFilePicker 时走 <a download> 兜底,download 名为 ensureMindBridgeMmdName(input)", async () => {
    const clickMock = vi.fn();
    const fakeAnchor: Record<string, unknown> = { click: clickMock };
    const createElementMock = vi.fn().mockReturnValue(fakeAnchor);
    const createObjectURLMock = vi.fn().mockReturnValue("blob:fake");
    const revokeObjectURLMock = vi.fn();

    (globalThis as Record<string, unknown>).window = {}; // 无 showSaveFilePicker
    (globalThis as Record<string, unknown>).document = { createElement: createElementMock };
    (globalThis as Record<string, unknown>).URL = {
      createObjectURL: createObjectURLMock,
      revokeObjectURL: revokeObjectURLMock,
    };
    (globalThis as Record<string, unknown>).Blob = function FakeBlob(this: Record<string, unknown>, parts: unknown[]) {
      this.parts = parts;
    } as unknown as typeof Blob;

    const result = await saveMindGraph("data-3", "FAE工作梳理.mmd");

    expect(createElementMock).toHaveBeenCalledWith("a");
    expect(fakeAnchor.href).toBe("blob:fake");
    expect(fakeAnchor.download).toBe("FAE工作梳理.mindbridge.mmd");
    expect(clickMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLMock).toHaveBeenCalledWith("blob:fake");
    expect(result).toEqual({ name: "FAE工作梳理.mindbridge.mmd" });
  });
});
