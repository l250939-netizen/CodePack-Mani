# CodePack - Mani

Convert a project folder into one deterministic UTF-8 plain-text or Markdown document with a directory tree and file contents. Both editions process source files on your device.

## Browser edition

Use Node.js 24 and run `npm ci` and `npm run dev`. Open the local URL printed in the terminal. Select a folder, review the file selection, choose Plain text or Markdown, and click **Save document**.

On compatible desktop browsers such as Chrome or Edge, use the file picker to stream the export to disk. You can skip generating a preview first. Where direct disk saving is unavailable, CodePack prepares a regular browser download in the worker and then enables **Download**. That fallback still depends on browser resources. Use the local app if the browser cannot handle the project.

The preview shows the first 100,000 characters. Clipboard export is available for prepared exports up to 2 MiB. The file-size filter defaults to 0, which applies no per-file limit. The number of files and directories still affects scanning and selection memory.

### Lecture PDFs

Open **Lecture PDFs** in either edition and choose a PDF. CodePack processes one
PDF at a time in a local worker and generates page-labeled Markdown. Repeated margins can be kept
by turning off the cleanup checkbox. The token comparison uses the same tokenizer for extracted
text and formatted Markdown, including page markers. Choose an existing CodePack export optionally
to download a new combined file. Selected pages with no selectable text use bundled English OCR.
OCR runs locally and preserves original page numbers. Pages with no recognized text remain flagged.
Use **Page range** for selected pages and **Keyword or phrase** for matching passages with nearby
context. Compact mode compares token counts for multiple layouts and keeps original page numbers.
Consecutive duplicate pages can share a reference such as `p8-9 = p7`. A repeated block marked
`[Repeat b1]` refers to the earlier text between `[b1 begins]` and `[b1 ends]`.

### Vercel deployment

Import this GitHub repository in Vercel and use the repository root. The included `vercel.json` installs
with `npm ci`, builds with `npm run build`, and deploys the static `out/` directory. Select Node.js
24 if prompted. Open the preview URL and test a code export, a text PDF, and a scanned PDF.
The site processes selected files locally in the browser.

## Windows edition

Download the Windows ZIP from **Releases** or build it with the packaging command below. Extract
the entire ZIP, make sure Node.js 24 is on PATH, then double-click **CodePack.exe**. The launcher
is unsigned in the current beta, so Windows may display a warning or block it under managed policies.
It opens the shared interface in an Edge app window or your default browser. Select a folder, review
the files, choose a format, and click **Save document**.

The packaged app serves the shared interface from a private loopback address. After `npm ci` on
Windows, build and checksum a release ZIP with:

```powershell
./local/package-windows.ps1 -Destination ./CodePack-Mani-Windows-v0.1.0-beta.zip
Get-FileHash ./CodePack-Mani-Windows-v0.1.0-beta.zip -Algorithm SHA256
```
To run the CLI from the source checkout:

```powershell
npm ci
npm run build:local
node local-dist/local/cli.js "C:\path\to\project" --out "C:\path\to\new-export.txt"
```

For Markdown, add `--format markdown` and use a `.md` destination. Repeat `--ignore <pattern>` to add exclusion patterns. The CLI reads and writes in bounded chunks and applies no fixed total or per-file size limit. It holds file paths and the directory tree in memory. Available disk space, file-system limits, permissions, and the number of entries remain practical constraints. CodePack creates a new output file and removes partial output after handled failures. Forced termination or a power loss can leave an incomplete file.

## Filters and output

Both editions prune common dependency and build folders at any depth, apply root and nested `.gitignore` rules, and apply extra patterns as exclusions. Ignore rules apply to the folder contents independently of Git tracking state. Oversized or unreadable ignore files are reported. Sensitive filenames are off by default, and the local CLI skips symlinks. Content scanning flags possible secrets in included files without redacting them. The exporter omits files with NUL bytes or invalid UTF-8. Markdown fences are sized to preserve embedded fences.

## Audit findings

| Finding in supplied version | Change |
| --- | --- |
| The whole project, normalized file bodies, and output string had to be resident in memory before download. | Shared streaming formatter with bounded chunks. Direct disk output avoids building a complete string or Blob. Browsers without direct save use Blob parts. |
| The Web Worker was a placeholder and export ran on the main thread. | Export inspection, content reads, and formatting now run in a Web Worker. The file explorer renders directory contents in batches. |
| A silent 500 KB default excluded large source files, and the preview built the entire tree string before truncating it. | The per-file limit is opt-in, and the preview only renders a bounded prefix. |
| Dependency exclusions were case-sensitive, and repository ignore files were never loaded. | Both editions share expanded exclusions and root and nested repository ignore handling. |
| Bulk selection could enable sensitive files, even though they started unchecked. | Bulk selection keeps unchecked sensitive files off. The browser still allows one-by-one selection. |
| Short-lived download URLs and unconditional success messages made it hard to know whether saving completed. | Browser downloads keep URLs alive longer. Direct save reports success after the destination has closed. |
| The provided version had no local converter. | The same formatter now powers a Node CLI and a Windows folder/save launcher. |

Run `npm test`, `npm run typecheck`, and `npm run build` to verify the web project. The supplied version did not include a final project license. Confirm the project license before publicly distributing the source.

