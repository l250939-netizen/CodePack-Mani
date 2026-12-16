import { FolderIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";
import { formatNumber, formatTokens } from "@/lib/format";

interface Props {
  rootName: string;
  fileCount: number;
  selectedCount: number;
  folderCount: number;
  excludedCount: number;
  breakdown: { binary: number; tooLarge: number; sensitive: number; ignored: number; skippedDirs: number };
  tokens: number;
  onReplace: () => void;
  onClear: () => void;
}

/** Common model context windows, used to show how much room the selection takes. */
const WINDOWS = [
  { label: "32K", size: 32_000 },
  { label: "128K", size: 128_000 },
  { label: "200K", size: 200_000 },
  { label: "1M", size: 1_000_000 },
];

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-[72px]">
      <p className="label-mono">{label}</p>
      <p className="mt-1 font-mono text-xl text-ink tabular-nums">
        {value}
        {sub && <span className="ml-1 text-xs text-ink-faint">{sub}</span>}
      </p>
    </div>
  );
}

export function ProjectStats(p: Props) {
  const target = WINDOWS.find((w) => p.tokens <= w.size) ?? WINDOWS[WINDOWS.length - 1]!;
  const over = p.tokens > WINDOWS[WINDOWS.length - 1]!.size;
  const pct = Math.min(100, (p.tokens / target.size) * 100);

  const parts = [
    ["binary", p.breakdown.binary],
    ["over limit", p.breakdown.tooLarge],
    ["sensitive", p.breakdown.sensitive],
    ["ignored", p.breakdown.ignored],
    ["skipped folders", p.breakdown.skippedDirs],
  ].filter(([, n]) => (n as number) > 0);

  return (
    <div className="border-b border-line px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <FolderIcon className="shrink-0 text-accent" />
          <h1 className="truncate font-mono text-[15px] font-medium">{p.rootName}/</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={p.onReplace} className="btn btn-ghost !h-8">
            Replace <Kbd keys={["O"]} />
          </button>
          <button type="button" onClick={p.onClear} className="btn btn-ghost !h-8">
            Clear
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="flex flex-wrap gap-x-9 gap-y-4">
          <Metric label="Selected" value={formatNumber(p.selectedCount)} sub={`/ ${formatNumber(p.fileCount)}`} />
          <Metric label="Folders" value={formatNumber(p.folderCount)} />
          <Metric label="Excluded" value={formatNumber(p.excludedCount)} />
          <Metric label="Context" value={`~${formatTokens(p.tokens)}`} sub="tokens" />
        </div>

        <div className="w-full min-w-[260px] max-w-sm flex-1 sm:w-auto">
          <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
            <span className="text-ink-faint">{over ? "Exceeds 1M" : `${Math.round(pct)}% of ${target.label}`}</span>
            <span className="flex gap-1.5">
              {WINDOWS.map((w) => (
                <span
                  key={w.label}
                  className={`rounded border px-1.5 py-px transition-colors ${
                    p.tokens <= w.size ? "border-line-strong text-ink-dim" : "border-transparent text-ink-faint/60"
                  }`}
                >
                  {w.label}
                </span>
              ))}
            </span>
          </div>
          <div
            role="meter"
            aria-label="Estimated context size"
            aria-valuemin={0}
            aria-valuemax={target.size}
            aria-valuenow={Math.min(p.tokens, target.size)}
            className="h-[3px] overflow-hidden rounded-full bg-line"
          >
            <div
              className={`h-full rounded-full transition-[width,background-color] duration-300 ${
                pct > 90 ? "bg-warn" : "bg-accent"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {parts.length > 0 && (
        <p className="mt-4 font-mono text-[11px] text-ink-faint">
          {parts.map(([k, n], i) => (
            <span key={k as string}>
              {i > 0 && <span className="mx-2 text-line-strong">/</span>}
              {formatNumber(n as number)} {k}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
