/**
 * Shared types. Nothing in here depends on React or Next.js, so the same types
 * can be used by the core engine, the worker, and the UI.
 */

/** A file discovered by the scanner. Content is NOT read yet (only the File handle). */
export interface FileMetadata {
  /** Path relative to the project root, always with forward slashes. */
  path: string;
  name: string;
  size: number;
}

export interface ScannedFile extends FileMetadata {
  file: File;
}

export type FileStatus =
  | "ok" // eligible and selected by default
  | "sensitive" // looks like a secret/credential file: selectable, but OFF by default
  | "optional" // unchecked by default and individually selectable
  | "binary" // not exportable
  | "too-large" // over the size limit, not exportable
  | "ignored"; // hidden by ignore rules (never shown in the tree)

export interface ClassifiedFile extends FileMetadata {
  file?: File;
  status: FileStatus;
}

export interface ScanResult {
  desktopId?: string;
  rootName: string;
  files: (ScannedFile | FileMetadata)[];
  /** Number of directories skipped outright (node_modules, .git, ...). */
  skippedDirs: number;
  /** Paths the browser refused to let us read. */
  unreadable: string[];
}

export type ExportFormat = "markdown" | "text";

export interface ExportOptions {
  format: ExportFormat;
  maxFileSizeKB: number;
  excludeMarkdown?: boolean;
  excludeTextAssets?: boolean;
  /** gitignore-style patterns, one entry per pattern. */
  customIgnore: string[];
}

export interface GenerateResult {
  content: string;
  filename: string;
  fileCount: number;
  characters: number;
  /** Rough estimate (characters / 4). Not a real tokenizer. */
  estimatedTokens: number;
  /** Selected files that could not be included, with the reason. */
  skipped: { path: string; reason: string }[];
  /** Possible secrets found inside included files. */
  warnings: { path: string; findings: string[] }[];
}

export interface Progress {
  phase: "scanning" | "generating";
  done: number;
  /** 0 when the total is not known yet (scanning). */
  total: number;
}
