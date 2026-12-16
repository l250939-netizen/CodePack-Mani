import type { PDFPageProxy } from "pdfjs-dist";
import type { Worker as OcrWorker } from "tesseract.js";

export class OffscreenCanvasFactory {
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Could not create a canvas for OCR.");
    return { canvas, context };
  }

  reset({ canvas }: { canvas: OffscreenCanvas }, width: number, height: number) {
    canvas.width = width;
    canvas.height = height;
  }

  destroy(entry: { canvas: OffscreenCanvas | null; context: OffscreenCanvasRenderingContext2D | null }) {
    if (entry.canvas) this.reset({ canvas: entry.canvas }, 0, 0);
    entry.canvas = entry.context = null;
  }

  getNoAlphaContext(canvas: OffscreenCanvas) {
    return canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  }
}

export async function createLectureOcr(base: string) {
  const { createWorker, OEM } = await import("tesseract.js");
  const root = base + "ocr/";
  return createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: root + "worker.min.js",
    corePath: root + "core",
    langPath: root + "lang",
    workerBlobURL: false,
    cacheMethod: "none",
    errorHandler: () => {}, // createWorker and recognize reject their promises on OCR errors
  });
}

export async function renderPageImage(page: PDFPageProxy) {
  const bounds = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 4096 / Math.max(bounds.width, bounds.height),
    Math.sqrt(10_000_000 / (bounds.width * bounds.height)));
  const viewport = page.getViewport({ scale });
  const { canvas, context } = new OffscreenCanvasFactory().create(Math.ceil(viewport.width), Math.ceil(viewport.height));
  try {
    // PDF.js's browser types describe a DOM canvas, but rendering also accepts OffscreenCanvas.
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
      background: "#fff",
      annotationMode: 0,
    }).promise;
    return await canvas.convertToBlob({ type: "image/png" });
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function recognizePage(image: Blob, worker: OcrWorker) {
  const { data } = await worker.recognize(image);
  return data.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}
