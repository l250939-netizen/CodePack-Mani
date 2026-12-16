import type { ExportFormat, GenerateResult } from "../../types";
import { scanContentForSecrets } from "../security";
import { estimateTokens } from "../token-counter";
import { buildTree, flattenFiles, selectTree, singleLineName, treeLines } from "../tree";
import { languageFor } from "./index";

export interface StreamFile {
  path: string;
  name: string;
  chunks: () => AsyncIterable<Uint8Array>;
}

export type ExportSummary = Omit<GenerateResult, "content">;
export interface BrowserExport extends ExportSummary {
  preview: string;
  blob?: Blob;
}

export const exportFilename = (root: string, format: ExportFormat) =>
  `${root.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")}-codepack.${format === "markdown" ? "md" : "txt"}`;

async function inspect(file: StreamFile, markdown: boolean, canceled?: () => boolean) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const findings = new Set<string>();
  let tail = "";
  let longest = 0;
  let run = 0;
  function inspectText(text: string) {
    for (const finding of scanContentForSecrets(tail + text)) findings.add(finding);
    tail = (tail + text).slice(-4096);
    if (markdown) {
      for (const char of text) {
        run = char === "`" ? run + 1 : 0;
        if (run > longest) longest = run;
      }
    }
  }

  for await (const chunk of file.chunks()) {
    if (canceled?.()) throw new Error("Export canceled");
    if (chunk.includes(0)) throw new Error("Binary content");
    inspectText(decoder.decode(chunk, { stream: true }));
  }
  inspectText(decoder.decode());
  return { findings: [...findings], fence: Math.max(3, longest + 1) };
}

async function* normalized(file: StreamFile): AsyncGenerator<string> {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let trailing = 0;
  let carryCR = false;
  for await (const chunk of file.chunks()) {
    let text = decoder.decode(chunk, { stream: true });
    if (!text) continue;
    if (carryCR) text = "\r" + text;
    carryCR = text.endsWith("\r");
    if (carryCR) text = text.slice(0, -1);
    text = text.replace(/\r\n?/g, "\n");
    // Remove only trailing line feeds, preserving trailing spaces and tabs.
    let cut = text.length;
    while (cut > 0 && text[cut - 1] === "\n") cut--;
    if (cut > 0) {
      yield* repeat("\n", trailing);
      yield text.slice(0, cut);
      trailing = 0;
    }
    trailing += text.length - cut;
  }
  decoder.decode();
}

function* repeat(char: string, count: number): Generator<string> {
  for (; count > 0; count -= 65536) yield char.repeat(Math.min(count, 65536));
}

function title(label: string) {
  return label + "\n" + "=".repeat(label.length);
}

/** Inspect before writing so the directory tree lists only the files actually exported. */
export async function streamDocument(
  root: string,
  files: StreamFile[],
  format: ExportFormat,
  write: (text: string) => Promise<void>,
  onProgress?: (done: number, total: number) => void,
  canceled?: () => boolean,
): Promise<ExportSummary> {
  const markdown = format === "markdown";
  const tree = buildTree(files);
  const ordered = flattenFiles(tree);
  const fences = new Map<StreamFile, number>();
  const skipped: ExportSummary["skipped"] = [];
  const warnings: ExportSummary["warnings"] = [];
  const total = ordered.length * 2;
  let done = 0;
  let characters = 0;

  for (const file of ordered) {
    try {
      const { findings, fence } = await inspect(file, markdown, canceled);
      fences.set(file, fence);
      if (findings.length) warnings.push({ path: file.path, findings });
    } catch (error) {
      if (canceled?.()) throw error;
      const reason = error instanceof TypeError ? "Invalid UTF-8 or unreadable" :
        error instanceof Error ? error.message : "Could not be read";
      skipped.push({ path: file.path, reason });
    }
    done++;
    if (done === ordered.length || done % 32 === 0) onProgress?.(done, total);
  }
  if (!fences.size) {
    const first = skipped[0];
    throw new Error(first
      ? `No readable UTF-8 files selected. ${singleLineName(first.path)}: ${first.reason}.`
      : "No eligible source files selected.");
  }
  done += skipped.length;

  // Batch small headers, tree rows and tiny files to avoid a disk write per line.
  let buffer = "";
  async function emit(text: string) {
    if (canceled?.()) throw new Error("Export canceled");
    characters += text.length;
    buffer += text;
    if (buffer.length >= 65536) {
      await write(buffer);
      buffer = "";
    }
  }

  const rootLabel = singleLineName(root);
  await emit(markdown ? `# PROJECT: ${rootLabel}\n\n## DIRECTORY STRUCTURE\n\n\`\`\`text\n` :
    `PROJECT: ${rootLabel}\n\n${title("DIRECTORY STRUCTURE")}\n`);
  let separator = "";
  for (const line of treeLines(root, selectTree(tree, (file) => fences.has(file)))) {
    await emit(separator + line);
    separator = "\n";
  }
  if (markdown) await emit("\n```");

  for (const [file, fence] of fences) {
    const pathLabel = singleLineName(file.path);
    if (markdown) {
      await emit(`\n\n## FILE: ${pathLabel}\n\n`);
      for (const part of repeat("`", fence)) await emit(part);
      await emit(languageFor(file.name) + "\n");
    } else {
      await emit("\n\n" + title(`FILE: ${pathLabel}`) + "\n");
    }
    try {
      for await (const chunk of normalized(file)) await emit(chunk);
    } catch (error) {
      throw new Error(`Export failed while writing ${file.path}`, { cause: error });
    }
    if (markdown) {
      await emit("\n");
      for (const part of repeat("`", fence)) await emit(part);
    }
    done++;
    if (done % 32 === 0) onProgress?.(done, total);
  }
  await emit("\n");
  if (buffer) await write(buffer);
  onProgress?.(total, total);
  return { filename: exportFilename(root, format), fileCount: fences.size, characters,
    estimatedTokens: estimateTokens(characters), skipped, warnings };
}
