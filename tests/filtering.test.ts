import { describe, expect, it } from "vitest";
import { classifyFile, compileIgnorePatterns } from "../core/filtering";
import type { ScannedFile } from "../types";

const make = (path: string, size = 100): ScannedFile => ({
  path,
  name: path.split("/").pop()!,
  size,
  file: new File(["x"], "x"),
});
const opts = { maxFileSizeKB: 1 };
const none = compileIgnorePatterns([]);

describe("classifyFile", () => {
  it("ignores default folders at any depth", () => {
    expect(classifyFile(make("packages/a/node_modules/x.js"), opts, none)).toBe("ignored");
  });
  it.each(["nested/BUN.LOCK", "src/app.js.map", "project/.dart_tool/cache.json"])(
    "excludes dependency and build artifacts at %s",
    (path) => expect(classifyFile(make(path), opts, none)).toBe("ignored"),
  );
  it("keeps dependency manifests available for manual inclusion", () => {
    expect(classifyFile(make("packages/app/package.json"), opts, none)).toBe("optional");
    expect(classifyFile(make("packages/app/src/main.ts"), opts, none)).toBe("ok");
  });
  it("hides Markdown inputs only when requested, independent of output format", () => {
    for (const path of ["docs/README.MD", "docs/guide.markdown", "src/page.mdx"]) {
      expect(classifyFile(make(path), opts, none)).toBe("ok");
      expect(classifyFile(make(path), { ...opts, excludeMarkdown: true }, none)).toBe("ignored");
    }
  });
  it("flags binary and oversized files", () => {
    expect(classifyFile(make("logo.png"), opts, none)).toBe("binary");
    expect(classifyFile(make("big.ts", 5000), opts, none)).toBe("too-large");
  });
  it.each(["logo.SVG", "assets/plan.drawio", "models/scene.gltf", "video/captions.vtt"])(
    "excludes text asset %s by default and allows it when the filter is off",
    (path) => {
      expect(classifyFile(make(path), opts, none)).toBe("ignored");
      expect(classifyFile(make(path), { ...opts, excludeTextAssets: false }, none)).toBe("ok");
    },
  );
  it("keeps source and configuration formats eligible", () => {
    for (const path of ["src/icon.tsx", "src/styles.css", "config.xml", "src/shader.glsl"]) {
      expect(classifyFile(make(path), opts, none)).toBe("ok");
    }
  });
  it("marks credentials as sensitive but allows env templates", () => {
    expect(classifyFile(make(".env"), opts, none)).toBe("sensitive");
    expect(classifyFile(make(".env.example"), opts, none)).toBe("ok");
  });
});

describe("compileIgnorePatterns", () => {
  const match = compileIgnorePatterns(["*.test.ts", "docs/", "/root-only.txt", "src/generated/**"]);
  it("matches basenames at any depth", () => expect(match("src/a.test.ts")).toBe(true));
  it("matches folder patterns", () => {
    expect(match("docs/guide.md")).toBe(true);
    expect(match("src/docs/guide.md")).toBe(true);
  });
  it("anchors patterns containing a slash", () => {
    expect(match("root-only.txt")).toBe(true);
    expect(match("nested/root-only.txt")).toBe(false);
    expect(match("src/generated/deep/file.ts")).toBe(true);
  });
  it("leaves other files alone", () => expect(match("src/app.ts")).toBe(false));
});
