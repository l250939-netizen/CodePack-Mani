import type { BrowserExport } from "@/core/exporter/stream";
import { formatNumber, formatTokens } from "@/lib/format";
import { AlertIcon, CheckIcon, CopyIcon, DownloadIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";

const PREVIEW_LIMIT = 100_000; // rendering megabytes of text in a <pre> freezes the tab

interface Props {
  result: BrowserExport;
  busy: boolean;
  localProject: boolean;
  copied: boolean;
  onCopy: () => void;
  onDownload: () => void;
}

export function DocumentPreview({ result, copied, onCopy, onDownload, busy, localProject }: Props) {
  const truncated = result.characters > PREVIEW_LIMIT;

  return (
    <div className="animate-fade-up flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-mono text-[13px]">{result.filename}</p>
          <p className="font-mono text-[11px] text-ink-faint">
            {formatNumber(result.fileCount)} files · {formatNumber(result.characters)} chars · ~
            {formatTokens(result.estimatedTokens)} tokens
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onCopy} disabled={busy || !result.blob || result.blob.size > 2 * 1024 * 1024} className="btn btn-ghost !h-8">
            {copied ? <CheckIcon className="text-ok" /> : <CopyIcon />}
            {copied ? "Copied" : "Copy"} <Kbd keys={["mod", "⇧", "C"]} />
          </button>
          <button type="button" onClick={onDownload} disabled={busy} className="btn btn-primary !h-8">
            <DownloadIcon /> {result.blob && !localProject ? "Download" : "Save to disk"} <Kbd keys={["mod", "S"]} />
          </button>
        </div>
      </div>

      {(result.warnings.length > 0 || result.skipped.length > 0) && (
        <div className="space-y-2 border-b border-line px-4 py-3 text-[13px]">
          {result.warnings.length > 0 && (
            <div role="alert" className="border-l-2 border-warn bg-warn/[0.06] py-2 pr-3 pl-3">
              <p className="flex items-center gap-1.5 font-medium text-warn">
                <AlertIcon className="size-3.5" /> Possible secrets in {result.warnings.length} file(s). Review before sharing.
              </p>
              <ul className="mt-1 space-y-0.5 font-mono text-xs text-ink-dim">
                {result.warnings.slice(0, 25).map((w) => (
                  <li key={w.path}>
                    {w.path} <span className="text-ink-faint">· {w.findings.join(", ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.skipped.length > 0 && (
            <details className="text-ink-dim">
              <summary className="cursor-pointer font-mono text-xs text-ink-faint hover:text-ink-dim">
                {result.skipped.length} selected file(s) skipped
              </summary>
              <ul className="mt-1 space-y-0.5 font-mono text-xs">
                {result.skipped.slice(0, 25).map((s) => (
                  <li key={s.path}>
                    {s.path} <span className="text-ink-faint">· {s.reason}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <pre className="max-h-[60dvh] flex-1 lg:max-h-none overflow-auto p-4 font-mono text-[12px] leading-5 text-ink-dim">
        {result.preview}
      </pre>
      {truncated && (
        <p className="border-t border-line px-4 py-2 font-mono text-[11px] text-ink-faint">
          Preview truncated at {formatNumber(PREVIEW_LIMIT)} characters. Save or download for the full document.
        </p>
      )}
    </div>
  );
}
