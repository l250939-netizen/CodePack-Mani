import { encode } from "gpt-tokenizer";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { formatLecture, type LecturePage } from "../core/lecture-pdf/format";
import { parsePageRange, selectPassages } from "../core/lecture-pdf/selection";
import { createLectureOcr, OffscreenCanvasFactory, recognizePage, renderPageImage } from "./lecture-ocr";

export interface LectureResult {
  name: string;
  markdown: string;
  pages: number;
  unreadable: number[];
  ocrPages: number[];
  ocrFailed: number[];
  before: number;
  after: number;
}

export type LectureReply =
  | { progress: { page: number; total: number; ocrPage?: number } }
  | { result: LectureResult }
  | { error: string };

function collectLines(items: TextItem[], view: readonly number[]): LecturePage {
  const lines: { text: string; y: number }[] = [];
  let previous: TextItem | undefined;
  let space = false;
  for (const item of items) {
    if (!item.str.trim()) {
      if (item.hasEOL) previous = undefined;
      space = Boolean(item.str.length);
      continue;
    }
    const y = item.transform[5] ?? 0;
    const x = item.transform[4] ?? 0;
    const lastX = previous?.transform[4] ?? 0;
    const gap = previous ? x - lastX - previous.width : 0;
    if (!previous || Math.abs(y - (previous.transform[5] ?? 0)) > 2 ||
        x < lastX - 2 || gap > Math.max(24, item.height * 3)) {
      lines.push({ text: item.str, y });
    } else {
      lines[lines.length - 1]!.text += (space || gap > Math.max(1, item.height * 0.12) ? " " : "") + item.str;
    }
    previous = item.hasEOL ? undefined : item;
    space = false;
  }
  const readable = lines.map(line => ({ ...line, text: line.text.replace(/[ \t]+/g, " ").trim() }))
    .filter(line => line.text);
  const lower = view[1] ?? 0;
  const upper = view[3] ?? 0;
  const margin = (upper - lower) * 0.07;
  const top: string[] = [];
  const bottom: string[] = [];
  for (const line of readable) {
    if (top.length === 2 || line.y < upper - margin) break;
    top.push(line.text);
  }
  for (let index = readable.length - 1; index >= top.length; index--) {
    const line = readable[index]!;
    if (bottom.length === 2 || line.y > lower + margin) break;
    bottom.unshift(line.text);
  }
  return { lines: readable.map(line => line.text), top, bottom };
}

self.onmessage = async ({ data }: MessageEvent<{ file: File; cleanMargins: boolean; compact: boolean; pageRange: string; keyword: string }>) => {
  const send = (message: LectureReply) => self.postMessage(message);
  let parser: Worker | undefined;
  let ocr: ReturnType<typeof createLectureOcr> | undefined;
  try {
    const base = new URL("/lecture-pdf-runtime/", self.location.origin).href;
    const moduleUrl = base + "pdf.min.mjs";
    const pdf: typeof import("pdfjs-dist") = await import(/* webpackIgnore: true */ moduleUrl);
    const dataBytes = new Uint8Array(await data.file.arrayBuffer());
    // PDF.js normally discovers the worker using window.location. Supply a port
    // explicitly so the display API can run inside this coordinating worker.
    parser = new Worker(base + "pdf.worker.min.mjs", { type: "module" });
    parser.onerror = () => send({ error: "Could not load the local PDF parser." });
    pdf.GlobalWorkerOptions.workerPort = parser;
    const task = pdf.getDocument({
      data: dataBytes,
      useWorkerFetch: true,
      disableWorkerRendering: true,
      disableFontFace: true,
      useSystemFonts: false,
      CanvasFactory: OffscreenCanvasFactory,
      cMapUrl: base + "cmaps/",
      standardFontDataUrl: base + "standard_fonts/",
      wasmUrl: base + "wasm/",
    });
    let result: LectureResult;
    try {
      const doc = await task.promise;
      if (doc.numPages > 1000) throw new Error("Choose a PDF with at most 1,000 pages.");
      const selected = parsePageRange(data.pageRange, doc.numPages);
      const pages: LecturePage[] = [];
      const ocrPages: number[] = [];
      const ocrFailed: number[] = [];
      send({ progress: { page: 0, total: selected.length } });
      for (const [index, number] of selected.entries()) {
        const page = await doc.getPage(number);
        try {
          const text = await page.getTextContent();
          const extracted = collectLines(text.items.filter((item): item is TextItem => "str" in item), page.view);
          if (!extracted.lines.length) {
            send({ progress: { page: index, total: selected.length, ocrPage: number } });
            try {
              const image = await renderPageImage(page);
              const lines = await recognizePage(image, await (ocr ??= createLectureOcr(base)));
              if (lines.length) {
                extracted.lines = lines;
                ocrPages.push(number);
              }
            } catch {
              ocrFailed.push(number);
            }
          }
          const passage = selectPassages(extracted, data.keyword);
          if (passage) pages.push({ ...passage, number });
        } finally {
          page.cleanup();
        }
        send({ progress: { page: index + 1, total: selected.length } });
      }
      if (!pages.length) throw new Error(ocrFailed.length
        ? "No text matched the keyword, and OCR could not read one or more selected pages."
        : "No text matched that keyword in the selected pages.");
      const tokenizerOptions = { disallowedSpecial: new Set<string>() };
      const countTokens = (text: string) => encode(text, tokenizerOptions).length;
      const { markdown, unreadable } = formatLecture(data.file.name, pages, data.cleanMargins, data.compact, countTokens);
      const before = countTokens(pages.flatMap(page => page.lines).join("\n"));
      result = { name: data.file.name, markdown, unreadable, ocrPages, ocrFailed, before,
        pages: pages.length, after: countTokens(markdown) };
    } finally {
      await task.destroy();
    }
    send({ result });
  } catch (error) {
    const message = error instanceof Error ? error : new Error("Could not read the PDF.");
    send({ error: message.name === "PasswordException" ? "This PDF is password protected. Choose an unlocked copy." : message.message });
  } finally {
    parser?.terminate();
    void ocr?.then(worker => worker.terminate()).catch(() => {});
  }
};
