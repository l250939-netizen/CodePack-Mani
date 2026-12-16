import { describe, expect, it } from "vitest";
import { buildTree, flattenFiles, renderTree } from "../core/tree";

const paths = ["package.json", "src/main.js", "README.md", "src/components/Header.jsx", "src/App.jsx", "src/components/Footer.jsx"];

describe("tree ordering", () => {
  it("lists directories before files, alphabetically (case-insensitive)", () => {
    const order = flattenFiles(buildTree(paths.map((path) => ({ path })))).map((f) => f.path);
    expect(order).toEqual([
      "src/components/Footer.jsx",
      "src/components/Header.jsx",
      "src/App.jsx",
      "src/main.js",
      "package.json",
      "README.md",
    ]);
  });

  it("is independent of input order", () => {
    const a = flattenFiles(buildTree(paths.map((path) => ({ path })))).map((f) => f.path);
    const b = flattenFiles(buildTree([...paths].reverse().map((path) => ({ path })))).map((f) => f.path);
    expect(a).toEqual(b);
  });

  it("renders an ASCII tree", () => {
    const tree = renderTree("my-project", buildTree([{ path: "src/a.ts" }, { path: "README.md" }]));
    expect(tree).toBe(["my-project/", "├── src/", "│   └── a.ts", "└── README.md"].join("\n"));
  });
});
