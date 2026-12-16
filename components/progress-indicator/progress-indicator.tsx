import type { Progress } from "@/types";
import { formatNumber } from "@/lib/format";

export function ProgressIndicator({ progress }: { progress: Progress }) {
  const known = progress.total > 0;
  const pct = known ? Math.round((progress.done / progress.total) * 100) : 0;
  const scanning = progress.phase === "scanning";

  return (
    <div role="status" aria-live="polite" className="space-y-2.5">
      <div className="flex items-baseline justify-between font-mono text-xs">
        <span className="tracking-[0.12em] text-accent uppercase">{scanning ? "Scanning" : "Generating"}</span>
        <span className="text-ink-dim tabular-nums">
          {known
            ? `${formatNumber(progress.done)} / ${formatNumber(progress.total)} · ${pct}%`
            : `${formatNumber(progress.done)} files found`}
        </span>
      </div>
      <div className="relative h-[3px] overflow-hidden rounded-full bg-line">
        {known ? (
          <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
        ) : (
          <div className="animate-slide absolute inset-y-0 w-1/3 rounded-full bg-accent" />
        )}
      </div>
      <p className="text-xs text-ink-faint">
        {scanning
          ? "Walking the folder tree. Nothing leaves your browser."
          : "Reading files in a stable order and assembling the document."}
      </p>
    </div>
  );
}
