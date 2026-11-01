// Bundle-size budget per route (perf engagement Phase 7, SIGAO-API/perf/REPORT.md). Run after `next build`:
//   node scripts/perf/check-bundle-budgets.mjs [distDir]      (npm run check:bundle)
//
// "First Load JS" is computed the way `next build` prints it: the gzipped size of the JS files the route's page
// entry loads (.next/app-build-manifest.json). Checked against the build table: /login 155.9 vs 156 kB,
// /dao/new 219.6 vs 220 kB, /daos 202.1 vs 202 kB. Budgets are in budgets.json (the size at the end of the engagement + 5 %).
// Fails when a route is over budget, or when a page has no budget yet (give a new page one).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] ?? path.join(here, '../../.next'));
const budgets = JSON.parse(fs.readFileSync(path.join(here, 'budgets.json'), 'utf8')).firstLoadJsKb;
const pages = JSON.parse(fs.readFileSync(path.join(dist, 'app-build-manifest.json'), 'utf8')).pages;

const kb = files =>
  files
    .filter(f => f.endsWith('.js'))
    .reduce((sum, f) => sum + zlib.gzipSync(fs.readFileSync(path.join(dist, f)), { level: 9 }).length, 0) / 1000;

const routes = Object.keys(pages)
  .filter(k => k.endsWith('/page'))
  .map(k => k.slice(0, -'/page'.length) || '/');
let failed = 0;
console.log('route'.padEnd(26), 'First Load JS'.padStart(14), 'budget'.padStart(9));
for (const route of routes.sort()) {
  const size = kb(pages[route === '/' ? '/page' : `${route}/page`]);
  const budget = budgets[route];
  const verdict = budget === undefined ? 'NO BUDGET' : size > budget ? 'OVER' : 'ok';
  if (verdict !== 'ok') failed++;
  console.log(
    route.padEnd(26),
    `${size.toFixed(1)} kB`.padStart(14),
    budget === undefined ? '–'.padStart(9) : `${budget} kB`.padStart(9),
    verdict
  );
}
for (const route of Object.keys(budgets).filter(r => !routes.includes(r))) {
  console.log(`${route}: budgeted but not in the build (remove its budget if the page was deleted)`);
  failed++;
}
console.log(failed ? `\n${failed} route(s) failed the bundle budget` : '\nall routes within their bundle budget');
process.exit(failed ? 1 : 0);
