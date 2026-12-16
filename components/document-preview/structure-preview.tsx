"use client";

import { useMemo } from "react";
import { selectTree, treeLines, type TreeNode } from "@/core/tree";
import type { ClassifiedFile } from "@/types";
import { Kbd } from "@/components/ui/kbd";

const MAX_LINES = 400;

/** Live structure of what WILL be exported; updates as selection changes. Doubles as the empty state. */
interface Props {
  rootName: string;
  tree: TreeNode<ClassifiedFile>[];
  isSelected: (file: ClassifiedFile) => boolean;
  selectedCount: number;
}

export function StructurePreview({ rootName, tree, isSelected, selectedCount }: Props) {
  const lines = useMemo(() => {
    const preview: string[] = [];
    if (!selectedCount) return preview;
    for (const line of treeLines(rootName, selectTree(tree, isSelected))) {
      preview.push(line);
      if (preview.length > MAX_LINES) break;
    }
    return preview;
  }, [rootName, tree, isSelected, selectedCount]);
  const shown = lines.slice(0, MAX_LINES);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <span className="label-mono">Output structure · live</span>
        <span className="hidden items-center gap-2 text-xs text-ink-faint sm:inline-flex">
          Press <Kbd keys={["mod", "↵"]} /> to generate
        </span>
      </div>
      {selectedCount === 0 ? (
        <div className="grid flex-1 place-items-center p-8 text-center">
          <div>
            <p className="font-mono text-sm text-ink-dim">Nothing selected</p>
            <p className="mt-1 text-xs text-ink-faint">Tick files or folders on the left to build the document.</p>
          </div>
        </div>
      ) : (
        <pre className="max-h-[60dvh] flex-1 lg:max-h-none overflow-auto p-4 font-mono text-[12.5px] leading-[1.7] text-ink-dim">
          {shown.join("\n")}
          {lines.length > MAX_LINES && `\n… More lines in the export`}
        </pre>
      )}
    </div>
  );
}
