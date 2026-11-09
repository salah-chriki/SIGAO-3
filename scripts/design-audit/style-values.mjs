#!/usr/bin/env node
/**
 * Style-value audit: counts every color, font size, weight, line height, letter spacing, spacing value, radius,
 * shadow, border and ring width used in src/ (Tailwind classes in any string or template literal — including ones
 * that span lines in cva()/cn() — @apply, inline style={{}} objects and raw hex/rgb/hsl literals), then compares
 * them with the tokens declared in tailwind.config.ts / globals.css and the rules written in Tokens.mdx.
 *
 * Usage: node scripts/design-audit/style-values.mjs [--out docs/design-audit] [--label before]
 * Writes <out>/style-values.<label>.json + <out>/style-values.<label>.md and prints a summary.
 * Run it again with another label after changes and compare the "distinct" counts.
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

const SKIP = [
  /__tests__/,
  /\.test\.[jt]sx?$/,
  /\.spec\.[jt]sx?$/,
  /\.stories\.[jt]sx?$/,
  /[\\/]test[\\/]/,
  /[\\/]test-data[\\/]/,
  /[\\/]node_modules[\\/]/,
  /[\\/]docs[\\/]design-system[\\/]/, // documents the tokens, it does not use them
];

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|jsx?|css)$/.test(e.name) && !SKIP.some(r => r.test(p))) acc.push(p);
  }
  return acc;
}

// ---------------------------------------------------------------------------------------------------------------
// Token sources
// ---------------------------------------------------------------------------------------------------------------
const twConfig = fs.readFileSync(path.join(ROOT, 'tailwind.config.ts'), 'utf8');
const globalsCss = fs.readFileSync(path.join(SRC, 'app/globals.css'), 'utf8');
const tokensMdxPath = path.join(SRC, 'docs/design-system/Tokens.mdx');
const tokensMdx = fs.existsSync(tokensMdxPath) ? fs.readFileSync(tokensMdxPath, 'utf8') : '';

/** Color token names from the `colors: { ... }` block of tailwind.config.ts (nested keys joined with "-"). */
function configColorTokens(src) {
  const start = src.indexOf('colors:');
  if (start < 0) return new Set();
  let i = src.indexOf('{', start);
  let depth = 0;
  const stack = [];
  const out = new Set();
  let lastKey = null;
  const body = [];
  for (; i < src.length; i++) {
    const ch = src[i];
    body.push(ch);
    if (ch === '{') {
      depth++;
      if (lastKey && depth > 1) stack.push(lastKey);
      lastKey = null;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) break;
      stack.pop();
    } else {
      const rest = src.slice(i);
      const m = rest.match(/^\s*['"]?([\w-]+)['"]?\s*:\s*(['"{])/);
      if (m && /[\s{,]/.test(src[i - 1] ?? ' ')) {
        lastKey = m[1];
        if (m[2] !== '{') {
          const name = [...stack, m[1]].join('-').replace(/-DEFAULT$/, '');
          out.add(name);
        }
        i += m[0].length - 2;
      }
    }
  }
  return out;
}

