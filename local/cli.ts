import { parseArgs } from "node:util";
import { classifyFile, compileIgnorePatterns } from "../core/filtering";
import { exportFilename } from "../core/exporter/stream";
import { exportProject, scanProject } from "./project";

const usage = "node cli.js <project-folder> [--out <new-file>] [--format text|markdown] [--ignore <pattern>] [--exclude-markdown] [--include-text-assets]";

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: "string" }, format: { type: "string", default: "text" },
      "exclude-markdown": { type: "boolean" },
      "include-text-assets": { type: "boolean" },
      ignore: { type: "string", multiple: true }, help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) { console.log(usage); return; }
  const format = values.format;
  if (positionals.length !== 1 || (format !== "text" && format !== "markdown")) throw new Error(usage);
  const controller = new AbortController();
  const cancel = () => controller.abort(new Error("Export canceled"));
  process.once("SIGINT", cancel);
  try {
    const ignored = compileIgnorePatterns(values.ignore ?? []);
    const { rootName, sources, skippedDirs, unreadable } = await scanProject(positionals[0]!, controller.signal, ignored);
    const filters = {
      maxFileSizeKB: 0,
      excludeMarkdown: values["exclude-markdown"],
      excludeTextAssets: !values["include-text-assets"],
    };
    const files = [...sources.values()].filter((file) => classifyFile(file, filters, ignored) === "ok");
    const output = values.out ?? exportFilename(rootName, format);
    for (const path of unreadable) console.warn(`Could not scan ${path}`);
    const summary = await exportProject(rootName, files, format, output, (done, total) => {
      if (process.stderr.isTTY) process.stderr.write(`\rProcessed ${done}/${total} inspection and export steps`);
    }, controller.signal);
    if (process.stderr.isTTY) process.stderr.write("\n");
    console.log(`Saved ${summary.fileCount} files to ${output}`);
    console.log(`Excluded ${skippedDirs} directories and ${sources.size - files.length} files.`);
    for (const item of summary.skipped) console.warn(`Skipped ${item.path}: ${item.reason}`);
    for (const item of summary.warnings) console.warn(`Review ${item.path}: ${item.findings.join(", ")}`);
  } finally { process.removeListener("SIGINT", cancel); }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
