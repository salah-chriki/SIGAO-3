#!/usr/bin/env node
/**
 * Design-token guard: fails when code in src/ bypasses the design system (see src/docs/design-system/Tokens.mdx).
 *
 *   npm run lint:tokens            list violations, exit 1 if any
 *   npm run lint:tokens -- --json  machine-readable output
 *
 * Banned outside src/components/ui (the primitives own their fine-tuning):
 *   - arbitrary values  text-[13px], px-[49px], shadow-[…], bg-[#…]   (layout escapes are whitelisted, see ALLOWED_ARBITRARY)
 *   - raw Tailwind palette  text-red-500, bg-blue-50, bg-white…        → role tokens (destructive, primary-subtle, card…)
 *   - opacity on a colour   bg-primary/10, border-info/30              → -subtle / -border / -hover tokens
 *   - chart/phase colours as text  text-chart-2, text-phase-*          → charts and dots only
 *   - half steps off the 4 px grid  gap-1.5, py-0.5, mt-2.5            → 1, 2, 3
 *   - hex / rgb() / hsl() literals, and colours or sizes in style={{}}
 * Everywhere (primitives included): raw palette, hex literals.
 *
 * Escape hatch, for a reviewed exception only: put `design-token-ignore: <reason>` in a comment on the line or the
 * line above.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const JSON_OUT = process.argv.includes('--json');
const SKIP = /__tests__|[\\/]test[\\/]|test-data|\.test\.|\.spec\.|[\\/]docs[\\/]design-system[\\/]/;
const UI = /[\\/]components[\\/]ui[\\/]/;

// Layout escapes that have no token on purpose (computed or one-of-a-kind geometry)
const ALLOWED_ARBITRARY = [
  /^(grid-cols|grid-rows|col-span|row-span)-\[/, // grid templates
  /^(max-h|min-h|h)-\[(calc\()?[\d.]+(vh|dvh|svh)/, // viewport heights
  /^(max-h|min-h|h|w|min-w|max-w)-\[calc\(100(dvh|vh|vw|%)/, // viewport-relative calc
  /^[\w-]+-\[var\(--radix-/, // Radix-provided sizes
  /^z-\[\d+\]$/,
  /^\[[\w-]+:[^\]]+\]$/, // arbitrary properties like [overflow-wrap:anywhere]
];
const PALETTE =
  /^(text|bg|border|border-[xytrblse]|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900|950)(\/\d+)?$/;
const WHITE_BLACK = /^(text|bg|border|ring|fill|stroke|from|via|to)-(white|black)(\/\d+)?$/;
const OPACITY = /^(text|bg|border|border-[xytrblse]|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder)-([a-z]+(?:-[a-z]+)*)\/\d+$/;
// amber (--warning) as text is 2.1:1: warning-coloured text uses text-warning-text
const CHART_TEXT = /^text-(chart-\d|phase-[a-z]+|warning)$/;
const HALF = /^-?(p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(0\.5|1\.5|2\.5|3\.5)$/;
const VARIANTS = /:(?![^[]*\])/;

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|jsx?)$/.test(e.name) && !SKIP.test(p)) acc.push(p);
  }
  return acc;
}

const violations = [];
const WORD = /([\s"'`{}]|^)([^\s"'`{}]+)(?=[\s"'`{}]|$)/g;

for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const inUi = UI.test(file);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/design-token-ignore/.test(line) || /design-token-ignore/.test(lines[i - 1] ?? '')) return;
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
    const at = `${rel}:${i + 1}`;
    for (const m of code.matchAll(WORD)) {
      const word = m[2];
      if (!word.includes('-') && !word.includes('[')) continue;
      const base = word.split(VARIANTS).pop().replace(/^!/, '');
      if (!/^-?[a-z[]/.test(base)) continue;
      let rule = null;
      if (PALETTE.test(base)) rule = 'raw-palette';
      else if (!inUi && WHITE_BLACK.test(base)) rule = 'raw-palette';
      else if (
        !inUi &&
        // a Tailwind arbitrary value (prefix-[value]) or property ([prop:value]) — not JS indexing like deps[0]
        (/^-?[a-z][\w-]*-\[[^\]]+\]$/.test(base) || /^\[[a-z-]+:[^\]]+\]$/.test(base)) &&
        !ALLOWED_ARBITRARY.some(r => r.test(base))
      )
        rule = 'arbitrary-value';
      else if (!inUi && OPACITY.test(base)) rule = 'colour-opacity';
      else if (!inUi && CHART_TEXT.test(base)) rule = 'chart-colour-as-text';
      else if (!inUi && HALF.test(base)) rule = 'off-grid-spacing';
      // not in the scale (theme replaces Tailwind defaults): these classes would silently render nothing
      // (bare `rounded` renders 4 px but hides the choice: name the step, rounded-sm/md/lg, so the role is readable)
      else if (/^(shadow|shadow-(md|xl|2xl|inner)|text-([4-9]xl)|font-(bold|extrabold|black|light|thin)|rounded(-[trblse]{1,2})?|rounded(-[trblse]{1,2})?-(xl|2xl|3xl))$/.test(base)) rule = 'off-scale';
      if (rule) violations.push({ rule, value: word, at });
    }
    if (!/globals\.css$/.test(rel)) {
      for (const m of code.matchAll(/(?<![\w&])#[0-9a-fA-F]{6}\b|(?<![\w&])#[0-9a-fA-F]{3}\b|\brgba?\(\s*\d|\bhsla?\(\s*\d/g))
        violations.push({ rule: 'colour-literal', value: m[0], at });
    }
    const style = code.match(/style=\{\{([^}]*)\}\}/);
    if (style && !inUi && /(#[0-9a-f]{3,6}|rgb|hsl\(\d|\d+px|fontSize|color\s*:|background|margin|padding)/i.test(style[1]))
      violations.push({ rule: 'inline-style', value: style[1].trim().slice(0, 80), at });
  });
}

if (JSON_OUT) {
  console.log(JSON.stringify(violations, null, 1));
} else if (violations.length) {
  const byRule = {};
  for (const v of violations) (byRule[v.rule] ??= []).push(v);
  for (const [rule, list] of Object.entries(byRule)) {
    console.error(`\n${rule} (${list.length})`);
    for (const v of list) console.error(`  ${v.at}  ${v.value}`);
  }
  console.error(`\n${violations.length} design-token violation(s). See src/docs/design-system/Tokens.mdx.`);
} else {
  console.log('Design tokens: no violations.');
}
process.exitCode = violations.length ? 1 : 0;
export { violations };
