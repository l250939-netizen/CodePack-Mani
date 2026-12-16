import type { Progress } from "@/types";
import { FilesIcon, FolderIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";
import { ProgressIndicator } from "@/components/progress-indicator/progress-indicator";

interface Props {
  dragging: boolean;
  progress: Progress | null;
  onOpenFolder: () => void;
  onOpenFiles: () => void;
}

/** Illustrative sample of the document structure CodePack produces. */
const SAMPLE = [
  "my-project/",
  "├── src/",
  "│   ├── components/",
  "│   │   ├── Header.jsx",
  "│   │   └── Footer.jsx",
  "│   ├── App.jsx",
  "│   └── main.js",
  "├── package.json",
  "└── README.md",
];

function Corner({ className }: { className: string }) {
  return <span aria-hidden className={`absolute size-3 border-current transition-colors ${className}`} />;
}

export function Dropzone({ dragging, progress, onOpenFolder, onOpenFiles }: Props) {
  const active = dragging;
  return (
    <div
      className={`relative overflow-hidden rounded-lg border transition-colors duration-200 ${
        active ? "border-accent bg-accent/[0.04] text-accent" : "border-line-strong bg-panel text-ink-faint"
      }`}
    >
      <Corner className="top-2 left-2 border-t border-l" />
      <Corner className="top-2 right-2 border-t border-r" />
      <Corner className="bottom-2 left-2 border-b border-l" />
      <Corner className="right-2 bottom-2 border-r border-b" />

      <div className="grid text-ink md:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col justify-center gap-6 p-7 sm:p-10">
          <div>
            <p className={`label-mono ${active ? "!text-accent" : ""}`}>{active ? "Drop detected" : "Input"}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-[26px]">
              {progress ? "Reading your project…" : active ? "Release to pack it" : "Drop your project folder"}
            </h2>
            <p className="mt-1.5 text-sm text-ink-dim">
              {progress
                ? "Building the structure map."
                : "Drag a folder anywhere on this page, or choose one from disk."}
            </p>
          </div>

          {progress ? (
            <ProgressIndicator progress={progress} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={onOpenFolder} className="btn btn-primary">
                  <FolderIcon /> Select folder <Kbd keys={["O"]} />
                </button>
                <button type="button" onClick={onOpenFiles} className="btn btn-ghost">
                  <FilesIcon /> Select files
                </button>
              </div>
              <p className="font-mono text-[11.5px] leading-relaxed text-ink-faint">
                node_modules, .git, dist and build are skipped automatically.
                <br />
                Binary files are detected. Secrets are flagged.
              </p>
            </>
          )}
        </div>

        <div className="hidden border-l border-line bg-canvas/50 p-7 md:block" aria-hidden>
          <div className="mb-4 flex items-center justify-between">
            <span className="label-mono">Example output</span>
            <span className="font-mono text-[10.5px] text-ink-faint">.md · .txt</span>
          </div>
          <pre className="font-mono text-[12.5px] leading-[1.7] text-ink-dim">
            {SAMPLE.map((line, i) => (
              <div key={line} className="animate-fade-up" style={{ animationDelay: `${150 + i * 55}ms` }}>
                {line}
              </div>
            ))}
          </pre>
          <div className="mt-5 flex items-center gap-4 border-t border-line pt-4 font-mono text-[11px] text-ink-faint">
            <span>6 files</span>
            <span>·</span>
            <span>~2.4K tokens</span>
          </div>
        </div>
      </div>
    </div>
  );
}
