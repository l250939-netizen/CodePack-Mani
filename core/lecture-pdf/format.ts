export interface LecturePage {
  lines: string[];
  top: string[];
  bottom: string[];
  number?: number;
}

const pageNumber = /^(?:(?:page|slide)\s+\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s*\/\s*\d+)$/i;

export function formatLecture(name: string, pages: LecturePage[], cleanMargins: boolean, compact = false,
  countTokens?: (text: string) => number) {
  const recurring = new Map<string, number>();
  for (const page of pages) {
    for (const key of new Set([...page.top.map(line => "top:" + line), ...page.bottom.map(line => "bottom:" + line)])) {
      recurring.set(key, (recurring.get(key) ?? 0) + 1);
    }
  }
  const retained = new Set<string>();
  const unreadable: number[] = [];
  const prepared = pages.map((page, index) => {
    const number = page.number ?? index + 1;
    if (!page.lines.length) unreadable.push(number);
    const lines = page.lines.filter((line, position) => {
      if (!cleanMargins) return true;
      const top = position < page.top.length;
      if (!top && position < page.lines.length - page.bottom.length) return true;
      if (pageNumber.test(line)) return false;
      const key = (top ? "top:" : "bottom:") + line;
      if ((recurring.get(key) ?? 0) < 3) return true;
      if (retained.has(key)) return false;
      retained.add(key);
      return true;
    }).map(line => line.replace(/^[•▪►◦‣]\s*/, "- "));
    const notice = page.lines.length ? "[Repeated page labels removed]" : "[No selectable text]";
    return { number, lines: lines.length ? lines : [notice] };
  });
  const title = name.replace(/[\r\n]/g, " ").replace(/[\\*_[\]<>#`]/g, "\\$&");
  const standard = () => "## " + title + "\n\n" + prepared.map(page =>
    "### Page " + page.number + "\n\n" + page.lines.join("\n")).join("\n\n") + "\n";
  if (!compact) return { markdown: standard(), unreadable };
  const short = compactDocument(title, prepared, false);
  if (!countTokens) return { markdown: short, unreadable };
  const candidates = [short, compactDocument(title, prepared, true), standard()];
  const best = candidates.map(markdown => ({ markdown, tokens: countTokens(markdown) }))
    .reduce((current, candidate) => candidate.tokens < current.tokens ? candidate : current);
  return { markdown: best.markdown, unreadable };
}

function compactDocument(title: string, pages: { number: number; lines: string[] }[], blocks: boolean) {
  const knownPages = new Map<string, number>();
  const sections = pages.map(({ number, lines }) => {
    const key = lines.join("\n");
    const duplicate = key.length >= 32 ? knownPages.get(key) : undefined;
    if (duplicate === undefined && key.length >= 32) knownPages.set(key, number);
    return { number, duplicate, lines: duplicate === undefined ? [...lines] : [] };
  });
  if (blocks) deduplicateBlocks(sections);
  const output: string[] = [];
  for (let index = 0; index < sections.length; index++) {
    const page = sections[index]!;
    if (page.duplicate === undefined) {
      const joiner = page.lines[0]?.startsWith("[") && page.lines.length === 1 ? " " : "\n";
      output.push("p" + page.number + joiner + compactLines(page.lines));
      continue;
    }
    let end = page.number;
    while (sections[index + 1]?.number === end + 1 && sections[index + 1]?.duplicate === page.duplicate) {
      index++;
      end++;
    }
    output.push("p" + page.number + (end > page.number ? "-" + end : "") + " = p" + page.duplicate);
  }
  return "# " + title + "\n" + output.join("\n") + "\n";
}

function deduplicateBlocks(pages: { lines: string[] }[]) {
  const known = new Map<string, { lines: string[]; index: number; label?: string }>();
  let nextLabel = 1;
  for (const { lines } of pages) {
    // Nonoverlapping pairs keep both endpoints of a reference unambiguous.
    for (let index = 0; index + 1 < lines.length; index += 2) {
      const key = lines[index] + "\n" + lines[index + 1];
      if (key.length < 60 || key.includes("…")) continue;
      const original = known.get(key);
      if (!original) {
        known.set(key, { lines, index });
        continue;
      }
      if (original.lines === lines) continue;
      if (!original.label) {
        original.label = "b" + nextLabel++;
        original.lines[original.index] = "[" + original.label + " begins]\n" + original.lines[original.index];
        original.lines[original.index + 1] += "\n[" + original.label + " ends]";
      }
      lines[index] = "[Repeat " + original.label + "]";
      lines[index + 1] = "";
    }
    // Keep indices stable until every earlier definition has been annotated.
  }
  for (const page of pages) page.lines = page.lines.filter(Boolean);
}

// Join only apparent prose wraps. Keep code, lists, tables, and symbolic lines separate.
function compactLines(lines: string[]) {
  const result: string[] = [];
  const prose = /^\p{L}[\p{L}\p{M} ,’'“”"():.!?–-]*$/u;
  for (const [index, line] of lines.entries()) {
    const previous = lines[index - 1];
    if (previous && previous.length >= 35 && /\p{L}[,)]?$/u.test(previous) &&
        /^\p{Ll}/u.test(line) && prose.test(previous) && prose.test(line)) {
      result[result.length - 1] += " " + line;
    } else {
      result.push(line);
    }
  }
  return result.join("\n");
}
