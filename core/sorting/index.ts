/**
 * Deterministic ordering.
 *
 * We deliberately avoid `localeCompare`: its result depends on the user's locale and
 * ICU version, which would make the same project export differently on different
 * machines. Plain UTF-16 code-unit comparison is identical everywhere.
 */

export function compareNames(a: string, b: string): number {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la < lb) return -1;
  if (la > lb) return 1;
  // Tie-break on the original casing so "A.ts" vs "a.ts" never compares equal.
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Directories first, then files; each group alphabetical. */
export function compareEntries(
  a: { name: string; kind: "directory" | "file" },
  b: { name: string; kind: "directory" | "file" },
): number {
  if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
  return compareNames(a.name, b.name);
}
