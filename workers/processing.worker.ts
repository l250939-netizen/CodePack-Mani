import { streamDocument, type BrowserExport } from "../core/exporter/stream";
import type { ExportFormat, ScannedFile } from "../types";

export interface ExportRequest {
  rootName: string;
  files: ScannedFile[];
  format: ExportFormat;
  previewOnly?: boolean;
  destination?: FileSystemFileHandle;
}

export type ExportReply =
  | { type: "progress"; done: number; total: number }
  | { type: "result"; result: BrowserExport }
  | { type: "error"; message: string };

const reply = (message: ExportReply) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<ExportRequest>) => {
  let writable: FileSystemWritableFileStream | undefined;
  try {
    const { rootName, files, format, destination } = data;
    const parts: Blob[] = [];
    let preview = "";
    let previewBytes = 0;
    let previewOverflow = false;
    const sources = files.map(({ path, name, file }) => ({
      path,
      name,
      async *chunks() {
        const chunkSize = 256 * 1024;
        for (let offset = 0; offset < file.size; offset += chunkSize) {
          yield new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer());
        }
      },
    }));
    const summary = await streamDocument(rootName, sources, format, async (text) => {
      if (preview.length < 100000) preview += text.slice(0, 100000 - preview.length);
      if (destination) {
        writable ??= await destination.createWritable();
        await writable.write(text);
      }
      else if (!previewOverflow) {
        const part = new Blob([text]);
        previewBytes += part.size;
        if (data.previewOnly && previewBytes > 2 * 1024 * 1024) {
          previewOverflow = true;
          parts.length = 0;
        } else parts.push(part);
      }
    }, (done, total) => reply({ type: "progress", done, total }));
    await writable?.close();
    const blob = destination || previewOverflow ? undefined : new Blob(parts, {
      type: format === "markdown" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
    });
    reply({ type: "result", result: { ...summary, preview, blob } });
  } catch (error) {
    await writable?.abort().catch(() => {});
    reply({ type: "error", message: error instanceof Error ? error.message : "Could not export the project." });
  }
};
