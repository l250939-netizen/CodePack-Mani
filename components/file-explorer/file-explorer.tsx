"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TreeNode } from "@/core";
import type { ClassifiedFile } from "@/types";
import { ChevronIcon } from "@/components/ui/icons";
import { formatBytes } from "@/lib/format";

interface Ctx {
  isSelected: (file: ClassifiedFile) => boolean;
  isSelectable: (file: ClassifiedFile) => boolean;
  onToggle: (paths: string[], value: boolean) => void;
}

type Node = TreeNode<ClassifiedFile>;
type FolderCount = { eligible: number; selected: number };
type RowContext = Ctx & { counts: Map<string, FolderCount> };

function collectTogglePaths(node: Node, isSelected: Ctx["isSelected"], paths: string[]) {
  if (node.kind === "file") {
    if (node.item && (node.item.status === "ok" || isSelected(node.item))) paths.push(node.path);
  } else {
    for (const child of node.children) collectTogglePaths(child, isSelected, paths);
  }
}

const BADGES: Record<string, { label: string; className: string }> = {
  optional: { label: "optional", className: "border-line-strong text-ink-dim" },
  sensitive: { label: "sensitive", className: "border-warn/40 text-warn" },
  binary: { label: "binary", className: "border-line-strong text-ink-faint" },
  "too-large": { label: "too large", className: "border-line-strong text-ink-faint" },
};

const ROW = "group flex h-7 items-center gap-2 rounded px-1.5 transition-colors hover:bg-hover";

export function FileExplorer({ tree, isSelected, ...ctx }: Ctx & { tree: Node[] }) {
  const counts = useMemo(() => {
    const result = new Map<string, FolderCount>();
    function count(nodes: Node[]): FolderCount {
      let eligible = 0;
      let selected = 0;
      for (const node of nodes) {
        if (node.kind === "file") {
          const checked = node.item !== undefined && isSelected(node.item);
          eligible += Number(checked || node.item?.status === "ok");
          selected += Number(checked);
        } else {
          const folder = count(node.children);
          result.set(node.path, folder);
          eligible += folder.eligible;
          selected += folder.selected;
        }
      }
      return { eligible, selected };
    }
    count(tree);
    return result;
  }, [tree, isSelected]);
  return <Rows nodes={tree} ctx={{ ...ctx, isSelected, counts }} depth={0} />;
}

const ROW_BATCH = 150;

function Rows({ nodes, ctx, depth }: { nodes: Node[]; ctx: RowContext; depth: number }) {
  const [limit, setLimit] = useState(ROW_BATCH);
  return (
    <ul aria-label={depth === 0 ? "Project files" : undefined} className={depth === 0
      ? "p-2 text-[13px]" : "ml-[13px] border-l border-line pl-1.5"}>
      {nodes.slice(0, limit).map((node) => (
        <Row key={node.path} node={node} ctx={ctx} depth={depth} />
      ))}
      {nodes.length > limit && (
        <li>
          <button type="button" className="btn btn-ghost" onClick={() => setLimit(limit + ROW_BATCH)}>
            Show more ({nodes.length - limit} remaining)
          </button>
        </li>
      )}
    </ul>
  );
}
function Row({ node, ctx, depth }: { node: Node; ctx: RowContext; depth: number }) {
  return node.kind === "file" && node.item ? (
    <FileRow node={node} file={node.item} ctx={ctx} />
  ) : (
    <DirectoryRow node={node} ctx={ctx} depth={depth} />
  );
}

function FileRow({ node, file, ctx }: { node: Node; file: ClassifiedFile; ctx: Ctx }) {
  const selectable = ctx.isSelectable(file);
  const selected = ctx.isSelected(file);
  const badge = BADGES[file.status];
  return (
    <li>
      <label className={`${ROW} ${selectable ? "cursor-pointer" : "cursor-not-allowed"}`}>
        <span className="w-3.5 shrink-0" />
        <input
          type="checkbox"
          className="check"
          checked={selected}
          disabled={!selectable}
          onChange={(e) => ctx.onToggle([file.path], e.target.checked)}
        />
        <span
          className={`truncate font-mono text-[12.5px] transition-colors ${
            selected ? "text-ink" : "text-ink-faint"
          }`}
        >
          {node.name}
        </span>
        {badge && (
          <span className={`shrink-0 rounded border px-1 font-mono text-[10px] leading-4 ${badge.className}`}>
            {badge.label}
          </span>
        )}
        <span className="ml-auto shrink-0 pl-2 font-mono text-[11px] text-ink-faint tabular-nums">
          {formatBytes(file.size)}
        </span>
      </label>
    </li>
  );
}

function DirectoryRow({ node, ctx, depth }: { node: Node; ctx: RowContext; depth: number }) {
  const [open, setOpen] = useState(false);
  const checkboxRef = useRef<HTMLInputElement>(null);

  const { eligible, selected } = ctx.counts.get(node.path)!;
  const all = eligible > 0 && selected === eligible;
  const some = selected > 0 && !all;

  // "indeterminate" is a DOM property, not an HTML attribute, so it must be set imperatively.
  useEffect(() => {
    if (checkboxRef.current) checkboxRef.current.indeterminate = some;
  }, [some]);

  return (
    <li>
      <div className={ROW}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
          aria-expanded={open}
          className="grid size-3.5 shrink-0 place-items-center text-ink-faint transition-colors hover:text-ink"
        >
          <ChevronIcon className={`size-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`} />
        </button>
        <input
          ref={checkboxRef}
          type="checkbox"
          className="check"
          checked={all}
          disabled={eligible === 0}
          onChange={(e) => {
            const paths: string[] = [];
            collectTogglePaths(node, ctx.isSelected, paths);
            ctx.onToggle(paths, e.target.checked);
          }}
          aria-label={`Select all in ${node.name}`}
        />
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="truncate text-left font-mono text-[12.5px] font-medium text-ink"
        >
          {node.name}/
        </button>
        <span className="ml-auto shrink-0 pl-2 font-mono text-[11px] text-ink-faint tabular-nums">
          {selected}/{eligible}
        </span>
      </div>
      {open && <Rows nodes={node.children} ctx={ctx} depth={depth + 1} />}
    </li>
  );
}