/** --custom-properties declared in :root of globals.css, with their light values. */
function cssVars(css) {
  const root = css.match(/:root\s*\{([\s\S]*?)\n\s*\}/);
  const vars = {};
  if (root) for (const m of root[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

const TOKEN_COLORS = configColorTokens(twConfig);
const CSS_VARS = cssVars(globalsCss);
const KEYWORD_COLORS = new Set(['transparent', 'current', 'inherit', 'white', 'black']);
const PALETTE =
  /^(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900|950)$/;

// ---------------------------------------------------------------------------------------------------------------
// Class-token classification
// ---------------------------------------------------------------------------------------------------------------
const FONT_SIZES = /^text-(xs|sm|base|lg|xl|[2-9]xl|\[[^\]]+\])(\/[\w.[\]]+)?$/;
const WEIGHTS = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[.+\])$/;
const LEADING = /^leading-(none|tight|snug|normal|relaxed|loose|\d+|\[.+\])$/;
const TRACKING = /^tracking-(tighter|tight|normal|wide|wider|widest|\[.+\])$/;
const SPACING =
  /^-?(p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(\d+(\.\d+)?|px|auto|\[.+\])$/;
const RADIUS = /^rounded(-(t|r|b|l|tl|tr|br|bl|s|e|ss|se|es|ee))?(-(none|sm|md|lg|xl|2xl|3xl|full|\[.+\]))?$/;
const SHADOW = /^shadow(-(sm|md|lg|xl|2xl|inner|none|\[.+\]))?$/;
const BORDER_W = /^border(-(x|y|t|r|b|l|s|e))?(-(0|2|4|8|\[\d[^\]]*\]))?$/;
const RING_W = /^ring(-(0|1|2|4|8|inset|\[\d[^\]]*\]))?$/;
const RING_OFFSET_W = /^ring-offset-(0|1|2|4|8)$/;
const NUMERIC = /^(tabular-nums|proportional-nums|lining-nums|oldstyle-nums|slashed-zero|diagonal-fractions)$/;
const FONT_FAMILY = /^font-(sans|serif|mono|body|headline|code)$/;
const COLOR_PREFIX =
  /^(ring-offset|border-[xytrblse]|text|bg|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow)-(.+)$/;

const cats = {
  color: {},
  colorFamily: {},
  fontSize: {},
  fontWeight: {},
  lineHeight: {},
  tracking: {},
  fontFamily: {},
  numeric: {},
  spacing: {},
  radius: {},
  shadow: {},
  borderWidth: {},
  ringWidth: {},
};
const offenders = {
  rawPaletteColor: [],
  arbitraryValue: [],
  rawColorLiteral: [],
  inlineStyle: [],
  unknownColorToken: [],
};
const usedColorTokens = new Set();
const opacityByFamily = {};

function add(cat, key, loc) {
  const e = (cats[cat][key] ??= { count: 0, files: new Set(), locs: [] });
  e.count++;
  e.files.add(loc.file);
  if (e.locs.length < 12) e.locs.push(`${loc.file}:${loc.line}`);
}

