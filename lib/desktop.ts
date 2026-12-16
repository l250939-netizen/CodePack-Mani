"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { BrowserExport } from "../core/exporter/stream";
import type { ExportFormat, ScanResult } from "../types";

const storageKey = "codepack-desktop-token";
const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
function getToken() {
  if (window.location.hostname !== "127.0.0.1") return null;
  const token = new URLSearchParams(window.location.hash.slice(1)).get("desktop") ??
    sessionStorage.getItem(storageKey);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export function useDesktop() {
  const token = useSyncExternalStore(subscribe, getToken, () => null);
  useEffect(() => {
    if (!token) return;
    sessionStorage.setItem(storageKey, token);
    if (window.location.hash.startsWith("#desktop=")) {
      history.replaceState(history.state, "", location.pathname + location.search);
    }
    const refresh = () => call(token, "ping").catch(() => {});
    const interval = setInterval(refresh, 60_000);
    return () => clearInterval(interval);
  }, [token]);
  return token;
}

async function call(token: string, endpoint: string, payload?: unknown) {
  const response = await fetch("/__codepack/" + endpoint, {
    method: "POST",
    headers: { "X-CodePack-Token": token, "Content-Type": "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  }).catch(() => {
    throw new Error("The local CodePack service is unavailable. Reopen CodePack.exe and select the project again.");
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error ?? "Local CodePack service unavailable. Reopen CodePack.exe.");
  }
  return response;
}

export async function openDesktopProject(token: string): Promise<ScanResult | null> {
  return (await call(token, "open")).json();
}

export async function exportDesktop(
  token: string, payload: { id: string; paths: string[]; format: ExportFormat; save: boolean; excludeTextAssets?: boolean },
  progress: (done: number, total: number) => void,
): Promise<BrowserExport | null> {
  const response = await call(token, "export", payload);
  if (!response.headers.get("content-type")?.includes("ndjson")) return null;
  if (!response.body) throw new Error("Export returned no progress stream.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let result: BrowserExport | undefined;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.result) result = event.result as BrowserExport;
        else progress(event.done, event.total);
      }
    }
  } finally { await reader.cancel().catch(() => {}); }
  if (!result) throw new Error("Desktop export stopped before completion.");
  if (!payload.save && result.characters === result.preview.length) {
    result.blob = new Blob([result.preview], { type: "text/plain;charset=utf-8" });
  }
  return result;
}
