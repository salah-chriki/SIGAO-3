#!/usr/bin/env node
/**
 * One-off codemod (kept for the record and for re-running on branches): rewrites one-off Tailwind values in src/
 * to the design tokens. It only ever replaces a single class word in place (with its variant prefixes kept:
 * md:, hover:, data-[state=open]:); it never re-flows whitespace, so indentation and code are left untouched.
 *
 * Usage: node scripts/design-audit/codemod-tokens.mjs [--dry]
 * Report: docs/design-audit/out/codemod-report.json
 */
import fs from 'node:fs';
import path from 'node:path';

const DRY = process.argv.includes('--dry');
const ROOT = path.resolve('src');
const SKIP = /__tests__|[\\/]test[\\/]|test-data|\.test\.|\.spec\./;

// ---- raw palette → roles ------------------------------------------------------------------------------------------
const FAMILY = {
  red: 'destructive', rose: 'destructive',
  green: 'success', emerald: 'success',
  blue: 'primary', sky: 'primary', indigo: 'primary',
  orange: 'warning', amber: 'warning', yellow: 'warning',
  gray: 'neutral', slate: 'neutral', zinc: 'neutral', neutral: 'neutral', stone: 'neutral',
};
function palette(prefix, fam, shade) {
  const role = FAMILY[fam];
  if (!role) return null;
  const n = Number(shade);
  if (role === 'neutral') {
    if (prefix === 'text') return n >= 800 ? 'text-foreground' : 'text-muted-foreground';
    if (prefix === 'bg') return n <= 200 ? 'bg-muted' : n >= 800 ? 'bg-foreground' : 'bg-muted-foreground';
    if (prefix.startsWith('border') || prefix === 'divide') return `${prefix}-border`;
    if (prefix.startsWith('ring')) return `${prefix}-ring`;
    return null;
  }
  const textName = role === 'warning' ? 'text-warning-text' : role === 'primary' ? 'text-primary-text' : `text-${role}`;
  if (prefix === 'text') return n <= 300 ? `text-${role}-foreground` : textName;
  if (prefix === 'bg') return n <= 200 ? `bg-${role}-subtle` : n >= 700 ? `bg-${role}-hover` : `bg-${role}`;
  if (prefix.startsWith('border') || prefix === 'divide') return n <= 300 ? `${prefix}-${role}-border` : `${prefix}-${role}`;
  if (prefix === 'ring') return 'ring-ring';
  if (prefix === 'ring-offset') return 'ring-offset-background';
  return null;
}

const ROLES = 'primary|destructive|success|warning|info';
const HALF = { '0.5': '1', '1.5': '2', '2.5': '3', '3.5': '4' };

/** Returns the replacement for a class without its variants, '' to drop it, or the same token. */
function map(tok, file) {
  const inUi = /components[\\/]ui[\\/]/.test(file);
  let m;
  // typography
  if (tok === 'text-4xl' || tok === 'text-5xl') return 'text-3xl';
  if (tok === 'text-[13px]' || tok === 'text-[0.8rem]') return 'text-sm';
  if (tok === 'text-[10px]' || tok === 'text-[11px]') return 'text-xs';
  if (tok === 'font-bold' || tok === 'font-extrabold' || tok === 'font-black') return 'font-semibold';
  if (tok === 'font-light' || tok === 'font-thin') return 'font-normal';
  if (tok === 'tracking-wider' || tok === 'tracking-widest') return 'tracking-wide';
  if (tok === 'leading-none') return ''; // clipped accents; the size now carries its own line height
  // elevation
  if (tok === 'shadow' || tok === 'shadow-md') return 'shadow-sm';
  if (tok === 'shadow-xl' || tok === 'shadow-2xl') return 'shadow-lg';
  if (tok === 'shadow-[0_1px_0_hsl(var(--border))]') return 'border-b';
  if (/^rounded(-[trblse]{1,2})?-(xl|2xl|3xl)$/.test(tok)) return tok.replace(/(xl|2xl|3xl)$/, 'lg');
  // spacing off the 4 px grid (primitives keep their own fine-tuning)
  if (!inUi && (m = tok.match(/^(-?)(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y)-(0\.5|1\.5|2\.5|3\.5)$/)))
    return `${m[1]}${m[2]}-${HALF[m[3]]}`;
  // raw palette
  if ((m = tok.match(/^(text|bg|border|border-[xytrblse]|ring|ring-offset|divide|fill|stroke)-(red|rose|green|emerald|blue|sky|indigo|orange|amber|yellow|gray|slate|zinc|neutral|stone)-(\d{2,3})(\/\d+)?$/)))
    return palette(m[1], m[2], m[3]) ?? tok;
  // opacity modifiers on role colours → -subtle / -border / -hover tokens
  if ((m = tok.match(new RegExp(`^bg-(${ROLES})\\/(5|10|15|20)$`)))) return `bg-${m[1]}-subtle`;
  if ((m = tok.match(new RegExp(`^bg-(${ROLES})\\/(80|90)$`)))) return `bg-${m[1]}-hover`;
  if ((m = tok.match(new RegExp(`^(border|border-[xytrblse])-(${ROLES})\\/(20|30|40|50|60)$`)))) return `${m[1]}-${m[2]}-border`;
  if ((m = tok.match(/^bg-(muted|secondary)\/(5|10|20|30|40|50|60)$/))) return 'bg-muted-subtle';
  if (tok === 'bg-secondary/80') return 'bg-muted';
  if ((m = tok.match(/^text-(muted-foreground|foreground)\/\d+$/))) return `text-${m[1]}`;
  if ((m = tok.match(/^bg-card\/\d+$/))) return 'bg-card';
  if ((m = tok.match(/^border-muted-foreground\/\d+$/))) return 'border-border';
  if ((m = tok.match(/^border-(border|input)\/\d+$/))) return `border-${m[1]}`;
  if (tok === 'ring-primary') return 'ring-ring';
  if ((m = tok.match(/^ring-(primary|accent)\/\d+$/))) return 'ring-primary-border';
  return tok;
}

