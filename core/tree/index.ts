import { compareEntries } from "../sorting";

export interface TreeNode<T> {
  name: string;
  /** Path relative to the project root, forward slashes. */
  path: string;
  kind: "directory" | "file";
  children: TreeNode<T>[];
  /** Present on file nodes only. */
  item?: T;
}

interface DraftNode<T> {
  name: string;
  path: string;
  kind: "directory" | "file";
  children: Map<string, DraftNode<T>>;
  item?: T;
}

/** Turn a flat list of `{ path }` items into a sorted tree. */
export function buildTree<T extends { path: string }>(items: T[]): TreeNode<T>[] {
  const root: DraftNode<T> = { name: "", path: "", kind: "directory", children: new Map() };

  for (const item of items) {
    const parts = item.path.split("/").filter(Boolean);
    let current = root;
    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      let next = current.children.get(part);
      if (!next) {
        next = {
          name: part,
          path: current.path ? `${current.path}/${part}` : part,
          kind: isFile ? "file" : "directory",
          children: new Map(),
        };
        current.children.set(part, next);
      }
      if (isFile) next.item = item;
      current = next;
    });
  }

  return finalize(root).children;
}

function finalize<T>(node: DraftNode<T>): TreeNode<T> {
  const children = [...node.children.values()].map(finalize).sort(compareEntries);
  return { name: node.name, path: node.path, kind: node.kind, children, item: node.item };
}

/** Depth-first list of file items, in the same order a reader sees them in the tree. */
export function flattenFiles<T>(nodes: TreeNode<T>[]): T[] {
  const out: T[] = [];
  const walk = (list: TreeNode<T>[]) => {
    for (const node of list) {
      if (node.kind === "file" && node.item !== undefined) out.push(node.item);
      else walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

/** Yield the directory tree a row at a time for large exports. */
export function* treeLines<T>(rootName: string, nodes: TreeNode<T>[]): Generator<string> {
  yield singleLineName(rootName) + "/";
  function* walk(list: TreeNode<T>[], prefix: string): Generator<string> {
    for (const [index, node] of list.entries()) {
      const last = index === list.length - 1;
      yield prefix + (last ? "└── " : "├── ") + singleLineName(node.name) + (node.kind === "directory" ? "/" : "");
      if (node.kind === "directory") yield* walk(node.children, prefix + (last ? "    " : "│   "));
    }
  }
  yield* walk(nodes, "");
}

/** Keep filenames containing line breaks on one row in the exported document. */
export function singleLineName(name: string): string {
  return name.replace(/\r/g, "\\r").replace(/\n/g, "\\n");
}

/** Reuse the existing sort order and omit folders with no included descendants. */
export function selectTree<T>(nodes: TreeNode<T>[], include: (item: T) => boolean): TreeNode<T>[] {
  const selected: TreeNode<T>[] = [];
  for (const node of nodes) {
    if (node.kind === "file") {
      if (node.item !== undefined && include(node.item)) selected.push(node);
    } else {
      const children = selectTree(node.children, include);
      if (children.length) selected.push({ ...node, children });
    }
  }
  return selected;
}

export function renderTree<T>(rootName: string, nodes: TreeNode<T>[]): string {
  return [...treeLines(rootName, nodes)].join("\n");
}
