import { execFile } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { classifyFile } from "../core/filtering";
import { exportFilename } from "../core/exporter/stream";
import { exportProject, scanProject } from "./project";

const run = promisify(execFile);
const root = resolve(__dirname, "..", "..", "out");
const browserOnly = process.argv[2] === "--browser";
const picker = browserOnly ? undefined : process.argv[2];
const token = randomBytes(32).toString("hex");
const projects = new Map<string, Awaited<ReturnType<typeof scanProject>>>();
const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript",
  ".mjs": "text/javascript", ".wasm": "application/wasm",
  ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png",
  ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8",
};
let active = false;
let lastAccess = Date.now();

async function select(kind: "--folder" | "--save", filename?: string) {
  if (!picker) throw new Error("Open CodePack.exe to use the Windows file dialogs.");
  const { stdout } = await run(picker, filename ? [kind, filename] : [kind], { windowsHide: true });
  return stdout.trim() ? Buffer.from(stdout.trim(), "base64").toString("utf8") : null;
}

function reply(res: ServerResponse, code: number, data: unknown) {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function body(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 128 * 1024 * 1024) throw new Error("The file selection is too large. Use the CLI for this project.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const { port } = server.address() as { port: number };
  const host = `127.0.0.1:${port}`;
  if (req.headers.host !== host) { res.writeHead(403).end(); return; }
  const pathname = new URL(req.url ?? "/", `http://${host}`).pathname;
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!pathname.startsWith("/__codepack/")) {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405).end(); return; }
    let file = resolve(root, "." + decodeURIComponent(pathname));
    if (file !== root && !file.startsWith(root + sep)) { res.writeHead(404).end(); return; }
    try {
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
      const { size } = await stat(file);
      res.writeHead(200, { "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream", "Content-Length": size });
      if (req.method === "HEAD") res.end();
      else createReadStream(file).on("error", () => res.destroy()).pipe(res);
    } catch { res.writeHead(404).end(); }
    return;
  }
  if (browserOnly) { res.writeHead(404).end(); return; }
  const supplied = req.headers["x-codepack-token"];
  if (req.method !== "POST" || (req.headers.origin && req.headers.origin !== `http://${host}`) ||
      typeof supplied !== "string" || !/^[a-f0-9]{64}$/.test(supplied) ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(token))) {
    reply(res, 403, { error: "Invalid desktop session." });
    return;
  }
  lastAccess = Date.now();
  if (pathname === "/__codepack/ping") { reply(res, 200, {}); return; }
  if (active) { reply(res, 409, { error: "Finish the current CodePack operation first." }); return; }
  active = true;
  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });
  try {
    if (pathname === "/__codepack/open") {
      const folder = await select("--folder");
      if (!folder) { reply(res, 200, null); return; }
      const project = await scanProject(folder, controller.signal);
      const id = randomBytes(16).toString("hex");
      projects.clear();
      projects.set(id, project);
      const { rootName, skippedDirs, unreadable, sources } = project;
      reply(res, 200, { desktopId: id, rootName, skippedDirs, unreadable,
        files: [...sources.values()].map(({ path, name, size }) => ({ path, name, size })) });
      return;
    }
    if (pathname !== "/__codepack/export") { reply(res, 404, { error: "Unknown operation." }); return; }
    const { id, format, save, paths, excludeTextAssets } = await body(req);
    const project = typeof id === "string" ? projects.get(id) : undefined;
    if (!project || (format !== "text" && format !== "markdown") || typeof save !== "boolean" ||
        !Array.isArray(paths) || paths.some((path: unknown) => typeof path !== "string")) {
      reply(res, 400, { error: "Choose the project again and retry." }); return;
    }
    const sources = [...new Set<string>(paths)].map((path) => project.sources.get(path)).filter((file) => {
      if (!file) return false;
      const status = classifyFile(file, { maxFileSizeKB: 0, excludeTextAssets: excludeTextAssets !== false }, () => false);
      return status === "ok" || status === "sensitive" || status === "optional";
    }).filter((file) => file !== undefined);
    const destination = save ? await select("--save", exportFilename(project.rootName, format)) : undefined;
    if (destination === null) { reply(res, 200, null); return; }
    controller.signal.throwIfAborted();
    res.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" });
    res.flushHeaders();
    const send = (message: unknown) => { if (!res.destroyed) res.write(JSON.stringify(message) + "\n"); };
    try {
      const result = await exportProject(project.rootName, sources, format, destination, (done, total) => {
        if (!res.writableNeedDrain) send({ done, total });
      }, controller.signal);
      send({ result });
    } catch (error) { send({ error: error instanceof Error ? error.message : "Could not export the project." }); }
    res.end();
  } finally {
    active = false;
    lastAccess = Date.now();
  }
}

const server = createServer((req, res) => {
  handle(req, res).catch((error: unknown) => {
    if (res.headersSent || res.destroyed) res.destroy();
    else reply(res, 500, { error: error instanceof Error ? error.message : "CodePack could not complete the operation." });
  });
});
if (!browserOnly) {
  setInterval(() => {
    if (!active && Date.now() - lastAccess > 15 * 60 * 1000) server.close();
  }, 60_000).unref();
}
server.listen(browserOnly ? 4173 : 0, "127.0.0.1", () => {
  const { port } = server.address() as { port: number };
  console.log(`http://127.0.0.1:${port}/${browserOnly ? "" : "#desktop=" + token}`);
});