const VARIANT_SPLIT = /:(?![^[]*\])/;

/** Rewrites one class word (variants kept) if it maps to a token. */
function rewriteWord(raw, file, changed) {
  const parts = raw.split(VARIANT_SPLIT);
  const base = parts.pop();
  const bang = base.startsWith('!') ? '!' : '';
  const plain = base.replace(/^!/, '');
  if (!/^-?[a-z[]/.test(plain)) return raw;
  const next = map(plain, file);
  if (next === plain) return raw;
  const out = next ? [...parts, bang + next].join(':') : '';
  changed.push(`${raw} → ${out || '∅'}`);
  return out;
}

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!/node_modules|^docs$/.test(e.name)) walk(p, acc);
    } else if (/\.(tsx|ts)$/.test(e.name) && !SKIP.test(p)) acc.push(p);
  }
  return acc;
}

// A class word: delimited by whitespace, a quote, a backtick or a brace; the delimiters themselves are kept.
const WORD = /([\s"'`{}]|^)([^\s"'`{}]+)(?=[\s"'`{}]|$)/g;
const DROP_GAP = /\u0000/g; // marker for a dropped class

let total = 0;
const report = {};
for (const file of walk(ROOT)) {
  const raw = fs.readFileSync(file, 'utf8');
  const changedHere = [];
  const lines = raw.split('\n');
  const next = lines.map(line => {
    let out = line.replace(WORD, (whole, lead, word) => {
      if (!word.includes('-') || word.startsWith('$')) return whole;
      const r = rewriteWord(word, file, changedHere);
      return r === word ? whole : lead + (r || '\u0000');
    });
    if (out === line) return line;
    // A dropped class: remove the marker and exactly one neighbouring space, never anything else
    out = out.replace(/ \u0000(?= |["'`])/g, '').replace(/\u0000 /g, '').replace(DROP_GAP, '');
    // Primary/info text sitting on its own tint needs the darker text token (4.2:1 → 5.6:1)
    for (const role of ['primary', 'info']) {
      if (out.includes(`bg-${role}-subtle`)) {
        out = out.replace(new RegExp(`(?<=[\\s"'\`:])text-${role}(?=[\\s"'\`])`, 'g'), () => {
          changedHere.push(`text-${role} → text-${role}-text (on its tint)`);
          return `text-${role}-text`;
        });
      }
    }
    return out;
  });
  if (changedHere.length) {
    const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
    report[rel] = changedHere;
    total += changedHere.length;
    if (!DRY) fs.writeFileSync(file, next.join('\n'));
  }
}

const counts = {};
for (const list of Object.values(report)) for (const c of list) counts[c] = (counts[c] ?? 0) + 1;
fs.mkdirSync('docs/design-audit/out', { recursive: true });
fs.writeFileSync('docs/design-audit/out/codemod-report.json', JSON.stringify({ total, files: Object.keys(report).length, counts, report }, null, 1));
console.log(`${DRY ? '[dry] ' : ''}${total} replacements in ${Object.keys(report).length} files`);
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${v}× ${k}`).join('\n'));
