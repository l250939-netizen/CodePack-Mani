import { createReadStream } from "node:fs";
import { lstat, open, opendir, readFile, realpath, unlink } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { isIgnoredDirectory, type PathMatcher } from "../core/filtering";
import { MAX_IGNORE_FILE_BYTES, repositoryIgnore } from "../core/filtering/repository-ignore";
import { streamDocument, type StreamFile } from "../core/exporter/stream";
import type { ExportFormat, FileMetadata } from "../types";

export async function scanProject(folder: string, signal?: AbortSignal, custom?: PathMatcher) {
  const root = await realpath(folder);
  const rootName = basename(root) || "project";
  if (isIgnoredDirectory(rootName)) throw new Error("Choose the project folder above the dependency or build folder.");
  const rules = repositoryIgnore();
  const sources = new Map<string, FileMetadata & StreamFile>();
  let skippedDirs = 0;
  const unreadable: string[] = [];
  async function walk(directory: string) {
    signal?.throwIfAborted();
    const ruleFile = join(directory, ".gitignore");
    try {
      const stat = await lstat(ruleFile);
      if (stat.isFile() && stat.size <= MAX_IGNORE_FILE_BYTES) {
        rules.add(relative(root, directory).split(sep).join("/"), await readFile(ruleFile, "utf8"));
      } else unreadable.push(relative(root, ruleFile));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") unreadable.push(relative(root, ruleFile));
    }

    for await (const entry of await opendir(directory)) {
      signal?.throwIfAborted();
      const full = join(directory, entry.name);
      const path = relative(root, full).split(sep).join("/");
      if (entry.isDirectory()) {
        if (isIgnoredDirectory(entry.name, basename(directory)) || rules.matches(path + "/") || custom?.(path + "/")) skippedDirs++;
        else {
          try { await walk(full); }
          catch (error) { if (signal?.aborted) throw error; unreadable.push(path); }
        }
      } else if (entry.isFile() && !rules.matches(path) && !custom?.(path)) {
        try {
          const stat = await lstat(full);
          if (!stat.isFile()) continue;
          sources.set(path, { path, name: entry.name, size: stat.size, async *chunks() {
            async function assertUnchanged() {
              const current = await lstat(full);
              if (!current.isFile() || current.size !== stat.size || current.mtimeMs !== stat.mtimeMs ||
                  current.ino !== stat.ino || current.dev !== stat.dev) throw new Error("Source changed during export");
            }
            await assertUnchanged();
            for await (const chunk of createReadStream(full, { highWaterMark: 256 * 1024, signal })) yield chunk as Buffer;
            await assertUnchanged();
          }});
        } catch { unreadable.push(path); }
      }
    }
  }
  await walk(root);
  return { rootName, sources, skippedDirs, unreadable };
}

export async function exportProject(
  rootName: string, sources: StreamFile[], format: ExportFormat, destination?: string,
  onProgress?: (done: number, total: number) => void, signal?: AbortSignal,
) {
  if (!sources.length) throw new Error("No eligible source files found.");
  let output: string | undefined;
  if (destination) {
    const requested = resolve(destination);
    output = join(await realpath(dirname(requested)), basename(requested));
  }
  const file = output ? await open(output, "wx").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "EEXIST") throw new Error("Output already exists. Choose a new filename.");
    throw error;
  }) : undefined;
  let preview = "";
  let completed = false;
  try {
    let summary;
    try {
      summary = await streamDocument(rootName, sources, format, async (text) => {
        signal?.throwIfAborted();
        if (preview.length < 100000) preview += text.slice(0, 100000 - preview.length);
        if (file) {
          const data = Buffer.from(text);
          for (let offset = 0; offset < data.length;) {
            const { bytesWritten } = await file.write(data, offset, data.length - offset);
            if (!bytesWritten) throw new Error("Writing to disk made no progress");
            offset += bytesWritten;
          }
        }
      }, onProgress, () => Boolean(signal?.aborted));
    } finally {
      await file?.close();
    }
    if (!summary.fileCount) throw new Error("No readable UTF-8 source files found.");
    completed = true;
    return { ...summary, preview };
  } finally {
    if (output && !completed) await unlink(output).catch((error: Error) => {
      console.warn(`Could not remove incomplete export: ${error.message}`);
    });
  }
}
