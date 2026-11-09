#!/usr/bin/env node
/**
 * One-off copy codemod (French typography), applied only to text the user reads:
 *   - JSX text and double-quoted strings: straight apostrophe between letters → ’  (d'offres → d’offres)
 *   - escaped apostrophes in single-quoted strings: l\'appel → l’appel
 *   - three dots after a word → …  (never touches JS spread, which is never preceded by a letter)
 *   - a missing space before ? in a sentence → narrow no-break space  (« sûr? » → « sûr ? »)
 * Single-quoted strings without escapes are left alone: in this codebase they hold keys compared with backend values.
 *
 * Usage: node scripts/design-audit/codemod-copy.mjs [--dry] [paths…]   (default: src/, tests excluded)
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const roots = args.filter(a => !a.startsWith('--'));
const L = 'A-Za-zÀ-ÖØ-öø-ÿŒœ';
const NNBSP = ' ';

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!/node_modules|__tests__/.test(e.name)) walk(p, acc);
    } else if (/\.(tsx|ts)$/.test(e.name) && !/\.(test|spec)\./.test(e.name)) acc.push(p);
  }
  return acc;
}

const fixText = s =>
  s
    .replace(new RegExp(`([${L}])'(?=[${L}])`, 'g'), '$1’')
    .replace(new RegExp(`([${L}])\\.\\.\\.`, 'g'), '$1…')
    .replace(new RegExp(`([${L}])\\?(?=\\s*$)`, 'g'), `$1${NNBSP}?`);

let changes = 0;
const files = (roots.length ? roots : ['src']).flatMap(r => (fs.statSync(r).isDirectory() ? walk(r) : [r]));
for (const file of files) {
  const raw = fs.readFileSync(file, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  let inBlockComment = false;
  const out = raw.split(eol).map(line => {
    const trimmed = line.trim();
    if (inBlockComment || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('//')) {
      if (trimmed.includes('/*')) inBlockComment = !trimmed.includes('*/');
      else if (trimmed.includes('*/')) inBlockComment = false;
      return line;
    }
    let next = line;
    // double-quoted strings (one line, no escapes inside)
    next = next.replace(/"([^"\\\n]*)"/g, (m, body) => `"${fixText(body)}"`);
    // single-quoted strings that escape an apostrophe: 'l\'appel' → 'l’appel'
    next = next.replace(/'((?:[^'\\\n]|\\.)*\\'(?:[^'\\\n]|\\.)*)'/g, (m, body) =>
      `'${fixText(body.replace(new RegExp(`([${L}])\\\\'(?=[${L}])`, 'g'), '$1’'))}'`
    );
    // JSX text between tags on one line: >texte d'offre<
    next = next.replace(/>([^<>{}=]*[A-Za-zÀ-ÿ][^<>{}=]*)</g, (m, body) => `>${fixText(body)}<`);
    // a line that is only JSX text (no code characters)
    if (!/[=;{}()<>`"]/.test(next) && /^\s*[A-Za-zÀ-ÿ«(]/.test(next) && !/^\s*(import|export|const|let|return|case|if|else)\b/.test(next))
      next = fixText(next);
    if (next !== line) changes++;
    return next;
  });
  const result = out.join(eol);
  if (result !== raw && !DRY) fs.writeFileSync(file, result);
  if (result !== raw && DRY) {
    const a = raw.split(eol);
    out.forEach((l, i) => l !== a[i] && console.log(`${path.relative(process.cwd(), file)}:${i + 1}\n  - ${a[i].trim().slice(0, 140)}\n  + ${l.trim().slice(0, 140)}`));
  }
}
console.log(`${DRY ? '[dry] ' : ''}${changes} lines changed`);
