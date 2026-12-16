import type { ExportFormat, GenerateResult, ScannedFile } from "../../types";
import { getExtension, looksBinary } from "../filtering";
import { scanContentForSecrets } from "../security";
import { estimateTokens } from "../token-counter";
import { buildTree, flattenFiles, renderTree } from "../tree";

const LANGUAGES: Record<string, string> = {
  ts: "typescript", tsx: "tsx", js: "javascript", jsx: "jsx", mjs: "javascript", cjs: "javascript",
  json: "json", md: "markdown", html: "html", css: "css", scss: "scss", py: "python", rs: "rust",
  go: "go", java: "java", c: "c", h: "c", cpp: "cpp", hpp: "cpp", cs: "csharp", rb: "ruby",
  php: "php", sh: "bash", yml: "yaml", yaml: "yaml", toml: "toml", sql: "sql", xml: "xml",
  vue: "vue", svelte: "svelte", kt: "kotlin", swift: "swift",
};

export const languageFor = (name: string) => LANGUAGES[getExtension(name)] ?? "";

export interface GenerateOptions {
  format: ExportFormat;
  onProgress?: (done: number, total: number) => void;
}

export interface Section {
  file: ScannedFile;
  text: string;
}

const yieldToUI = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Read the selected files and assemble one document.
 * Output is deterministic: same files in => same string out (no timestamps).
 */
export async function generateDocument(
  rootName: string,
  files: ScannedFile[],
  { format, onProgress }: GenerateOptions,
): Promise<GenerateResult> {
  const ordered = flattenFiles(buildTree(files));
  const sections: Section[] = [];
  const skipped: GenerateResult["skipped"] = [];
  const warnings: GenerateResult["warnings"] = [];

  for (let i = 0; i < ordered.length; i++) {
    const file = ordered[i]!;
    try {
      const head = new Uint8Array(await file.file.slice(0, 8000).arrayBuffer());
      if (looksBinary(head)) {
        skipped.push({ path: file.path, reason: "Binary content" });
      } else {
        const text = normalize(await file.file.text());
        const findings = scanContentForSecrets(text);
        if (findings.length > 0) warnings.push({ path: file.path, findings });
        sections.push({ file, text });
      }
    } catch {
      skipped.push({ path: file.path, reason: "Could not be read" });
    }
    onProgress?.(i + 1, ordered.length);
    if (i % 25 === 24) await yieldToUI(); // keep the UI responsive on big projects
  }

  const tree = renderTree(rootName, buildTree(sections.map((s) => s.file)));
  const content =
    format === "markdown" ? toMarkdown(rootName, tree, sections) : toText(rootName, tree, sections);

  return {
    content,
    filename: `${rootName}-codepack.${format === "markdown" ? "md" : "txt"}`,
    fileCount: sections.length,
    characters: content.length,
    estimatedTokens: estimateTokens(content.length),
    skipped,
    warnings,
  };
}

function normalize(text: string): string {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
}

/** A fence long enough that backticks inside the file can't close it early. */
function fenceFor(text: string): string {
  const longest = (text.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 0);
  return "`".repeat(Math.max(3, longest + 1));
}

export function toMarkdown(rootName: string, tree: string, sections: Section[]): string {
  const parts = [`# PROJECT: ${rootName}`, `## DIRECTORY STRUCTURE\n\n\`\`\`text\n${tree}\n\`\`\``];
  for (const { file, text } of sections) {
    const fence = fenceFor(text);
    const lang = LANGUAGES[getExtension(file.name)] ?? "";
    parts.push(`## FILE: ${file.path}\n\n${fence}${lang}\n${text}\n${fence}`);
  }
  return parts.join("\n\n") + "\n";
}

export function toText(rootName: string, tree: string, sections: Section[]): string {
  const title = (label: string) => `${label}\n${"=".repeat(label.length)}`;
  const parts = [`PROJECT: ${rootName}`, `${title("DIRECTORY STRUCTURE")}\n${tree}`];
  for (const { file, text } of sections) {
    parts.push(`${title(`FILE: ${file.path}`)}\n${text}`);
  }
  return parts.join("\n\n") + "\n";
}
