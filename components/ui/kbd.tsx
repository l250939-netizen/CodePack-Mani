"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** "⌘" on Apple platforms, "Ctrl" elsewhere. Server render uses "Ctrl" to avoid hydration mismatch. */
export function useModLabel(): string {
  return useSyncExternalStore(
    noop,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "Ctrl",
  );
}

/** Keyboard hint. `keys` may contain "mod" which is replaced with the platform key. */
export function Kbd({ keys }: { keys: string[] }) {
  const mod = useModLabel();
  return (
    <span className="hidden items-center gap-1 sm:inline-flex" aria-hidden>
      {keys.map((k) => (
        <kbd key={k} className="kbd">
          {k === "mod" ? mod : k}
        </kbd>
      ))}
    </span>
  );
}
