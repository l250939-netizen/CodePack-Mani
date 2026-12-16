import type { ScanResult, ScannedFile } from "../../types";
import { isIgnoredDirectory } from "../filtering";

/**
 * Scanners only DISCOVER files. They never read file contents; they just keep the
 * `File` objects (cheap, lazy handles) so that exporting can read them on demand.
 */

/** Chromium path: walk a FileSystemDirectoryHandle from showDirectoryPicker(). */
export async function scanDirectoryHandle(
  root: FileSystemDirectoryHandle,
  onProgress?: (filesFound: number) => void,
): Promise<ScanResult> {
  const files: ScannedFile[] = [];
  const unreadable: string[] = [];
  let skippedDirs = 0;

  async function walk(dir: FileSystemDirectoryHandle, prefix: string): Promise<void> {
    for await (const [name, entry] of dir.entries()) {
      const path = prefix ? `${prefix}/${name}` : name;
      if (entry.kind === "directory") {
        if (isIgnoredDirectory(name, prefix.split("/").at(-1) ?? root.name)) {
          skippedDirs++;
          continue;
        }
        try {
          await walk(entry as FileSystemDirectoryHandle, path);
        } catch {
          unreadable.push(path);
        }
      } else {
        try {
          const file = await (entry as FileSystemFileHandle).getFile();
          files.push({ path, name, size: file.size, file });
          if (files.length % 200 === 0) onProgress?.(files.length);
        } catch {
          unreadable.push(path);
        }
      }
    }
  }

  if (isIgnoredDirectory(root.name)) skippedDirs++;
  else await walk(root, "");
  onProgress?.(files.length);
  return { rootName: root.name, files, skippedDirs, unreadable };
}

/** Fallback path: files from <input type="file" webkitdirectory> or a drop. */
export function scanFileList(list: FileList | File[]): ScanResult {
  const all = Array.from(list);
  const files: ScannedFile[] = [];
  const skipped = new Set<string>();
  let rootName = "files";

  for (const file of all) {
    const rel = file.webkitRelativePath || file.name;
    const parts = rel.split("/");
    if (parts.length > 1) rootName = parts[0]!;
    if (parts.length > 1 && isIgnoredDirectory(rootName)) {
      skipped.add(rootName);
      continue;
    }
    const inner = parts.length > 1 ? parts.slice(1) : parts;

    const dirs = inner.slice(0, -1);
    const ignoredIndex = dirs.findIndex((name, index) => isIgnoredDirectory(name, dirs[index - 1] ?? rootName));
    if (ignoredIndex !== -1) {
      skipped.add(dirs.slice(0, ignoredIndex + 1).join("/"));
      continue;
    }
    files.push({ path: inner.join("/"), name: file.name, size: file.size, file });
  }

  return { rootName, files, skippedDirs: skipped.size, unreadable: [] };
}

/**
 * Drag-and-drop path: walk FileSystemEntry objects from `DataTransferItem.webkitGetAsEntry()`.
 * Call webkitGetAsEntry() synchronously inside the drop event; entries stay valid afterwards.
 */
export async function scanEntries(
  entries: FileSystemEntry[],
  onProgress?: (filesFound: number) => void,
): Promise<ScanResult> {
  const files: ScannedFile[] = [];
  const unreadable: string[] = [];
  let skippedDirs = 0;

  const single = entries.length === 1 && entries[0]!.isDirectory;

  async function* readEntries(reader: FileSystemDirectoryReader): AsyncGenerator<FileSystemEntry> {
    for (;;) {
      // readEntries returns results in batches; an empty batch means "done".
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (batch.length === 0) return;
      yield* batch;
    }
  }

  async function walk(entry: FileSystemEntry, prefix: string): Promise<void> {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory) {
      if (isIgnoredDirectory(entry.name, prefix.split("/").at(-1) ?? "")) {
        skippedDirs++;
        return;
      }
      try {
        for await (const child of readEntries((entry as FileSystemDirectoryEntry).createReader())) {
          await walk(child, path);
        }
      } catch {
        unreadable.push(path);
      }
    } else {
      try {
        const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
        files.push({ path, name: entry.name, size: file.size, file });
        if (files.length % 200 === 0) onProgress?.(files.length);
      } catch {
        unreadable.push(path);
      }
    }
  }

  if (single) {
    // Use paths relative to the dropped folder.
    const root = entries[0] as FileSystemDirectoryEntry;
    if (isIgnoredDirectory(root.name)) skippedDirs++;
    else for await (const child of readEntries(root.createReader())) await walk(child, "");
  } else {
    for (const entry of entries) await walk(entry, "");
  }

  onProgress?.(files.length);
  return { rootName: single ? entries[0]!.name : "files", files, skippedDirs, unreadable };
}
