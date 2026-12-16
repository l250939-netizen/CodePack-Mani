"use client";

import { useEffect, useRef } from "react";

type Bindings = Record<string, (() => void) | undefined>;

/**
 * Global keyboard shortcuts. Keys look like "o", "mod+enter", "mod+shift+c".
 * Plain (no modifier) keys are ignored while typing in a field.
 * A binding set to `undefined` is inactive and the browser default is left alone.
 */
export function useShortcuts(bindings: Bindings) {
  const ref = useRef(bindings);
  useEffect(() => {
    ref.current = bindings;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.altKey) return;
      const combo = [mod && "mod", e.shiftKey && "shift", e.key.toLowerCase()].filter(Boolean).join("+");
      const handler = ref.current[combo];
      if (!handler) return;

      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (!mod && typing) return;

      e.preventDefault();
      handler();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
