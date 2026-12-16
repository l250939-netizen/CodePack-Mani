import type { BrowserExport } from "../core/exporter/stream";
import type { ExportReply, ExportRequest } from "../workers/processing.worker";

export function runExport(
  request: ExportRequest,
  progress: (done: number, total: number) => void,
): Promise<BrowserExport> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../workers/processing.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<ExportReply>) => {
      if (data.type === "progress") {
        progress(data.done, data.total);
        return;
      }
      worker.terminate();
      if (data.type === "result") resolve(data.result);
      else reject(new Error(data.message));
    };
    worker.onerror = worker.onmessageerror = () => {
      worker.terminate();
      reject(new Error("The export worker stopped. For very large projects, use Save to disk or the local app."));
    };
    try {
      worker.postMessage(request);
    } catch (error) {
      worker.terminate();
      reject(error);
    }
  });
}
