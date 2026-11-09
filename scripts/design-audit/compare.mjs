#!/usr/bin/env node
/**
 * Before/after proof: distinct values in the source and in the rendered pages, problems per rule (DOM checks + axe on
 * every capture), and test:a11y. Writes docs/design-audit/out/compare.{json,md}.
 *
 * Usage: node scripts/design-audit/compare.mjs
 * Needs: style-values.{before,after}.json, out/{before,after}/inventory.json, out/a11y-{before,after}.json
 */
import fs from 'node:fs';
import path from 'node:path';

const D = path.resolve('docs/design-audit');
const O = path.join(D, 'out');
const read = p => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
const src = { before: read(path.join(D, 'style-values.before.json')), after: read(path.join(D, 'style-values.after.json')) };
const inv = { before: read(path.join(O, 'before', 'inventory.json')), after: read(path.join(O, 'after', 'inventory.json')) };
const a11y = { before: read(path.join(O, 'a11y-before.json')), after: read(path.join(O, 'a11y-after.json')) };

const md = ['# Before / after', ''];
const row = (label, b, a) => `| ${label} | ${b ?? '—'} | ${a ?? '—'} | ${typeof b === 'number' && typeof a === 'number' ? (a - b > 0 ? `+${a - b}` : a - b) : ''} |`;

if (src.before && src.after) {
  md.push('## Distinct values in the source (`src/`, excluding tests/stories)', '', '| | Before | After | Δ |', '| --- | ---: | ---: | ---: |');
  const keys = ['fontSize', 'fontWeight', 'lineHeight', 'tracking', 'color', 'opacitySteps', 'shadow', 'radius', 'borderWidth', 'spacing', 'arbitraryValues', 'rawPaletteColors', 'rawColorLiterals'];
  for (const k of keys) md.push(row(k, src.before.distinct[k], src.after.distinct[k]));
  md.push(row('raw palette uses', src.before.offenders.rawPaletteColor.length, src.after.offenders.rawPaletteColor.length));
  md.push(row('arbitrary value uses', src.before.offenders.arbitraryValue.length, src.after.offenders.arbitraryValue.length));
  md.push('');
}

if (inv.before && inv.after) {
  md.push(
    '## Distinct values actually rendered (all captures, computed styles)',
    '',
    `Captures: ${inv.before.screens} before, ${inv.after.screens} after.`,
    '',
    '| | Before | After | Δ |',
    '| --- | ---: | ---: | ---: |'
  );
  for (const k of Object.keys(inv.before.census)) {
    md.push(row(k, Object.keys(inv.before.census[k]).length, Object.keys(inv.after.census[k] ?? {}).length));
  }
  md.push('');
  md.push('## Problems found on screen (rule × element, DOM checks + axe)', '', '| Rule | Before | After | Δ |', '| --- | ---: | ---: | ---: |');
  const rules = new Set([...inv.before.problems.map(p => p.rule), ...inv.after.problems.map(p => p.rule)]);
  const count = (list, r) => list.filter(p => p.rule === r).length;
  const sev = {};
  for (const p of [...inv.before.problems, ...inv.after.problems]) sev[p.rule] = p.severity;
  const order = { high: 0, medium: 1, low: 2 };
  for (const r of [...rules].sort((a, b) => order[sev[a]] - order[sev[b]] || a.localeCompare(b))) {
    md.push(row(`${sev[r]} · \`${r}\``, count(inv.before.problems, r), count(inv.after.problems, r)));
  }
  md.push(row('**total**', inv.before.problems.length, inv.after.problems.length));
  const screensWith = (list, r) => new Set(list.filter(p => p.rule === r).flatMap(p => p.screens)).size;
  md.push('', `Captures that scroll sideways: ${screensWith(inv.before.problems, 'overflows-viewport')} → ${screensWith(inv.after.problems, 'overflows-viewport')}.`, '');
}

if (a11y.before && a11y.after) {
  md.push('## `npm run test:a11y` (axe WCAG 2.1 AA, against the committed baseline)', '', '| | Before | After |', '| --- | ---: | ---: |');
  md.push(`| tests passed | ${a11y.before.passed} | ${a11y.after.passed} |`);
  md.push(`| tests failed | ${a11y.before.failed} | ${a11y.after.failed} |`);
  md.push(`| violating elements | ${a11y.before.totalViolatingElements} | ${a11y.after.totalViolatingElements} |`);
  md.push('', '| Page | Before | After |', '| --- | --- | --- |');
  const pages = new Set([...Object.keys(a11y.before.pages), ...Object.keys(a11y.after.pages)]);
  const fmt = o => (o && Object.keys(o).length ? Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') : '0');
  for (const p of [...pages].sort()) md.push(`| ${p} | ${fmt(a11y.before.pages[p])} | ${fmt(a11y.after.pages[p])} |`);
  md.push('');
}

fs.writeFileSync(path.join(O, 'compare.md'), md.join('\n') + '\n');
fs.writeFileSync(path.join(O, 'compare.json'), JSON.stringify({ src, a11y }, null, 1));
console.log(md.join('\n'));
