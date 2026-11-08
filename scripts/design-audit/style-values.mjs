#!/usr/bin/env node
/**
 * Style-value audit: counts every color, font size, weight, line height, letter spacing, spacing value, radius,
 * shadow and border width used in src/ (Tailwind classes, @apply, inline styles, raw hex/rgb/hsl), and flags the
 * values that bypass the design tokens (raw palette colors, arbitrary [..] values, inline styles).
 *
 * Usage: node scripts/design-audit/style-values.mjs [--out docs/design-audit] [--label before]
 * Writes <out>/style-values.<label>.json and prints a summary. Run again after changes to compare.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const OUT = path.resolve(ROOT, arg('out', 'docs/design-audit'));
const LABEL = arg('label', 'before');

const SKIP = [/__tests__/, /\.test\.[jt]sx?$/, /\.spec\.[jt]sx?$/, /[\\/]test[\\/]/, /[\\/]test-data[\\/]/];

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|jsx?|css|mdx)$/.test(e.name) && !SKIP.some((r) => r.test(p))) acc.push(p);
  }
  return acc;
}

// Token color names defined in tailwind.config.ts (anything else in a color position is raw palette).
const TOKEN_COLORS = new Set([
  'border', 'input', 'ring', 'background', 'foreground', 'primary', 'primary-foreground', 'secondary',
  'secondary-foreground', 'destructive', 'destructive-foreground', 'warning', 'warning-foreground', 'warning-text',
  'success', 'success-foreground', 'info', 'info-text', 'muted', 'muted-foreground', 'accent', 'accent-foreground',
  'popover', 'popover-foreground', 'card', 'card-foreground', 'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5',
  'phase-preparation', 'phase-passation', 'phase-execution', 'phase-payment', 'sidebar', 'sidebar-foreground',
  'sidebar-primary', 'sidebar-primary-foreground', 'sidebar-accent', 'sidebar-accent-foreground', 'sidebar-border',
  'sidebar-ring',
]);
const KEYWORD_COLORS = new Set(['transparent', 'current', 'inherit', 'white', 'black']);
const PALETTE =
  /^(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900|950)$/;

const FONT_SIZES = /^text-(xs|sm|base|lg|xl|[2-9]xl|\[.+\])$/;
const WEIGHTS = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[.+\])$/;
const LEADING = /^leading-(none|tight|snug|normal|relaxed|loose|\d+|\[.+\])$/;
const TRACKING = /^tracking-(tighter|tight|normal|wide|wider|widest|\[.+\])$/;
const SPACING =
  /^-?(p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(\d+(\.\d+)?|px|auto|\[.+\])$/;
const RADIUS = /^rounded(-(t|r|b|l|tl|tr|br|bl|s|e|ss|se|es|ee))?(-(none|sm|md|lg|xl|2xl|3xl|full|\[.+\]))?$/;
const SHADOW = /^shadow(-(sm|md|lg|xl|2xl|inner|none|\[.+\]))?$/;
const BORDER_W = /^border(-(x|y|t|r|b|l|s|e))?(-(0|2|4|8|\[\d.+\]))?$/;
const RING_W = /^ring(-(0|1|2|4|8|inset|\[.+\]))?$/;
const COLOR_PREFIX =
  /^(text|bg|border|border-[xytrblse]|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow)-(.+)$/;

const cats = {
  color: {}, fontSize: {}, fontWeight: {}, lineHeight: {}, tracking: {}, spacing: {}, radius: {}, shadow: {},
  borderWidth: {}, ringWidth: {},
};
const offenders = { rawPaletteColor: [], arbitraryValue: [], rawColorLiteral: [], inlineStyle: [] };

function add(cat, key, loc) {
  const e = (cats[cat][key] ??= { count: 0, files: new Set(), locs: [] });
  e.count++;
  e.files.add(loc.file);
  if (e.locs.length < 8) e.locs.push(`${loc.file}:${loc.line}`);
}

function classify(rawTok, loc) {
  // Strip variants (hover:, md:, data-[state=open]:, group-hover:) and the important flag.
  let tok = rawTok.replace(/^!/, '');
  const parts = tok.split(/:(?![^[]*\])/);
  tok = parts[parts.length - 1].replace(/^!/, '');
  const variant = parts.slice(0, -1).join(':');
  if (!tok || tok.length > 80) return;

  const isArb = /\[.+\]/.test(tok);
  let hit = null;
  if (FONT_SIZES.test(tok) && !/^text-\[(#|rgb|hsl|var\(--)/.test(tok)) hit = 'fontSize';
  else if (WEIGHTS.test(tok)) hit = 'fontWeight';
  else if (LEADING.test(tok)) hit = 'lineHeight';
  else if (TRACKING.test(tok)) hit = 'tracking';
  else if (SPACING.test(tok)) hit = 'spacing';
  else if (RADIUS.test(tok)) hit = 'radius';
  else if (SHADOW.test(tok)) hit = 'shadow';
  else if (BORDER_W.test(tok)) hit = 'borderWidth';
  else if (RING_W.test(tok)) hit = 'ringWidth';
  else {
    const m = tok.match(COLOR_PREFIX);
    if (m) {
      const [, , rest] = m;
      const [name] = rest.split('/');
      if (TOKEN_COLORS.has(name) || KEYWORD_COLORS.has(name) || PALETTE.test(name) || /^\[(#|rgb|hsl|var)/.test(name)) {
        hit = 'color';
        if (PALETTE.test(name)) offenders.rawPaletteColor.push({ token: rawTok, at: `${loc.file}:${loc.line}` });
      }
    }
  }
  if (!hit) return;
  add(hit, tok, loc);
  if (isArb) offenders.arbitraryValue.push({ token: rawTok, kind: hit, at: `${loc.file}:${loc.line}` });
  void variant;
}

const files = walk(SRC);
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  lines.forEach((text, i) => {
    const loc = { file: rel, line: i + 1 };
    if (/^\s*(\/\/|\*|\/\*)/.test(text)) return;
    // Class strings: every quoted / template literal, plus @apply in CSS.
    const strings = [];
    if (f.endsWith('.css')) {
      const m = text.match(/@apply\s+([^;]+);/);
      if (m) strings.push(m[1]);
    } else {
      for (const m of text.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)) strings.push(m[2]);
    }
    for (const s of strings) for (const tok of s.split(/\s+/)) if (tok) classify(tok, loc);

    // Raw color literals outside token definitions.
    if (!rel.endsWith('globals.css') && !rel.includes('token-swatches')) {
      for (const m of text.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\((?!var)[^)]*\)/g)) {
        if (/^#\d+$/.test(m[0]) && m[0].length < 4) continue;
        offenders.rawColorLiteral.push({ value: m[0], at: `${loc.file}:${loc.line}` });
      }
    }
    if (/style=\{\{/.test(text)) offenders.inlineStyle.push({ code: text.trim().slice(0, 140), at: `${loc.file}:${loc.line}` });
  });
}

const result = { label: LABEL, generatedAt: new Date().toISOString(), filesScanned: files.length, categories: {}, offenders };
for (const [cat, map] of Object.entries(cats)) {
  result.categories[cat] = Object.entries(map)
    .map(([value, e]) => ({ value, count: e.count, files: e.files.size, locs: e.locs }))
    .sort((a, b) => b.count - a.count);
}
fs.mkdirSync(OUT, { recursive: true });
const outFile = path.join(OUT, `style-values.${LABEL}.json`);
fs.writeFileSync(outFile, JSON.stringify(result, null, 2));

console.log(`Scanned ${files.length} files → ${path.relative(ROOT, outFile)}\n`);
for (const [cat, list] of Object.entries(result.categories)) {
  console.log(`${cat.padEnd(12)} ${String(list.length).padStart(3)} distinct  ${list.map((x) => `${x.value}×${x.count}`).join('  ')}`);
}
for (const [k, v] of Object.entries(offenders)) console.log(`\n${k}: ${v.length}`);
