import type { LecturePage } from "./format";

export function parsePageRange(value: string, total: number): number[] {
  if (!value.trim()) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>();
  for (const part of value.split(",")) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    const start = Number(match?.[1]);
    const end = Number(match?.[2] ?? start);
    if (!match || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start || end > total) {
      throw new Error("Enter page numbers or ranges within 1–" + total + ", such as 1–3, 7.");
    }
    for (let page = start; page <= end; page++) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}

export function selectPassages(page: LecturePage, term: string): LecturePage | null {
  const query = term.trim().toLowerCase();
  if (!query) return page;
  const selected = new Set<number>();
  for (const [index, line] of page.lines.entries()) {
    if (!line.toLowerCase().includes(query)) continue;
    for (let nearby = Math.max(0, index - 2); nearby <= Math.min(index + 2, page.lines.length - 1); nearby++) selected.add(nearby);
  }
  if (!selected.size) return null;
  const lines: string[] = [];
  for (const [index, line] of page.lines.entries()) {
    if (!selected.has(index)) continue;
    if (index > 0 && !selected.has(index - 1)) lines.push("…");
    lines.push(line);
  }
  if (!selected.has(page.lines.length - 1)) lines.push("…");
  return { lines, top: [], bottom: [] };
}
