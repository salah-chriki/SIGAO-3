// Copies pdf.js' worker into public/ so the PDF previewer can load it from /pdf.worker.min.mjs, always the same
// version as the installed library (runs after npm install and before dev / build).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const src = join(dirname(require.resolve('pdfjs-dist/package.json')), 'build', 'pdf.worker.min.mjs');
mkdirSync('public', { recursive: true });
copyFileSync(src, join('public', 'pdf.worker.min.mjs'));
