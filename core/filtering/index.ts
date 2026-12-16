import type { ExportOptions, FileStatus, ScannedFile } from "../../types";
import { isSensitiveFileName } from "../security";

/** Directories that are skipped while scanning (they are huge and almost never useful). */
export const DEFAULT_IGNORED_DIRS: readonly string[] = [
  "node_modules",
  "vendor", "bower_components", ".pnpm-store", ".yarn-cache", ".gradle", ".pytest_cache", ".nuxt", ".svelte-kit",
  ".git",
  ".next",
  ".turbo",
  ".cache",
  "dist",
  "build",
  "out",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
  "target", ".svn", ".hg", ".parcel-cache", ".vite", ".ruff_cache", ".mypy_cache",
  ".tox", ".nox", ".bundle", ".dart_tool", ".pub-cache", "jspm_packages",
  "site-packages", "pods", ".build", ".output", ".nyc_output", "obj", ".vs",
];

export const DEFAULT_IGNORED_FILES: readonly string[] = [
  ".pnp.cjs", ".pnp.loader.mjs", ".pnp.data.json",
  ".DS_Store",
  "Thumbs.db",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml", "npm-shrinkwrap.json", "bun.lock", "bun.lockb", "deno.lock",
  "poetry.lock", "pdm.lock", "pipfile.lock", "uv.lock", "composer.lock", "gemfile.lock",
  "cargo.lock", "go.sum", "pubspec.lock", "package.resolved", "podfile.lock",
  "cartfile.resolved", "packages.lock.json", "mix.lock", "flake.lock", "gradle.lockfile",
  ".terraform.lock.hcl", ".eslintcache", ".stylelintcache", ".coverage", "desktop.ini",
];

const ignoredFiles = new Set(DEFAULT_IGNORED_FILES.map((name) => name.toLowerCase()));
const optionalFiles = new Set([
  "package.json", "bower.json", "deno.json", "deno.jsonc", "composer.json", "requirements.txt",
  "pipfile", "pyproject.toml", "setup.cfg", "gemfile", "cargo.toml", "go.mod", "go.work.sum",
  "pubspec.yaml", "podfile", "cartfile", "packages.config", "project.assets.json",
  "license", "license.txt", "copying", "changelog",
]);
const markdownExtensions = new Set(["md", "markdown", "mdown", "mkd", "mkdn", "mdx"]);
const textAssetExtensions = new Set([
  "svg", "drawio", "excalidraw", "gltf", "obj", "mtl", "dae", "ply", "x3d", "usda",
  "srt", "vtt", "ass", "ssa",
]);

const BINARY_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "tiff", "psd", "ai", "heic",
  "svgz", "avif", "jxl", "fig", "sketch", "glb", "usdc", "usdz", "blend",
  "mp3", "wav", "ogg", "flac", "mp4", "mov", "avi", "mkv", "webm",
  "zip", "tar", "gz", "bz2", "xz", "7z", "rar", "jar", "war",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "exe", "dll", "so", "dylib", "bin", "o", "a", "class", "pyc", "wasm",
  "woff", "woff2", "ttf", "otf", "eot",
  "sqlite", "db",
]);

export const DEFAULT_IGNORED_DIR_SET: ReadonlySet<string> = new Set(DEFAULT_IGNORED_DIRS);

export function isIgnoredDirectory(name: string, parent = ""): boolean {
  return DEFAULT_IGNORED_DIR_SET.has(name.toLowerCase()) ||
    (parent.toLowerCase() === ".yarn" && ["cache", "unplugged", "sdks"].includes(name.toLowerCase()));
}

export function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function hasBinaryExtension(name: string): boolean {
  return BINARY_EXTENSIONS.has(getExtension(name));
}

/**
 * Cheap content check: a NUL byte in the first chunk means "not text".
 * (Same heuristic git uses.)
 */
export function looksBinary(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 8000);
  for (let i = 0; i < limit; i++) if (bytes[i] === 0) return true;
  return false;
}

function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 2;
        } else {
          re += ".*";
          i += 1;
        }
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${re}$`);
}

export type PathMatcher = (path: string) => boolean;

/**
 * Compile gitignore-style patterns (a practical subset):
 *  - `name`        matches a file or folder called `name` at any depth
 *  - `dir/`        matches folders only
 *  - `a/b`, `/a`   anchored to the project root
 *  - `*`, `**`, `?` wildcards
 * Negation (`!pattern`) is not supported yet.
 */
export function compileIgnorePatterns(patterns: string[]): PathMatcher {
  const matchers: PathMatcher[] = [];

  for (const raw of patterns) {
    let p = raw.trim();
    if (!p || p.startsWith("#") || p.startsWith("!")) continue;

    const dirOnly = p.endsWith("/");
    if (dirOnly) p = p.slice(0, -1);
    const anchored = p.includes("/");
    p = p.replace(/^\//, "");
    if (!p) continue;
    const re = globToRegExp(p);

    matchers.push((path) => {
      const segments = path.split("/");
      if (anchored) {
        // Anchored patterns can match the full path or any leading folder chain.
        for (let k = 1; k <= segments.length; k++) {
          if (dirOnly && k === segments.length) break;
          if (re.test(segments.slice(0, k).join("/"))) return true;
        }
        return false;
      }
      const last = dirOnly ? segments.length - 1 : segments.length;
      for (let i = 0; i < last; i++) if (re.test(segments[i]!)) return true;
      return false;
    });
  }

  return (path) => matchers.some((m) => m(path));
}

/** Decide what the app should do with a scanned file. */
export function classifyFile(
  file: Pick<ScannedFile, "path" | "name" | "size">,
  options: Pick<ExportOptions, "maxFileSizeKB" | "excludeMarkdown" | "excludeTextAssets">,
  customMatcher: PathMatcher,
): FileStatus {
  const dirs = file.path.split("/").slice(0, -1);

  if (dirs.some((name, index) => isIgnoredDirectory(name, dirs[index - 1]))) return "ignored";
  const name = file.name.toLowerCase();
  const extension = getExtension(name);
  if (ignoredFiles.has(name) || /(?:\.log|\.map|\.tsbuildinfo|\.tmp|\.swp|\.bak|~)$/.test(name)) return "ignored";
  if (options.excludeMarkdown && markdownExtensions.has(extension)) return "ignored";
  if (options.excludeTextAssets !== false && textAssetExtensions.has(extension)) return "ignored";
  if (customMatcher(file.path)) return "ignored";
  if (hasBinaryExtension(file.name)) return "binary";
  if (options.maxFileSizeKB > 0 && file.size > options.maxFileSizeKB * 1024) return "too-large";
  if (isSensitiveFileName(file.name)) return "sensitive";
  if (optionalFiles.has(name) || /^(requirements[.-].*\.txt|.*\.min\.(js|css))$/.test(name)) return "optional";
  return "ok";
}
