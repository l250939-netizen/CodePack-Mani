import ignore from "ignore";
import type { PathMatcher } from "./index";

export const MAX_IGNORE_FILE_BYTES = 1024 * 1024;

export function repositoryIgnore() {
  const rules = new Map<string, ReturnType<typeof ignore>>();
  const cache = new Map<string, boolean>();

  const add = (directory: string, text: string) => {
    rules.set(directory, ignore({ ignorecase: false }).add(text));
    cache.clear();
  };

  function pathIgnored(path: string, directory: boolean): boolean {
    const key = directory ? path + "/" : path;
    if (directory && cache.has(key)) return cache.get(key)!;
    const slash = path.lastIndexOf("/");
    const parent = slash < 0 ? "" : path.slice(0, slash);
    let ignored = !!parent && pathIgnored(parent, true);
    if (!ignored) {
      for (let offset = 0;;) {
        const scope = offset ? path.slice(0, offset - 1) : "";
        const result = rules.get(scope)?.test(key.slice(offset));
        if (result?.ignored || result?.unignored) ignored = result.ignored;
        const next = path.indexOf("/", offset);
        if (next < 0) break;
        offset = next + 1;
      }
    }
    if (directory) cache.set(key, ignored);
    return ignored;
  }
  const matches: PathMatcher = (path) => path.endsWith("/")
    ? pathIgnored(path.slice(0, -1), true) : pathIgnored(path, false);
  return { add, matches };
}
