#!/usr/bin/env node
/**
 * Summarises a `test:a11y` run log (list reporter) into violation counts per page and rule, so a before/after
 * comparison does not depend on e2e/a11y-baseline.json.
 * Usage: node scripts/design-audit/a11y-summary.mjs <run.log> <out.json>
 */
import fs from 'node:fs';
const [input, output] = process.argv.slice(2);
const text = fs.readFileSync(input, 'utf8').replace(/\x1b\[[0-9;]*m/g, '');
const out = {};
let key = null;
let rule = null;
for (const line of text.split(/\r?\n/)) {
  if (/^\s+[+-]/.test(line) || line.includes('${key}')) continue; // diff echo and source excerpt
  const k = line.match(/New WCAG 2\.1 AA violations on ([^:]+):/);
  if (k) { key = k[1]; out[key] ??= {}; rule = null; continue; }
  const r = line.match(/^\s+([a-z0-9-]+) \((critical|serious|moderate|minor)\):/);
  if (r && key) { rule = r[1]; continue; }
  const n = line.match(/^\s+(\d+) element\(s\), baseline/);
  if (n && key && rule) { out[key][rule] = Number(n[1]); rule = null; }
}
const passed = (text.match(/^\s+(\d+) passed/m) ?? [])[1] ?? '0';
const failed = (text.match(/^\s+(\d+) failed/m) ?? [])[1] ?? '0';
const total = Object.values(out).reduce((a, v) => a + Object.values(v).reduce((x, y) => x + y, 0), 0);
fs.writeFileSync(output, JSON.stringify({ passed: Number(passed), failed: Number(failed), totalViolatingElements: total, pages: out }, null, 1));
console.log(`passed ${passed}, failed ${failed}, ${total} violating elements`);
for (const [p, v] of Object.entries(out)) console.log(p.padEnd(20), JSON.stringify(v));
