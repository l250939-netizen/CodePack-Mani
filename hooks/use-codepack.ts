"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { MAX_IGNORE_FILE_BYTES, repositoryIgnore } from "@/core/filtering/repository-ignore";
import { exportDesktop, openDesktopProject } from "@/lib/desktop";
import { runExport } from "@/lib/run-export";
import { exportFilename, type BrowserExport } from "@/core/exporter/stream";
import {
  buildTree,
  classifyFile,
  compileIgnorePatterns,

  scanDirectoryHandle,
  scanEntries,
  scanFileList,
  type TreeNode,
} from "@/core";
import type {
  ClassifiedFile,
  ExportOptions,

  Progress,
  ScanResult,
} from "@/types";

const DEFAULT_OPTIONS: ExportOptions = { format: "markdown", maxFileSizeKB: 0, customIgnore: [] };

const isSelectable = (f: ClassifiedFile) => f.status === "ok" || f.status === "sensitive" || f.status === "optional";

/**
 * All UI state lives here; the heavy lifting lives in `core/` (no React there).
 *
 * Selection model: `overrides` only stores what the user changed by hand.
 * A file's default is "selected if status is ok", so changing ignore rules or the
 * size limit re-classifies files without losing manual choices.
 */
export function useCodePack(desktopToken: string | null) {
  const [project, setProject] = useState<ScanResult | null>(null);
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  const [options, setOptionsState] = useState<ExportOptions>(DEFAULT_OPTIONS);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<BrowserExport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const active = useRef(false);
  const [repositoryMatcher, setRepositoryMatcher] = useState(() => repositoryIgnore().matches);
  const { maxFileSizeKB, excludeMarkdown, excludeTextAssets } = options;

  const matcher = useMemo(() => {
    const custom = compileIgnorePatterns(options.customIgnore);
    return (path: string) => repositoryMatcher(path) || custom(path);
  }, [options.customIgnore, repositoryMatcher]);

  const { files, ignoredCount } = useMemo(() => {
    if (!project) return { files: [] as ClassifiedFile[], ignoredCount: 0 };
    const visible: ClassifiedFile[] = [];
    let ignored = 0;
    for (const f of project.files) {
      const status = classifyFile(f, { maxFileSizeKB, excludeMarkdown, excludeTextAssets }, matcher);
      if (status === "ignored") ignored++;
      else visible.push({ ...f, status });
    }
    return { files: visible, ignoredCount: ignored };
  }, [project, maxFileSizeKB, excludeMarkdown, excludeTextAssets, matcher]);

  const stats = useMemo(() => {
    const dirs = new Set<string>();
    const counts = { binary: 0, tooLarge: 0, sensitive: 0 };
    for (const f of files) {
      const parts = f.path.split("/");
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
      if (f.status === "binary") counts.binary++;
      else if (f.status === "too-large") counts.tooLarge++;
      else if (f.status === "sensitive") counts.sensitive++;
    }
    return { folders: dirs.size, ...counts };
  }, [files]);

  const tree: TreeNode<ClassifiedFile>[] = useMemo(() => buildTree(files), [files]);

  const isSelected = useCallback(
    (file: ClassifiedFile) => isSelectable(file) && (overrides.get(file.path) ?? file.status === "ok"),
    [overrides],
  );

  const selectedFiles = useMemo(() => files.filter(isSelected), [files, isSelected]);
  const selectedBytes = useMemo(() => selectedFiles.reduce((sum, f) => sum + f.size, 0), [selectedFiles]);

  const reset = () => {
    setOverrides(new Map());
    setResult(null);
    setError(null);
  };

  const load = async (scan: () => Promise<ScanResult | null> | ScanResult) => {
    if (active.current) return;
    active.current = true;
    setError(null);
    setProgress({ phase: "scanning", done: 0, total: 0 });
    try {
      const scanned = await scan();
      if (!scanned) return;
      const rules = repositoryIgnore();
      for (const entry of scanned.files) {
        if (entry.name !== ".gitignore" || !("file" in entry)) continue;
        try {
          if (entry.size > MAX_IGNORE_FILE_BYTES) throw new Error("Ignore file is too large");
          rules.add(entry.path.slice(0, Math.max(0, entry.path.lastIndexOf("/"))), await entry.file.text());
        } catch {
          scanned.unreadable.push(entry.path);
        }
      }
      setRepositoryMatcher(() => rules.matches);
      setProject(scanned);
      setResult(null);
      if (scanned.unreadable.length) setError(`Could not scan ${scanned.unreadable.length} path(s), including ${scanned.unreadable[0]}.`);
      setOverrides(new Map());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that folder.");
    } finally {
      active.current = false;
      setProgress(null);
    }
  };

  const loadDesktop = () => desktopToken && load(() => openDesktopProject(desktopToken));

  const loadFromHandle = (handle: FileSystemDirectoryHandle) =>
    load(() =>
      scanDirectoryHandle(handle, (done) => setProgress({ phase: "scanning", done, total: 0 })),
    );

  const loadFromEntries = (entries: FileSystemEntry[]) =>
    load(() => scanEntries(entries, (done) => setProgress({ phase: "scanning", done, total: 0 })));

  const loadFromFiles = (list: FileList | File[]) => load(() => scanFileList(list));

  const setOptions = (next: Partial<ExportOptions>) => {
    if (active.current) return;
    setOptionsState((prev) => ({ ...prev, ...next }));
    setResult(null);
  };

  const setSelected = (paths: string[], value: boolean) => {
    if (active.current) return;
    setOverrides((prev) => {
      const next = new Map(prev);
      for (const p of paths) next.set(p, value);
      return next;
    });
    setResult(null);
  };

  const selectAll = (value: boolean) => setSelected(files.filter((file) => isSelectable(file) && (!value || file.status === "ok")).map((file) => file.path), value);

  const generate = async (saveToDisk = false): Promise<BrowserExport | null> => {
    if (active.current || !project || !selectedFiles.length) return null;
    active.current = true;
    setError(null);
    setProgress({ phase: "generating", done: 0, total: selectedFiles.length * 2 });
    try {
      const updateProgress = (done: number, total: number) => setProgress({ phase: "generating", done, total });
      let output: BrowserExport | null;
      if (desktopToken && project.desktopId) {
        output = await exportDesktop(desktopToken, {
          id: project.desktopId, paths: selectedFiles.map(({ path }) => path),
          format: options.format, save: saveToDisk, excludeTextAssets,
        }, updateProgress);
      } else {
        const suggestedName = exportFilename(project.rootName, options.format);
        const destination = saveToDisk ? await window.showSaveFilePicker?.({ suggestedName }) : undefined;
        const files = selectedFiles.flatMap((entry) => entry.file ? [{ ...entry, file: entry.file }] : []);
        output = await runExport({
          rootName: project.rootName, files, format: options.format, destination,
          previewOnly: !saveToDisk && typeof window.showSaveFilePicker === "function",
        }, updateProgress);
      }
      if (!output) return null;
      setResult(output);
      return output;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return null;
      setError(error instanceof Error ? error.message : "Could not export the project.");
      return null;
    } finally {
      active.current = false;
      setProgress(null);
    }
  };
  const clearProject = () => {
    if (active.current) return;
    setProject(null);
    reset();
  };

  return {
    project, tree, files, ignoredCount, stats, options, progress, result, error,
    selectedFiles, selectedBytes,
    isSelected, isSelectable, setSelected, selectAll, setOptions,
    loadDesktop, loadFromHandle, loadFromFiles, loadFromEntries, generate, dismissError: () => setError(null), clearProject,
  };
}
