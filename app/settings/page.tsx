import { DEFAULT_IGNORED_DIRS, DEFAULT_IGNORED_FILES } from "@/core";

export const metadata = { title: "Settings · CodePack" };

function Chips({ items, suffix = "" }: { items: readonly string[]; suffix?: string }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <code key={i} className="rounded border border-line-strong bg-canvas px-2 py-0.5 font-mono text-xs text-ink-dim">
          {i}
          {suffix}
        </code>
      ))}
    </p>
  );
}

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="label-mono">Settings</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Defaults &amp; privacy</h1>
      <p className="mt-3 text-ink-dim">
        Format, Markdown exclusion, size limit and ignore patterns are set per project in the workspace. Saved profiles and
        persistent preferences are planned for a later milestone.
      </p>

      <div className="mt-10 divide-y divide-line border-y border-line">
        <section className="space-y-3 py-6">
          <h2 className="text-sm font-medium">Folders always skipped while scanning</h2>
          <Chips items={DEFAULT_IGNORED_DIRS} suffix="/" />
        </section>
        <section className="space-y-3 py-6">
          <h2 className="text-sm font-medium">Files always skipped</h2>
          <Chips items={DEFAULT_IGNORED_FILES} />
        </section>
        <section className="space-y-2 py-6">
          <h2 className="text-sm font-medium">Privacy</h2>
          <p className="text-[13px] leading-relaxed text-ink-dim">
            Dependency manifests such as package.json are unchecked by default and can be included from the file tree.
            CodePack reads your files in the browser and builds the document locally. There is no backend,
            no account and no telemetry. Files that look like credentials (.env, private keys) are
            unchecked by default and flagged.
          </p>
        </section>
      </div>
    </div>
  );
}
