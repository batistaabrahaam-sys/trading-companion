/**
 * Copies the files pdf.js loads on demand to public/pdfjs/<version>: character maps, the standard fonts for PDFs
 * that do not embed theirs, color profiles and the JPEG 2000 / JBIG2 decoders used by scanned books. Runs before
 * every build.
 */
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";

const from = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", from), "utf8"));
const root = new URL("../public/pdfjs/", import.meta.url);
const to = new URL(`${version}/`, root);
rmSync(root, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const dir of ["cmaps", "standard_fonts", "iccs", "wasm"]) cpSync(new URL(dir, from), new URL(dir, to), { recursive: true, filter: (f) => !f.includes("quickjs") });
console.log(`pdf.js ${version} assets ready`);
