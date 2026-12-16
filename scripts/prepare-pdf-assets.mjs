import { cp, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const source = dirname(require.resolve("pdfjs-dist/package.json"));
const target = "public/lecture-pdf-runtime";
await mkdir(target, { recursive: true });
for (const file of ["build/pdf.min.mjs", "build/pdf.worker.min.mjs", "cmaps", "standard_fonts", "wasm", "LICENSE"]) {
  await cp(join(source, file), join(target, file.split("/").at(-1)), { recursive: true });
}

const ocrEngine = dirname(require.resolve("tesseract.js/package.json"));
const ocrCore = dirname(require.resolve("tesseract.js-core/package.json", { paths: [ocrEngine] }));
const english = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
const ocr = join(target, "ocr");
await mkdir(join(ocr, "core"), { recursive: true });
await mkdir(join(ocr, "lang"), { recursive: true });
for (const file of ["worker.min.js", "worker.min.js.LICENSE.txt"]) {
  await cp(join(ocrEngine, "dist", file), join(ocr, file));
}
for (const variant of ["lstm", "simd-lstm", "relaxedsimd-lstm"]) {
  for (const extension of ["wasm.js", "wasm"]) {
    const file = "tesseract-core-" + variant + "." + extension;
    await cp(join(ocrCore, file), join(ocr, "core", file));
  }
}
await cp(join(ocrCore, "LICENSE"), join(ocr, "core", "LICENSE"));
await cp(join(english, "4.0.0_best_int", "eng.traineddata.gz"), join(ocr, "lang", "eng.traineddata.gz"));
