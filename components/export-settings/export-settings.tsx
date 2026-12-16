"use client";

import { useState } from "react";
import type { ExportFormat, ExportOptions } from "@/types";
import { ChevronIcon, SlidersIcon } from "@/components/ui/icons";

interface Props {
  options: ExportOptions;
  onChange: (next: Partial<ExportOptions>) => void;
}

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: "markdown", label: "Markdown" },
  { value: "text", label: "Plain text" },
];

/** Output format toggle + collapsible filters (size limit, extra ignore patterns). */
export function ExportSettings({ options, onChange }: Props) {
  const [open, setOpen] = useState(false);
  // Keep raw text locally so blank lines typed mid-edit aren't swallowed.
  const [ignoreText, setIgnoreText] = useState(options.customIgnore.join("\n"));
  const excludeTextAssets = options.excludeTextAssets !== false;
  const activeFilters = options.customIgnore.length + Number(options.maxFileSizeKB !== 0) + Number(Boolean(options.excludeMarkdown)) + Number(excludeTextAssets);

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label="Output format" className="inline-flex rounded-md border border-line-strong bg-canvas p-0.5">
          {FORMATS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={options.format === f.value}
              onClick={() => onChange({ format: f.value })}
              className={`h-7 rounded px-3 text-[12.5px] font-medium transition-colors ${
                options.format === f.value ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-ink-dim hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="btn btn-ghost !h-[34px] !px-3"
        >
          <SlidersIcon /> Filters
          {activeFilters > 0 && (
            <span className="rounded bg-accent/15 px-1.5 font-mono text-[10.5px] text-accent">{activeFilters}</span>
          )}
          <ChevronIcon className={`size-3 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
        </button>
      </div>

      {open && (
        <div className="animate-fade-up mt-3 grid gap-4 rounded-md border border-line bg-canvas/60 p-4 sm:grid-cols-[140px_1fr]">
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              className="check"
              checked={Boolean(options.excludeMarkdown)}
              onChange={(e) => onChange({ excludeMarkdown: e.target.checked })}
            />
            Exclude Markdown files
          </label>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              className="check mt-0.5"
              checked={excludeTextAssets}
              onChange={(e) => onChange({ excludeTextAssets: e.target.checked })}
            />
            <span>
              Exclude SVGs and other text assets
              <span className="block text-xs text-ink-dim">Includes diagrams, 3D assets and subtitles.</span>
            </span>
          </label>
          <label className="block">
            <span className="label-mono">Max file size</span>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={options.maxFileSizeKB}
                onChange={(e) => onChange({ maxFileSizeKB: Math.max(0, Number(e.target.value) || 0) })}
                className="input w-20 font-mono"
              />
              <span className="font-mono text-xs text-ink-faint">KB · 0 for no limit</span>
            </div>
          </label>
          <label className="block">
            <span className="label-mono">Extra ignore patterns</span>
            <textarea
              rows={3}
              value={ignoreText}
              placeholder={"*.test.ts\ndocs/\nsrc/generated/**"}
              onChange={(e) => {
                setIgnoreText(e.target.value);
                onChange({ customIgnore: e.target.value.split("\n").map((l) => l.trim()).filter(Boolean) });
              }}
              className="input mt-1.5 w-full resize-y font-mono"
            />
            <span className="mt-1 block text-xs text-ink-faint">One per line, gitignore-style.</span>
          </label>
        </div>
      )}
    </div>
  );
}
