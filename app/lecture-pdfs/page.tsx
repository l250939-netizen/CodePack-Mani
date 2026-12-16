"use client";

import { useEffect, useRef, useState } from "react";
import { downloadBlob } from "@/lib/export-actions";
import type { LectureReply, LectureResult } from "@/workers/lecture-pdf.worker";

const MAX_BYTES = 100 * 1024 * 1024;
const PREVIEW_LENGTH = 100_000;

export default function LecturePdfs() {
  const worker = useRef<Worker | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [codeExport, setCodeExport] = useState<File | null>(null);
  const [cleanMargins, setCleanMargins] = useState(true);
  const [compact, setCompact] = useState(false);
  const [pageRange, setPageRange] = useState("");
  const [keyword, setKeyword] = useState("");
  const [progress, setProgress] = useState<{ page: number; total: number; ocrPage?: number } | null>(null);
  const [result, setResult] = useState<LectureResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => () => worker.current?.terminate(), []);

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  }

  function convert() {
    if (!file || worker.current) return;
    setError("");
    setResult(null);
    try {
      const current = new Worker(new URL("../../workers/lecture-pdf.worker.ts", import.meta.url), { type: "module" });
      worker.current = current;
      setProgress({ page: 0, total: 0 });
      current.onmessage = ({ data }: MessageEvent<LectureReply>) => {
        if (worker.current !== current) return;
        if ("progress" in data) {
          setProgress(data.progress);
          return;
        }
        stop();
        if ("result" in data) setResult(data.result);
        else setError(data.error);
      };
      current.onerror = current.onmessageerror = () => {
        if (worker.current !== current) return;
        stop();
        setError("The PDF worker stopped. Try a smaller PDF or reopen CodePack.");
      };
      current.postMessage({ file, cleanMargins, compact, pageRange, keyword });
    } catch {
      stop();
      setError("Could not start the PDF worker. Reopen CodePack and try again.");
    }
  }

  function download() {
    if (!result?.before) return;
    const original = codeExport?.name.match(/^(.*)\.(txt|md)$/i);
    const name = original ? original[1] + "-with-lectures." + original[2] : result.name.replace(/\.pdf$/i, "") + "-lecture.md";
    const parts = codeExport ? [codeExport, "\n\n# Lecture documents\n\n", result.markdown] : [result.markdown];
    downloadBlob(name, new Blob(parts, { type: "text/plain;charset=utf-8" }));
  }

  const busy = progress !== null;
  const savings = result?.before ? Math.round(100 * (result.before - result.after) / result.before) : 0;
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Lecture PDFs</h1>
        <p className="mt-2 text-sm text-ink-dim">Convert lectures to page-labeled Markdown. Pages without selectable text use local English OCR.</p>
        <p className="mt-3 rounded-md border border-line bg-panel px-3 py-2 text-sm text-ink-dim">
          <strong className="text-ink">Beta.</strong> Check extracted text against the original PDF, especially formulas, tables, and text from scans.
        </p>
      </div>
      <section className="space-y-4 rounded-lg border border-line bg-panel p-4 sm:p-5">
        <label className="block text-sm font-medium">
          Lecture PDF
          <input
            type="file" accept=".pdf,application/pdf" disabled={busy}
            className="mt-2 block w-full text-sm text-ink-dim file:mr-3 file:rounded file:border file:border-line-strong file:bg-raised file:px-3 file:py-1.5 file:text-ink"
            onChange={event => {
              const selected = event.target.files?.[0];
              setResult(null);
              if (selected && (selected.size > MAX_BYTES || !/\.pdf$/i.test(selected.name))) {
                setFile(null);
                setError("Choose a PDF file up to 100 MB.");
                event.target.value = "";
                return;
              }
              setFile(selected ?? null);
              setPageRange("");
              setKeyword("");
              setError("");
            }}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Page range
            <input className="input mt-2 w-full" type="text" placeholder="All pages, or e.g. 1-3, 7" value={pageRange} disabled={busy}
              onChange={event => { setPageRange(event.target.value); setResult(null); setError(""); }} />
          </label>
          <label className="block text-sm font-medium">
            Keyword or phrase
            <input className="input mt-2 w-full" type="search" placeholder="All text when blank" value={keyword} disabled={busy}
              onChange={event => { setKeyword(event.target.value); setResult(null); setError(""); }} />
            <span className="mt-1 block text-xs text-ink-dim">Includes matching text and two nearby lines on each side.</span>
          </label>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="check mt-0.5" checked={compact} disabled={busy} onChange={event => {
            setCompact(event.target.checked);
            setResult(null);
          }} />
          <span>
            Compact mode
            <span className="block text-xs text-ink-dim">Uses the smallest measured format, with references for repeated text.</span>
          </span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="check" checked={cleanMargins} disabled={busy} onChange={event => {
            setCleanMargins(event.target.checked);
            setResult(null);
          }} />
          Remove repeated headers and footers
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" disabled={!file || busy} onClick={convert}>Convert PDF</button>
          {busy && <button type="button" className="btn btn-ghost" onClick={stop}>Cancel</button>}
        </div>
        {progress && (
          <div className="space-y-1.5">
            <p role="status" className="text-sm text-ink-dim">
              {progress.ocrPage ? "Recognizing text on page " + progress.ocrPage + "…" :
                progress.total ? progress.page + " / " + progress.total + " pages processed" : "Opening PDF…"}
            </p>
            <progress aria-label="PDF conversion progress" className="block w-full accent-accent" max={progress.total || 1}
              value={progress.total ? progress.page : undefined} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </section>
      {result && (
        <section className="min-w-0 space-y-4 rounded-lg border border-line bg-panel p-4 sm:p-5">
          <div>
            <h2 className="break-all font-medium">{result.name}</h2>
            {result.before > 0 && (
              <p className="mt-1 text-sm text-ink-dim">
                {result.pages} {result.pages === 1 ? "page" : "pages"} included · {result.before.toLocaleString()} selected text tokens → {result.after.toLocaleString()} Markdown tokens
                {savings > 0 ? ` · ${savings}% fewer` : savings < 0 ? ` · ${-savings}% more` : ""}
              </p>
            )}
            {compact && result.before > 0 && result.after >= result.before && (
              <p className="mt-1 text-xs text-ink-dim">This PDF had too little removable repetition for a net token reduction.</p>
            )}
          </div>
          {result.ocrPages.length > 0 && (
            <p className="text-sm text-ink-dim">OCR recovered text on {result.ocrPages.length} page(s).</p>
          )}
          {result.unreadable.length > 0 && (
            <p role="status" className="text-sm text-warn">
              {result.before === 0
                ? "No text could be extracted or recognized on the selected pages."
                : "No readable text on " + result.unreadable.length + " page(s). Their positions are marked in the output."}
            </p>
          )}
          {result.before > 0 && (
            <>
              <pre tabIndex={0} aria-label="Markdown preview" className="max-h-80 overflow-auto rounded border border-line bg-canvas p-3 font-mono text-xs leading-5 text-ink-dim">
                {result.markdown.slice(0, PREVIEW_LENGTH)}
                {result.markdown.length > PREVIEW_LENGTH && "\n… Preview truncated"}
              </pre>
              <label className="block text-sm font-medium">
                Append to an existing CodePack export (optional)
                <input ref={codeInput} type="file" accept=".txt,.md" onChange={event => setCodeExport(event.target.files?.[0] ?? null)}
                  className="mt-2 block w-full text-sm text-ink-dim file:mr-3 file:rounded file:border file:border-line-strong file:bg-raised file:px-3 file:py-1.5 file:text-ink" />
                {codeExport && <span className="mt-1 block break-all text-xs text-ink-dim">{codeExport.name}</span>}
              </label>
              {codeExport && <button type="button" className="btn btn-ghost" onClick={() => {
                if (codeInput.current) codeInput.current.value = "";
                setCodeExport(null);
              }}>Remove code export</button>}
              <button type="button" className="btn btn-primary" onClick={download}>
                {codeExport ? "Download combined export" : "Download Markdown"}
              </button>
            </>
          )}
        </section>
      )}
    </main>
  );
}
