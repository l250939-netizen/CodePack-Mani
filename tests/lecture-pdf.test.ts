import { describe, expect, it } from "vitest";
import { encode } from "gpt-tokenizer";
import { formatLecture } from "../core/lecture-pdf/format";
import { parsePageRange, selectPassages } from "../core/lecture-pdf/selection";

describe("lecture PDF formatting", () => {
  it("selects original PDF pages and includes surrounding lines for case-insensitive matches", () => {
    expect(parsePageRange("7, 3–5, 4", 10)).toEqual([3, 4, 5, 7]);
    expect(() => parsePageRange("2-11", 10)).toThrow();
    expect(() => parsePageRange("5-2", 10)).toThrow();
    const page = { lines: ["omit", "context A", "context B", "E = mc²", "context C", "context D", "omit"],
      top: [], bottom: [] };
    const selected = selectPassages(page, "E = MC²");
    expect(selected?.lines).toEqual(["…", "context A", "context B", "E = mc²", "context C", "context D", "…"]);
    expect(selectPassages(page, "no match")).toBeNull();
    expect(formatLecture("Physics.pdf", [{ ...selected!, number: 7 }], false).markdown).toContain("### Page 7");
  });

  it("uses an exact block reference when cheaper and preserves unique material and grouped page references", () => {
    const shared = ["alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi",
      "omicron pi rho sigma tau upsilon phi chi psi omega an additional unique sequence"];
    const pages = [
      { lines: [...shared, "First closing example."], top: [], bottom: [], number: 3 },
      ...[7, 8, 9].map(number => ({ lines: [...shared, "Second closing example."], top: [], bottom: [], number })),
    ];
    const plain = formatLecture("Lecture.pdf", pages, false, true).markdown;
    const { markdown } = formatLecture("Lecture.pdf", pages, false, true, text => encode(text).length);
    expect(markdown).toContain("[Repeat b1]");
    expect(markdown).toContain("Second closing example.");
    expect(markdown).toContain("p8-9 = p7");
    expect(encode(markdown).length).toBeLessThan(encode(plain).length);
  });
  it("reduces tokens on repeated material without losing page references or unique content", () => {
    const text = [
      "The temperature of an isolated system remains constant",
      "when no energy is transferred to its surroundings.",
      "E = mc²",
      "const area = width * height;",
    ];
    const input = [
      { lines: text, top: [], bottom: [] },
      { lines: text, top: [], bottom: [] },
      { lines: ["A unique conclusion."], top: [], bottom: [] },
      { lines: [], top: [], bottom: [] },
    ];
    const { markdown, unreadable } = formatLecture("Physics.pdf", input, false, true);
    expect(markdown).toContain("constant when no energy");
    expect(markdown).toContain("E = mc²\nconst area = width * height;");
    expect(markdown).toContain("p2 = p1\np3\nA unique conclusion.\np4 [No selectable text]");
    expect(unreadable).toEqual([4]);
    expect(encode(markdown).length).toBeLessThan(encode(input.flatMap(page => page.lines).join("\n")).length);
  });
  const pages = [1, 2, 3].map(number => ({
    lines: ["Course header", "E = mc²", "Page " + number],
    top: ["Course header"],
    bottom: ["Page " + number],
  }));

  it("suppresses recurring margins while preserving repeated body text", () => {
    const { markdown } = formatLecture("Physics.pdf", pages, true);
    expect(markdown.match(/Course header/g)).toHaveLength(1);
    expect(markdown.match(/E = mc²/g)).toHaveLength(3);
    expect(markdown.match(/Page \d/g)).toHaveLength(3);
  });

  it("preserves opted-in page margins and marks pages with no extracted text", () => {
    const { markdown, unreadable } = formatLecture("one.pdf", [
      pages[0]!, { lines: [], top: [], bottom: [] },
    ], false);
    expect(unreadable).toEqual([2]);
    expect(markdown).toContain("### Page 1\n\nCourse header\nE = mc²\nPage 1");
    expect(markdown).toContain("### Page 2\n\n[No selectable text]");
  });
});
