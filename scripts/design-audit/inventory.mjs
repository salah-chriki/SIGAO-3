#!/usr/bin/env node
/**
 * Turns docs/design-audit/out/<label>/rendered.json (rendered-DOM checks + axe on every screen and width) into one
 * problem inventory: every rule, every screen it appears on, the elements involved and — when the element's classes
 * can be found in src/ — the file:line that renders it.
 *
 * Usage: node scripts/design-audit/inventory.mjs [--label before]
 * Writes docs/design-audit/out/<label>/inventory.json and inventory.md
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const LABEL = args.includes('--label') ? args[args.indexOf('--label') + 1] : 'before';
const DIR = path.resolve('docs/design-audit/out', LABEL);
const rendered = JSON.parse(fs.readFileSync(path.join(DIR, 'rendered.json'), 'utf8'));

// --- index src/ lines for class lookup ---------------------------------------------------------------------------
const SRC_LINES = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (!/node_modules|__tests__|test-data/.test(p)) walk(p);
    } else if (/\.(tsx|ts)$/.test(e.name) && !/\.(test|spec|stories)\./.test(e.name)) {
      const rel = path.relative(process.cwd(), p).replace(/\\/g, '/');
      fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((t, i) => SRC_LINES.push({ at: `${rel}:${i + 1}`, t }));
    }
  }
})(path.resolve('src'));

const cache = new Map();
/** Source lines containing every class of the element (from the last selector segment). */
function locate(selector) {
  const last = selector.split(' > ').pop() ?? '';
  const classes = last.split('.').slice(1).map(c => c.replace(/\\/g, '')).filter(c => c.length > 2 && !/^radix|^_/.test(c));
  if (classes.length < 2) return [];
  const key = classes.join(' ');
  if (cache.has(key)) return cache.get(key);
  const hits = SRC_LINES.filter(l => classes.every(c => l.t.includes(c))).map(l => l.at);
  const res = hits.length <= 4 ? hits : hits.slice(0, 3).concat(`(+${hits.length - 3})`);
  cache.set(key, res);
  return res;
}

// --- rules: meaning, category, severity ---------------------------------------------------------------------------
const RULES = {
  'overflows-viewport': ['Layout/reflow', 'high', 'Content wider than the screen: the page scrolls sideways (WCAG 1.4.10)'],
  'glyph-clipped': ['Typography', 'high', 'Line height shorter than the glyphs inside a clipping box: accents/descenders cut'],
  'text-truncated': ['Typography', 'medium', 'Text cut with an ellipsis'],
  'text-below-12px': ['Typography', 'medium', 'Text rendered below 12 px'],
  'table-text-below-14px': ['Typography', 'medium', 'Table content below 14 px (Tokens.mdx: data text ≥ 14 px)'],
  'digits-proportional': ['Numbers', 'medium', 'Amount in a table without fixed-width digits'],
  'number-not-right-aligned': ['Numbers', 'medium', 'Amount in a table not right-aligned'],
  'off-grid-spacing': ['Spacing', 'low', 'Spacing value not on the 4 px grid'],
  'target-below-24px': ['Interaction', 'high', 'Control smaller than 24×24 px (WCAG 2.5.8)'],
  'disabled-by-opacity': ['States', 'medium', 'Disabled state shown only by lowering opacity'],
  'no-accessible-name': ['Accessibility', 'high', 'Control with no accessible name'],
  'popup-trigger-not-focusable': ['Accessibility', 'high', 'Menu trigger that keyboard users cannot reach'],
  'no-h1': ['Hierarchy', 'medium', 'Page without h1'],
  'several-h1': ['Hierarchy', 'medium', 'Several h1 on one page'],
  'heading-level-skipped': ['Hierarchy', 'low', 'Heading level skipped'],
  'heading-sizes-vary': ['Hierarchy', 'medium', 'Same heading level rendered at different sizes'],
  'copy-missing-accent': ['Copy', 'low', 'Missing accent'],
  'copy-mixed-apostrophes': ['Copy', 'low', "Mixed ' and ’ apostrophes"],
  'copy-three-dots': ['Copy', 'low', '"..." instead of "…"'],
  'copy-title-case': ['Copy', 'low', 'Title Case in French (sentence case expected)'],
  'copy-mixed-empty-markers': ['Copy', 'low', 'Different empty-cell markers in one page'],
};
const AXE_SEVERITY = { critical: 'high', serious: 'high', moderate: 'medium', minor: 'low' };

