import { describe, expect, it } from "vitest";
import { streamDocument, type StreamFile } from "../core/exporter/stream";
import { repositoryIgnore } from "../core/filtering/repository-ignore";
import { generateDocument } from "../core/exporter";

function source(path: string, contents: string | Uint8Array, size = 3): StreamFile {
  const bytes = typeof contents === "string" ? new TextEncoder().encode(contents) : contents;
  return {
    path, name: path.split("/").at(-1)!,
    async *chunks() {
      for (let start = 0; start < bytes.length; start += size) yield bytes.slice(start, start + size);
    },
  };
}

describe("streaming exports", () => {
  it("matches the original format across UTF-8, line-ending, secret, and fence boundaries", async () => {
    const contents = "\uFEFFa🙂\r\n\n\r\n\n``````\r\nconst key = 'AKIAABCDEFGHIJKLMNOP';\r\n\n";
    const file = new File([contents], "a.md");
    for (const format of ["text", "markdown"] as const) {
      const expected = await generateDocument("project", [{ path: "a.md", name: file.name, size: file.size, file }], { format });
      let exportText = "";
      const output = await streamDocument("project", [source("a.md", contents)], format, async (chunk) => { exportText += chunk; });
      expect(exportText).toBe(expected.content);
      expect(output.warnings).toEqual(expected.warnings);
      expect(output.characters).toBe(expected.characters);
    }
  });

  it("skips late binary bytes and malformed UTF-8 before emitting the directory tree", async () => {
    const binary = new Uint8Array(8192).fill(65);
    binary[8191] = 0;
    let exportText = "";
    const output = await streamDocument("project", [source("assets/binary.dat", binary, 4096),
      source("malformed.txt", Uint8Array.of(0xc3)), source("ok.txt", "")], "text", async (chunk) => {
      exportText += chunk;
    });
    expect(output.fileCount).toBe(1);
    expect(output.skipped.map(({ path }) => path)).toEqual(["assets/binary.dat", "malformed.txt"]);
    expect(exportText).toContain("FILE: ok.txt");
    expect(exportText).not.toMatch(/assets|binary\.dat|malformed\.txt/);
  });

  it("rejects a selection with no readable text before writing a document", async () => {
    let writes = 0;
    await expect(streamDocument("project", [source("binary.dat", Uint8Array.of(0))], "text",
      async () => { writes++; })).rejects.toThrow("No readable UTF-8 files selected");
    expect(writes).toBe(0);
  });

  it("keeps newline-containing paths on one row", async () => {
    let output = "";
    await streamDocument("first\nsecond", [source("src/hello\nworld.ts", "content")], "markdown",
      async (chunk) => { output += chunk; });
    expect(output).toContain("# PROJECT: first\\nsecond");
    expect(output).toContain("└── hello\\nworld.ts");
    expect(output).toContain("## FILE: src/hello\\nworld.ts");
  });

  it("applies nested repository rules and respects directories excluded by an ancestor", () => {
    const rules = repositoryIgnore();
    rules.add("", "*.tmp\ncache/\n");
    rules.add("src", "!keep.tmp\n/generated/\n");
    rules.add("cache", "!keep.tmp\n");
    expect(rules.matches("src/keep.tmp")).toBe(false);
    expect(rules.matches("src/other.tmp")).toBe(true);
    expect(rules.matches("src/generated/code.ts")).toBe(true);
    expect(rules.matches("cache/keep.tmp")).toBe(true);
    expect(rules.matches("generated/code.ts")).toBe(false);
  });
});
