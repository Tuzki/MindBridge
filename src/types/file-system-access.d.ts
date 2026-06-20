// File System Access API type declarations
// https://developer.mozilla.org/en-US/docs/Web/API/File_System_API
// These are only available in secure contexts (HTTPS/localhost) on Chromium browsers.

interface FileSystemHandlePermissionDescriptor {
  mode?: "read" | "readwrite";
}

interface FileSystemCreateWritableOptions {
  keepExistingData?: boolean;
}

interface FileSystemFileHandle {
  readonly kind: "file";
  readonly name: string;
  isSameEntry(other: FileSystemFileHandle): Promise<boolean>;
  getFile(): Promise<File>;
  createWritable(
    options?: FileSystemCreateWritableOptions
  ): Promise<FileSystemWritableFileStream>;
}

interface FileSystemWritableFileStream extends WritableStream {
  write(
    data: BufferSource | Blob | string
  ): Promise<void>;
  seek(position: number): Promise<void>;
  truncate(size: number): Promise<void>;
}

interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface OpenFilePickerOptions {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: FilePickerAcceptType[];
  startIn?: "desktop" | "documents" | "downloads" | "music" | "pictures" | "videos";
}

interface SaveFilePickerOptions {
  excludeAcceptAllOption?: boolean;
  types?: FilePickerAcceptType[];
  suggestedName?: string;
  startIn?: "desktop" | "documents" | "downloads" | "music" | "pictures" | "videos";
}

interface Window {
  showOpenFilePicker(
    options?: OpenFilePickerOptions
  ): Promise<[FileSystemFileHandle]>;
  showSaveFilePicker(
    options?: SaveFilePickerOptions
  ): Promise<FileSystemFileHandle>;
}