const problems = new Map();
const keyOf = (rule, where) => `${rule}§${where}`;
for (const shot of rendered) {
  const screen = `${shot.id}@${shot.width}`;
  for (const i of shot.issues) {
    const where = i.rule.startsWith('copy-') || ['no-h1', 'several-h1', 'heading-sizes-vary'].includes(i.rule) ? i.detail : i.selector.split(' > ').pop();
    const k = keyOf(i.rule, where);
    const p =
      problems.get(k) ??
      { source: 'check', rule: i.rule, where, category: RULES[i.rule]?.[0] ?? 'Other', severity: i.severity ?? RULES[i.rule]?.[1] ?? 'low', meaning: RULES[i.rule]?.[2] ?? i.rule, screens: new Set(), samples: new Set(), selector: i.selector, details: new Set() };
    p.screens.add(screen);
    if (i.text) p.samples.add(i.text.slice(0, 80));
    if (i.detail) p.details.add(i.detail);
    problems.set(k, p);
  }
  for (const a of shot.axe ?? []) {
    for (const t of a.targets) {
      const k = keyOf(`axe:${a.rule}`, t.target);
      const p =
        problems.get(k) ??
        { source: 'axe', rule: `axe:${a.rule}`, where: t.target, category: 'Accessibility (axe)', severity: AXE_SEVERITY[a.impact] ?? 'medium', meaning: a.help, screens: new Set(), samples: new Set(), selector: t.target, details: new Set() };
      p.screens.add(screen);
      if (t.summary) p.details.add(t.summary);
      problems.set(k, p);
    }
  }
}

const list = [...problems.values()].map(p => ({
  ...p,
  screens: [...p.screens],
  samples: [...p.samples].slice(0, 4),
  details: [...p.details].slice(0, 4),
  files: locate(p.selector),
}));
const sevRank = { high: 0, medium: 1, low: 2 };
list.sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || b.screens.length - a.screens.length);

// Census of rendered values, merged across all screens
const census = {};
for (const shot of rendered) for (const [cat, vals] of Object.entries(shot.census)) for (const [v, n] of Object.entries(vals)) ((census[cat] ??= {})[v] = (census[cat][v] ?? 0) + n);

fs.writeFileSync(path.join(DIR, 'inventory.json'), JSON.stringify({ label: LABEL, screens: rendered.length, problems: list, census }, null, 1));

// Markdown: grouped by rule, then by element
const md = [`# Problem inventory — ${LABEL}`, '', `${rendered.length} screen×width combinations · ${list.length} distinct problems (rule × element).`, ''];
const byRule = {};
for (const p of list) (byRule[p.rule] ??= []).push(p);
md.push('| Severity | Category | Rule | Distinct elements | Screens |', '| --- | --- | --- | ---: | ---: |');
for (const [rule, ps] of Object.entries(byRule).sort((a, b) => sevRank[a[1][0].severity] - sevRank[b[1][0].severity] || b[1].length - a[1].length)) {
  md.push(`| ${ps[0].severity} | ${ps[0].category} | ${ps[0].meaning} \`${rule}\` | ${ps.length} | ${new Set(ps.flatMap(p => p.screens)).size} |`);
}
md.push('', '## Rendered values (all screens)', '');
for (const [cat, vals] of Object.entries(census)) md.push(`- **${cat}** (${Object.keys(vals).length}): ${Object.entries(vals).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([v, n]) => `\`${v}\`×${n}`).join(' · ')}`);
for (const [rule, ps] of Object.entries(byRule)) {
  md.push('', `## ${ps[0].meaning} — \`${rule}\` (${ps[0].severity})`, '');
  for (const p of ps.slice(0, 60)) {
    md.push(`- \`${p.where.slice(0, 110)}\`${p.files.length ? ` → ${p.files.join(', ')}` : ''}  `);
    md.push(`  ${p.samples.length ? `« ${p.samples.join(' » · « ')} » ` : ''}${p.details.length ? `— ${p.details.join('; ')} ` : ''}— ${p.screens.length} screens: ${p.screens.slice(0, 6).join(', ')}${p.screens.length > 6 ? '…' : ''}`);
  }
  if (ps.length > 60) md.push(`- … ${ps.length - 60} more in inventory.json`);
}
fs.writeFileSync(path.join(DIR, 'inventory.md'), md.join('\n') + '\n');
console.log(`inventory: ${list.length} problems across ${Object.keys(byRule).length} rules → ${path.relative(process.cwd(), DIR)}/inventory.{json,md}`);