function classify(rawTok, loc) {
  let tok = rawTok.replace(/^!/, '').replace(/[,;]$/, '');
  // Strip variants (hover:, md:, data-[state=open]:, group-hover:, [&_svg]:) and the important flag.
  const parts = tok.split(/:(?![^[]*\])/);
  tok = parts[parts.length - 1].replace(/^!/, '');
  // An arbitrary property ([overflow-wrap:anywhere]) keeps its own colon.
  const prop = rawTok.match(/\[[\w-]+:[^\]]+\]$/);
  if (prop) {
    offenders.arbitraryValue.push({ token: prop[0], kind: 'property', at: `${loc.file}:${loc.line}` });
    return;
  }
  if (!tok || tok.length > 90 || !/^-?[a-z[]/.test(tok)) return;

  const isArb = /\[[^\]]+\]/.test(tok);
  let hit = null;
  if (FONT_SIZES.test(tok) && !/^text-\[(#|rgb|hsl|var\(--)/.test(tok)) {
    hit = 'fontSize';
    const lh = tok.match(/\/([\w.[\]]+)$/);
    if (lh) add('lineHeight', `(text/${lh[1]})`, loc);
  } else if (WEIGHTS.test(tok)) hit = 'fontWeight';
  else if (LEADING.test(tok)) hit = 'lineHeight';
  else if (TRACKING.test(tok)) hit = 'tracking';
  else if (FONT_FAMILY.test(tok)) hit = 'fontFamily';
  else if (NUMERIC.test(tok)) hit = 'numeric';
  else if (SPACING.test(tok)) hit = 'spacing';
  else if (RADIUS.test(tok)) hit = 'radius';
  else if (SHADOW.test(tok)) hit = 'shadow';
  else if (BORDER_W.test(tok)) hit = 'borderWidth';
  else if (RING_W.test(tok) || RING_OFFSET_W.test(tok)) hit = 'ringWidth';
  else {
    const m = tok.match(COLOR_PREFIX);
    if (m) {
      const [, , rest] = m;
      const [name, alpha] = rest.split('/');
      const known = TOKEN_COLORS.has(name) || KEYWORD_COLORS.has(name);
      const palette = PALETTE.test(name);
      const literal = /^\[(#|rgb|hsl|var)/.test(name);
      if (known || palette || literal) {
        hit = 'color';
        add('colorFamily', palette ? `palette:${name.split('-')[0]}` : literal ? 'arbitrary' : name, loc);
        if (known) usedColorTokens.add(name);
        if (alpha) {
          const fam = (opacityByFamily[name] ??= {});
          fam[alpha] = (fam[alpha] ?? 0) + 1;
        }
        if (palette) offenders.rawPaletteColor.push({ token: rawTok, at: `${loc.file}:${loc.line}` });
      } else if (
        /^(text|bg|border|ring)-[a-z]+(-[a-z]+)*$/.test(tok) &&
        !/^(text|bg|border|ring)-(left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|fixed|local|scroll|none|solid|dashed|dotted|double|hidden|collapse|separate|inset|offset|auto|cover|contain|top|bottom|clip-padding|clip-border|clip-content|clip-text|no-repeat|repeat|gradient-to-[a-z]+|opacity-\d+)$/.test(
          tok
        )
      ) {
        offenders.unknownColorToken.push({ token: rawTok, at: `${loc.file}:${loc.line}` });
      }
    }
  }
  if (isArb) offenders.arbitraryValue.push({ token: rawTok, kind: hit ?? 'layout/size', at: `${loc.file}:${loc.line}` });
  if (!hit) return;
  add(hit, tok, loc);
}

/** The class without its variants: md:hover:bg-x → bg-x, keeping [a:b] arbitrary properties whole. */
const baseOf = t => t.split(/:(?![^[]*])/).pop();

const lineAt = (text, idx) => {
  let n = 1;
  for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
};

const files = walk(SRC);
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  const text = fs.readFileSync(f, 'utf8');
  // Blank out comments so prose in them is not counted, keeping offsets/line numbers intact.
  const code = f.endsWith('.css')
    ? text.replace(/\/\*[\s\S]*?\*\//g, s => s.replace(/[^\n]/g, ' '))
    : text
        .replace(/\/\*[\s\S]*?\*\//g, s => s.replace(/[^\n]/g, ' '))
        .replace(/(^|[^:'"`])\/\/[^\n]*/g, (s, p) => p + ' '.repeat(s.length - p.length));

  if (f.endsWith('.css')) {
    for (const m of code.matchAll(/@apply\s+([^;]+);/g)) {
      const loc = { file: rel, line: lineAt(code, m.index) };
      for (const tok of m[1].split(/\s+/)) if (tok) classify(tok, loc);
    }
  } else {
    // Every string / template literal (multi-line too). ${...} parts of templates are dropped.
    for (const m of code.matchAll(/(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g)) {
      if (m[1] !== '`' && m[2].includes('\n')) continue;
      const body = m[2].replace(/\$\{[^}]*\}/g, ' ');
      if (!/[a-z]-/.test(body)) continue;
      let offset = m.index + 1;
      for (const tm of body.matchAll(/\S+/g)) {
        classify(tm[0], { file: rel, line: lineAt(code, offset + tm.index) });
      }
      void offset;
    }
    for (const m of code.matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
      offenders.inlineStyle.push({ code: m[1].replace(/\s+/g, ' ').trim().slice(0, 160), at: `${rel}:${lineAt(code, m.index)}` });
    }
  }

  if (!rel.endsWith('globals.css')) {
    for (const m of code.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\((?!var)[^)]*\)/g)) {
      if (/^#\d{1,3}$/.test(m[0])) continue;
      offenders.rawColorLiteral.push({ value: m[0], at: `${rel}:${lineAt(code, m.index)}` });
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Contrast (WCAG 2.x relative luminance) for the pairs the app actually renders
// ---------------------------------------------------------------------------------------------------------------
function hslToRgb(h, s, l) {
  s /= 100;
  l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map(v => v * 255);
}
function varRgb(name) {
  const v = CSS_VARS[name];
  if (!v) return null;
  const [h, s, l] = v.replace(/%/g, '').split(/\s+/).map(Number);
  return hslToRgb(h, s, l);
}
const mix = (fg, bg, a) => fg.map((c, i) => c * a + bg[i] * (1 - a));
const lum = rgb =>
  rgb
    .map(c => c / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((acc, c, i) => acc + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** "bg-muted/50 on card" → rgb composited over the given base */
function surface(spec, base = 'card') {
  const [name, alpha] = spec.split('/');
  const baseRgb = varRgb(base) ?? [255, 255, 255];
  const rgb = name === 'white' ? [255, 255, 255] : varRgb(name);
  if (!rgb) return null;
  return alpha ? mix(rgb, baseRgb, Number(alpha) / 100) : rgb;
}
const PAIRS = [
  // [text, surface, kind]  kind: text (4.5:1) | large (3:1) | ui (3:1)
  ['foreground', 'background', 'text'],
  ['muted-foreground', 'background', 'text'],
  ['muted-foreground', 'card', 'text'],
  ['muted-foreground', 'muted', 'text'],
  ['muted-foreground', 'muted/50', 'text'],
  ['muted-foreground/50', 'card', 'text'],
  ['muted-foreground/70', 'card', 'text'],
  ['primary', 'card', 'text'],
  ['primary', 'primary/10', 'text'],
  ['primary', 'primary/5', 'text'],
  ['primary-foreground', 'primary', 'text'],
  ['destructive', 'card', 'text'],
  ['destructive', 'destructive/10', 'text'],
  ['destructive-foreground', 'destructive', 'text'],
  ['success', 'card', 'text'],
  ['success', 'success/10', 'text'],
  ['success-foreground', 'success', 'text'],
  ['warning-text', 'card', 'text'],
  ['warning-text', 'warning/10', 'text'],
  ['warning-foreground', 'warning', 'text'],
  ['warning', 'card', 'text'], // text-warning is used as text (consultation-checklist)
  ['phase-preparation', 'phase-preparation/5', 'text'], // phase titles of the lifecycle tracker
  ['phase-passation', 'phase-passation/5', 'text'],
  ['phase-execution', 'phase-execution/10', 'text'],
  ['phase-payment', 'phase-payment/5', 'text'],
  ['muted-foreground', 'phase-execution/10', 'text'],
  ['info-text', 'card', 'text'],
  ['info-text', 'info/10', 'text'],
  ['info', 'card', 'text'],
  ['chart-2', 'card', 'text'],
  ['chart-2', 'chart-2/20', 'text'],
  ['chart-1', 'chart-1/20', 'text'],
  ['sidebar-foreground', 'sidebar-background', 'text'],
  ['input', 'card', 'ui'],
  ['border', 'card', 'ui'],
  ['ring', 'card', 'ui'],
];
const contrast = PAIRS.map(([fg, bg, kind]) => {
  const bgRgb = surface(bg);
  const [fn, fa] = fg.split('/');
  const fgBase = varRgb(fn);
  if (!bgRgb || !fgBase) return { fg, bg, kind, ratio: null };
  const fgRgb = fa ? mix(fgBase, bgRgb, Number(fa) / 100) : fgBase;
  const r = ratio(fgRgb, bgRgb);
  const need = kind === 'text' ? 4.5 : 3;
  return { fg, bg, kind, ratio: Math.round(r * 100) / 100, need, pass: r >= need };
});

// ---------------------------------------------------------------------------------------------------------------
// Rules written in Tokens.mdx, checked against usage
// ---------------------------------------------------------------------------------------------------------------
const flat = cat => Object.entries(cats[cat]).map(([value, e]) => ({ value, ...e }));
const ruleChecks = [
  {
    rule: 'Tokens.mdx: « N’utilisez jamais de couleur Tailwind brute »',
    violations: offenders.rawPaletteColor.length,
    sample: offenders.rawPaletteColor.slice(0, 6).map(o => `${o.token} @ ${o.at}`),
  },
  {
    rule: 'Tokens.mdx: ombres = shadow-sm (cartes) et shadow-lg (couches flottantes) uniquement',
    violations: flat('shadow').filter(s => !['shadow-sm', 'shadow-lg', 'shadow-none'].includes(s.value)).reduce((a, s) => a + s.count, 0),
    sample: flat('shadow')
      .filter(s => !['shadow-sm', 'shadow-lg', 'shadow-none'].includes(s.value))
      .map(s => `${s.value}×${s.count} e.g. ${s.locs[0]}`),
  },
  {
    rule: 'Tokens.mdx: rayons = rounded-lg (cartes) et rounded-md (boutons, champs) (+ rounded-full pour pastilles)',
    violations: flat('radius')
      .filter(s => !/^rounded(-[trblse]{1,2})?-(lg|md|full|none)$/.test(s.value))
      .reduce((a, s) => a + s.count, 0),
    sample: flat('radius')
      .filter(s => !/^rounded(-[trblse]{1,2})?-(lg|md|full|none)$/.test(s.value))
      .map(s => `${s.value}×${s.count} e.g. ${s.locs[0]}`),
  },
  {
    rule: 'Tokens.mdx: taille minimale 12 px (text-xs) — pas de text-[10px]/[11px]',
    violations: flat('fontSize').filter(s => /\[(\d+)px\]/.test(s.value) && Number(s.value.match(/\[(\d+)px\]/)[1]) < 12).reduce((a, s) => a + s.count, 0),
    sample: flat('fontSize')
      .filter(s => /^text-\[/.test(s.value))
      .map(s => `${s.value}×${s.count} e.g. ${s.locs[0]}`),
  },
];

// Defined-but-unused tokens
const unusedTokens = [...TOKEN_COLORS].filter(t => !usedColorTokens.has(t));
// Undocumented tokens (declared in config but never mentioned in Tokens.mdx)
const undocumented = [...TOKEN_COLORS].filter(t => !tokensMdx.includes(t.split('-')[0]));

// ---------------------------------------------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------------------------------------------
const result = {
  label: LABEL,
  generatedAt: new Date().toISOString(),
  filesScanned: files.length,
  tokens: {
    configColors: [...TOKEN_COLORS],
    cssVars: Object.keys(CSS_VARS),
    unusedColorTokens: unusedTokens,
    undocumentedColorTokens: undocumented,
  },
  distinct: {},
  categories: {},
  opacityByFamily,
  contrast,
  ruleChecks,
  offenders: Object.fromEntries(
    Object.entries(offenders).map(([k, v]) => [k, v])
  ),
};
for (const [cat, map] of Object.entries(cats)) {
  result.categories[cat] = Object.entries(map)
    .map(([value, e]) => ({ value, count: e.count, files: e.files.size, locs: e.locs }))
    .sort((a, b) => b.count - a.count);
  result.distinct[cat] = result.categories[cat].length;
}
result.distinct.opacitySteps = new Set(Object.values(opacityByFamily).flatMap(o => Object.keys(o))).size;
result.distinct.arbitraryValues = new Set(offenders.arbitraryValue.map(o => baseOf(o.token))).size;
result.distinct.rawPaletteColors = new Set(offenders.rawPaletteColor.map(o => baseOf(o.token))).size;
result.distinct.rawColorLiterals = new Set(offenders.rawColorLiteral.map(o => o.value)).size;

fs.mkdirSync(OUT, { recursive: true });
const outFile = path.join(OUT, `style-values.${LABEL}.json`);
fs.writeFileSync(outFile, JSON.stringify(result, null, 2));

// Markdown digest
const md = [];
md.push(`# Style values — ${LABEL}`, '', `Generated ${result.generatedAt} · ${files.length} files in src/ (tests, stories and docs excluded).`, '');
md.push('## Distinct values per category', '', '| Category | Distinct | Total uses |', '| --- | ---: | ---: |');
for (const [cat, list] of Object.entries(result.categories)) {
  md.push(`| ${cat} | ${list.length} | ${list.reduce((a, x) => a + x.count, 0)} |`);
}
md.push(
  `| opacity steps on colors | ${result.distinct.opacitySteps} | |`,
  `| arbitrary [..] values | ${result.distinct.arbitraryValues} | ${offenders.arbitraryValue.length} |`,
  `| raw palette colors | ${result.distinct.rawPaletteColors} | ${offenders.rawPaletteColor.length} |`,
  `| raw color literals | ${result.distinct.rawColorLiterals} | ${offenders.rawColorLiteral.length} |`,
  `| inline style objects | | ${offenders.inlineStyle.length} |`,
  ''
);
for (const cat of ['fontSize', 'fontWeight', 'lineHeight', 'tracking', 'radius', 'shadow', 'borderWidth', 'ringWidth', 'numeric']) {
  md.push(`### ${cat}`, '', result.categories[cat].map(x => `\`${x.value}\`×${x.count}`).join(' · ') || '—', '');
}
md.push('### spacing (all)', '', result.categories.spacing.map(x => `\`${x.value}\`×${x.count}`).join(' · '), '');
md.push('### color families (token or palette, all prefixes)', '', result.categories.colorFamily.map(x => `\`${x.value}\`×${x.count}`).join(' · '), '');
md.push('### opacity modifiers per color', '');
for (const [fam, o] of Object.entries(opacityByFamily).sort()) md.push(`- \`${fam}\`: ${Object.entries(o).sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => `/${k}×${v}`).join(' ')}`);
md.push('', '## Contrast of rendered pairs (light theme)', '', '| Text / UI | On | Ratio | Needs | |', '| --- | --- | ---: | ---: | --- |');
for (const c of contrast) md.push(`| ${c.fg} | ${c.bg} | ${c.ratio ?? '?'} | ${c.need ?? ''} | ${c.pass ? 'pass' : '**FAIL**'} |`);
md.push('', '## Rules from Tokens.mdx', '');
for (const r of ruleChecks) md.push(`- ${r.rule} — **${r.violations}** violations${r.sample.length ? `\n  - ${r.sample.join('\n  - ')}` : ''}`);
md.push('', '## Tokens', '', `- Unused color tokens: ${unusedTokens.map(t => `\`${t}\``).join(', ') || '—'}`, `- Not described in Tokens.mdx: ${undocumented.map(t => `\`${t}\``).join(', ') || '—'}`, '');
md.push('## Arbitrary values', '');
const arbGroups = {};
for (const o of offenders.arbitraryValue) (arbGroups[baseOf(o.token)] ??= []).push(o.at);
for (const [tok, at] of Object.entries(arbGroups).sort((a, b) => b[1].length - a[1].length)) md.push(`- \`${tok}\`×${at.length} — ${at.slice(0, 4).join(', ')}`);
md.push('', '## Raw palette colors', '');
const palGroups = {};
for (const o of offenders.rawPaletteColor) (palGroups[baseOf(o.token)] ??= []).push(o.at);
for (const [tok, at] of Object.entries(palGroups).sort((a, b) => b[1].length - a[1].length)) md.push(`- \`${tok}\`×${at.length} — ${at.slice(0, 4).join(', ')}`);
md.push('', '## Raw color literals', '');
for (const o of offenders.rawColorLiteral) md.push(`- \`${o.value}\` — ${o.at}`);
md.push('', '## Inline styles', '');
for (const o of offenders.inlineStyle) md.push(`- ${o.at} — \`${o.code}\``);
if (offenders.unknownColorToken.length) {
  md.push('', '## Color-like classes that match no token (likely dead classes)', '');
  for (const o of offenders.unknownColorToken) md.push(`- \`${o.token}\` — ${o.at}`);
}
fs.writeFileSync(path.join(OUT, `style-values.${LABEL}.md`), md.join('\n') + '\n');

console.log(`Scanned ${files.length} files → ${path.relative(ROOT, outFile)} (+ .md)\n`);
for (const [cat, n] of Object.entries(result.distinct)) console.log(`${cat.padEnd(18)} ${String(n).padStart(4)} distinct`);
console.log(`\ncontrast failures: ${contrast.filter(c => c.pass === false).map(c => `${c.fg} on ${c.bg} ${c.ratio}`).join('; ') || 'none'}`);
for (const [k, v] of Object.entries(offenders)) console.log(`${k}: ${v.length}`);
