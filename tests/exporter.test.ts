import { describe, expect, it } from "vitest";
import { generateDocument } from "../core/exporter";
import type { ScannedFile } from "../types";

const make = (path: string, content: string | Uint8Array): ScannedFile => {
  const file = new File([content as BlobPart], path.split("/").pop()!);
  return { path, name: file.name, size: file.size, file };
};

describe("generateDocument", () => {
  const files = [make("src/b.ts", "export const b = 1;\r\n"), make("README.md", "# Hi\n")];

  it("produces markdown with tree and fenced files", async () => {
    const r = await generateDocument("proj", files, { format: "markdown" });
    expect(r.filename).toBe("proj-codepack.md");
    expect(r.content).toContain("# PROJECT: proj");
    expect(r.content).toContain("## FILE: src/b.ts\n\n```typescript\nexport const b = 1;\n```");
    expect(r.content.indexOf("src/b.ts")).toBeLessThan(r.content.indexOf("## FILE: README.md"));
  });

  it("produces plain text in the spec format", async () => {
    const r = await generateDocument("proj", files, { format: "text" });
    expect(r.content).toContain("DIRECTORY STRUCTURE\n===================");
    expect(r.content).toContain("FILE: README.md\n===============\n# Hi");
  });

  it("is deterministic regardless of input order", async () => {
    const a = await generateDocument("proj", files, { format: "markdown" });
    const b = await generateDocument("proj", [...files].reverse(), { format: "markdown" });
    expect(a.content).toBe(b.content);
  });

  it("uses a longer fence when the file contains backticks", async () => {
    const r = await generateDocument("p", [make("a.md", "```js\nx\n```")], { format: "markdown" });
    expect(r.content).toContain("````markdown\n```js\nx\n```\n````");
  });

  it("skips binary content and warns about secrets", async () => {
    const r = await generateDocument(
      "p",
      [make("img.dat", new Uint8Array([1, 0, 2])), make("cfg.ts", 'const k = "AKIAABCDEFGHIJKLMNOP";')],
      { format: "markdown" },
    );
    expect(r.skipped).toEqual([{ path: "img.dat", reason: "Binary content" }]);
    expect(r.warnings[0]?.path).toBe("cfg.ts");
    expect(r.content).not.toContain("img.dat");
  });
});
