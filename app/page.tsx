"use client";

import { useState } from "react";
import { useDesktop } from "@/lib/desktop";
import { estimateTokens } from "@/core";
import { useCodePack } from "@/hooks/use-codepack";
import { useFolderPicker } from "@/hooks/use-folder-picker";
import { useShortcuts } from "@/hooks/use-shortcuts";
import { useWindowDrop } from "@/hooks/use-window-drop";
import { copyText, downloadBlob } from "@/lib/export-actions";
import { formatNumber, formatTokens } from "@/lib/format";
import { DocumentPreview } from "@/components/document-preview/document-preview";
import { StructurePreview } from "@/components/document-preview/structure-preview";
import { ExportSettings } from "@/components/export-settings/export-settings";
import { FileExplorer } from "@/components/file-explorer/file-explorer";
import { Dropzone } from "@/components/folder-picker/dropzone";
import { ProgressIndicator } from "@/components/progress-indicator/progress-indicator";
import { ProjectStats } from "@/components/project-stats/project-stats";
import { AlertIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";
import { Toast, useToast } from "@/components/ui/toast";

export default function Home() {
  const desktopToken = useDesktop();
  const cp = useCodePack(desktopToken);
  const localProject = !!cp.project?.desktopId;
  const { toast, push } = useToast();
  const [copied, setCopied] = useState(false);
  const busy = cp.progress !== null;

  const picker = useFolderPicker({ onHandle: cp.loadFromHandle, onFiles: cp.loadFromFiles });

  const openFolder = desktopToken ? cp.loadDesktop : picker.openFolder;
  const dragging = useWindowDrop((data) => {
    // Entries must be read synchronously inside the drop event.
    const entries = Array.from(data.items)
      .map((item) => item.webkitGetAsEntry())
      .filter((e): e is FileSystemEntry => e !== null);
    if (entries.length > 0) cp.loadFromEntries(entries);
    else if (data.files.length > 0) cp.loadFromFiles(data.files);
  }, !busy);

  const generate = async () => {
    if (busy || cp.selectedFiles.length === 0) return;
    const result = await cp.generate();
    if (result) push("success", `Packed ${formatNumber(result.fileCount)} files · ~${formatTokens(result.estimatedTokens)} tokens`);
  };

  const copy = async () => {
    if (!cp.result?.blob) return;
    if (await copyText(cp.result.blob)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      push("success", "Copied to clipboard");
    } else {
      push("error", "Clipboard unavailable. Use Download instead.");
    }
  };

  const download = async () => {
    if (busy || !cp.selectedFiles.length) return;
    try {
      if (cp.result?.blob && !localProject) {
        downloadBlob(cp.result.filename, cp.result.blob);
        return;
      }
      const direct = localProject || typeof window.showSaveFilePicker === "function";
      const output = await cp.generate(direct);
      if (output && !output.blob) push("success", "Saved to disk");
      if (output?.blob) downloadBlob(output.filename, output.blob);
    } catch (error) {
      push("error", error instanceof Error ? error.message : "Download failed.");
    }
  };
  useShortcuts({
    o: busy ? undefined : openFolder,
    "mod+enter": busy || cp.selectedFiles.length === 0 ? undefined : generate,
    "mod+shift+c": cp.result?.blob && cp.result.blob.size <= 2 * 1024 * 1024 ? copy : undefined,
    "mod+s": busy || !cp.selectedFiles.length ? undefined : download,
  });

  const errorBanner = cp.error && (
    <div role="alert" className="flex items-start gap-2.5 border-l-2 border-danger bg-danger/[0.06] py-2.5 pr-3 pl-3 text-[13px]">
      <AlertIcon className="mt-0.5 shrink-0 text-danger" />
      <p className="flex-1 text-ink-dim">{cp.error}</p>
      <button type="button" onClick={cp.dismissError} className="text-xs text-ink-faint hover:text-ink">
        Dismiss
      </button>
    </div>
  );

  const generateButton = (extra = "") => (
    <button
      type="button"
      onClick={generate}
      disabled={busy || cp.selectedFiles.length === 0}
      className={`btn btn-primary ${extra}`}
    >
      {cp.progress?.phase === "generating" ? "Generating…" : "Generate document"} <Kbd keys={["mod", "↵"]} />
    </button>
  );

  const saveButton = (
    <button type="button" onClick={download} disabled={busy || !cp.selectedFiles.length} className="btn btn-primary">
      {cp.result?.blob && !localProject ? "Download" : "Save document"}
    </button>
  );

  /* Empty state */
  if (!cp.project) {
    return (
      <>
        <div className="relative overflow-hidden px-4 pb-20 sm:px-6">
          <div aria-hidden className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-[560px]" />
          <div className="relative mx-auto max-w-[77rem] pt-8 sm:pt-12">
            <div className="space-y-4">
              <Dropzone
                dragging={dragging}
                progress={cp.progress}
                onOpenFolder={openFolder}
                onOpenFiles={picker.openFiles}
              />
              {errorBanner}
            </div>
          </div>
        </div>
        {picker.inputs}
        <Toast toast={toast} />
      </>
    );
  }

  /* ---------- Workspace ---------- */
  const { project, stats } = cp;
  const excluded = cp.ignoredCount + cp.files.length - cp.selectedFiles.length;
  const tokens = cp.result?.estimatedTokens ?? estimateTokens(cp.selectedBytes);

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:pb-8">
        {cp.progress?.phase === "scanning" && (
          <div className="mb-4 rounded-md border border-line bg-panel p-4">
            <ProgressIndicator progress={cp.progress} />
          </div>
        )}

        <div className="animate-fade-up overflow-hidden rounded-lg border border-line bg-panel">
          <ProjectStats
            rootName={project.rootName}
            fileCount={cp.files.length}
            selectedCount={cp.selectedFiles.length}
            folderCount={stats.folders}
            excludedCount={excluded}
            breakdown={{
              binary: stats.binary,
              tooLarge: stats.tooLarge,
              sensitive: stats.sensitive,
              ignored: cp.ignoredCount,
              skippedDirs: project.skippedDirs,
            }}
            tokens={tokens}
            onReplace={openFolder}
            onClear={cp.clearProject}
          />

          <div className="grid lg:h-[calc(100dvh-17.5rem)] lg:min-h-[460px] lg:grid-cols-[minmax(300px,380px)_1fr]">
            {/* Explorer */}
            <aside className="flex min-h-0 flex-col border-b border-line lg:border-r lg:border-b-0">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="label-mono">Structure</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => cp.selectAll(true)} className="rounded px-2 py-1 font-mono text-[11px] text-ink-dim transition-colors hover:bg-hover hover:text-ink">
                    all
                  </button>
                  <button type="button" onClick={() => cp.selectAll(false)} className="rounded px-2 py-1 font-mono text-[11px] text-ink-dim transition-colors hover:bg-hover hover:text-ink">
                    none
                  </button>
                </div>
              </div>
              <div className="max-h-[50dvh] flex-1 overflow-y-auto lg:max-h-none">
                {cp.tree.length > 0 ? (
                  <FileExplorer
                    tree={cp.tree}
                    isSelected={cp.isSelected}
                    isSelectable={cp.isSelectable}
                    onToggle={cp.setSelected}
                  />
                ) : (
                  <div className="p-8 text-center">
                    <p className="font-mono text-sm text-ink-dim">No eligible files</p>
                    <p className="mt-1 text-xs text-ink-faint">Check your filters or choose another folder.</p>
                  </div>
                )}
              </div>
            </aside>

            {/* Output */}
            <section className="flex min-h-0 flex-col">
              <div className="space-y-3 border-b border-line p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <ExportSettings options={cp.options} onChange={cp.setOptions} />
                  <div className="hidden flex-wrap gap-2 lg:flex">{generateButton()}{saveButton}</div>
                </div>
                {cp.progress?.phase === "generating" && <ProgressIndicator progress={cp.progress} />}
                <p className="text-xs text-ink-dim">{localProject ? "Save document streams to disk using the Windows app." : "Save document streams to disk in supported desktop browsers. For larger exports on other browsers, use the local app."}</p>
                {errorBanner}
              </div>
              {cp.result ? (
                <DocumentPreview result={cp.result} copied={copied} onCopy={copy} onDownload={download} busy={busy} localProject={localProject} />
              ) : (
                <StructurePreview rootName={project.rootName} tree={cp.tree} isSelected={cp.isSelected} selectedCount={cp.selectedFiles.length} />
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Mobile / tablet action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center gap-2 border-t border-line bg-canvas/90 p-3 backdrop-blur-md lg:hidden">
        <p className="flex-1 font-mono text-xs text-ink-dim">
          {formatNumber(cp.selectedFiles.length)} files · ~{formatTokens(tokens)} tokens
        </p>
        {!cp.result && (
          <button type="button" onClick={generate} disabled={busy || !cp.selectedFiles.length} className="btn btn-ghost">
            Preview
          </button>
        )}
        {saveButton}
      </div>

      {picker.inputs}
      <Toast toast={toast} />
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-lg border border-dashed border-accent bg-canvas/85 backdrop-blur-sm">
          <p className="font-mono text-sm text-accent">Drop to replace the current project</p>
        </div>
      )}
    </>
  );
}
