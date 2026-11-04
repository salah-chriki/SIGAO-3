// LCP and accessibility budgets per page with Lighthouse (perf engagement Phase 7, SIGAO-API/perf/REPORT.md).
//   PERF_PASSWORD=... node scripts/perf/lighthouse-budgets.mjs [outDir]      (npm run check:lighthouse)
//
// Pages and budgets are in budgets.json; a page's own `lcpMs` is a ratchet for a page known to be over the budget
// (it may only go down; see its `why`). Each page is loaded `runs` times in a fresh browser; the median LCP must
// be within the budget (the Phase 0 method: production build, desktop, no throttling), and the median accessibility
// score must reach `a11yMinScore` (a page's own `a11yMinScore` is a ratchet for a page known to be under it). Signed-in pages get the
// same token storage the e2e helpers and perf/scripts/journeys.mjs use, written before the app's scripts run.
// Lighthouse needs no other tool here: it drives the page itself through puppeteer-core (its own dependency),
// on Playwright's Chromium unless CHROME_PATH is set. @lhci/cli isn't used because its sign-in hook needs the
// full puppeteer download; the assertion it would make is the one below.
//
// Env: BASE_URL (http://localhost:3000), API_URL (http://localhost:5010/api), PERF_PASSWORD (the perf users'
// password), FLAGS='{"SESSION_BOOTSTRAP":true}' to set window.__SIGAO_FLAGS__ when the build doesn't have a flag.
// Writes one Lighthouse JSON report per run and SUMMARY.md to outDir (default .lighthouse/). Exit 1 = over budget.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import lighthouse from 'lighthouse';
import puppeteer from 'puppeteer-core';
import { chromium } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const {
  lcpMs,
  a11yMinScore = 0.95,
  runs,
  pages,
} = JSON.parse(fs.readFileSync(path.join(here, 'budgets.json'), 'utf8')).lighthouse;
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const API = process.env.API_URL ?? 'http://localhost:5010/api';
const FLAGS = process.env.FLAGS ? JSON.parse(process.env.FLAGS) : null;
const outDir = path.resolve(process.argv[2] ?? path.join(here, '../../.lighthouse'));
fs.mkdirSync(outDir, { recursive: true });

const SETTINGS = {
  output: 'json',
  logLevel: 'error',
  onlyCategories: ['performance', 'accessibility'],
  formFactor: 'desktop',
  screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
  throttlingMethod: 'provided',
  disableStorageReset: true, // keep the token written below
};

async function apiLogin(email) {
  if (!process.env.PERF_PASSWORD) throw new Error('PERF_PASSWORD is required for signed-in pages');
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: process.env.PERF_PASSWORD }),
  });
  if (!res.ok) throw new Error(`login ${email}: ${res.status}`);
  return (await res.json()).token;
}

async function measure(spec, token) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? chromium.executablePath(),
    headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });
  try {
    const page = await browser.newPage();
    if (token) {
      const url = new URL(BASE);
      await browser.setCookie({ name: 'token', value: token, domain: url.hostname, path: '/', sameSite: 'Lax' });
    }
    await page.evaluateOnNewDocument(
      (origin, token, flags) => {
        if (location.origin !== origin) return;
        if (flags) window.__SIGAO_FLAGS__ = flags;
        if (token) {
          localStorage.setItem('token', token);
          localStorage.setItem('auth-storage', JSON.stringify({ state: { token }, version: 0 }));
        }
      },
      BASE,
      token ?? null,
      FLAGS
    );
    const { lhr, report } = await lighthouse(`${BASE}${spec.path}`, SETTINGS, undefined, page);
    const finalUrl = new URL(lhr.finalDisplayedUrl).pathname;
    if (finalUrl !== spec.path) throw new Error(`${spec.name}: ended on ${finalUrl} (signed out?)`);
    if (lhr.runtimeError) throw new Error(`${spec.name}: ${lhr.runtimeError.message}`);
    return { lhr, report };
  } finally {
    await browser.close();
  }
}

const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const rows = [];
let failed = 0;
for (const spec of pages) {
  const lcps = [];
  const tbts = [];
  const a11yScores = [];
  const a11yFailures = new Set();
  for (let i = 1; i <= runs; i++) {
    // a fresh token per run, so a run never reuses another's session
    const { lhr, report } = await measure(spec, spec.user ? await apiLogin(spec.user) : null);
    fs.writeFileSync(path.join(outDir, `${spec.name}-${i}.report.json`), report);
    lcps.push(Math.round(lhr.audits['largest-contentful-paint'].numericValue));
    tbts.push(Math.round(lhr.audits['total-blocking-time'].numericValue));
    a11yScores.push(lhr.categories.accessibility.score);
    // The audits that cost points, to say what to fix
    for (const ref of lhr.categories.accessibility.auditRefs) {
      const audit = lhr.audits[ref.id];
      if (ref.weight > 0 && audit.score !== null && audit.score < 1) a11yFailures.add(ref.id);
    }
  }
  const lcp = median(lcps);
  const budget = spec.lcpMs ?? lcpMs;
  const a11y = median(a11yScores);
  const a11yMin = spec.a11yMinScore ?? a11yMinScore;
  const lcpOk = lcp <= budget;
  const a11yOk = a11y >= a11yMin;
  const ok = lcpOk && a11yOk;
  if (!ok) failed++;
  const failing = a11yFailures.size ? ` (${[...a11yFailures].join(', ')})` : '';
  const a11yCell = `${Math.round(a11y * 100)} / ${Math.round(a11yMin * 100)}${a11yOk ? '' : ' **UNDER**'}${failing}`;
  rows.push(
    `| ${spec.name} | \`${spec.path}\` | ${spec.user ?? '–'} | **${lcp}** (${lcps.join(', ')}) | ${median(tbts)} | ${budget}${spec.lcpMs ? ' (ratchet)' : ''} | ${a11yCell} | ${ok ? 'ok' : lcpOk ? '**A11Y**' : '**OVER**'} |`
  );
  console.log(
    `${spec.name.padEnd(16)} LCP median ${String(lcp).padStart(5)} ms (runs ${lcps.join(', ')})  TBT ${median(tbts)} ms  budget ${budget}  a11y ${Math.round(a11y * 100)}/${Math.round(a11yMin * 100)}  ${ok ? 'ok' : !lcpOk ? 'OVER' : 'A11Y UNDER'}${failing}`
  );
}

const summary = [
  `# Lighthouse budgets: LCP and accessibility`,
  '',
  `${new Date().toISOString()} · ${BASE} · flags ${FLAGS ? JSON.stringify(FLAGS) : 'from the build'} · desktop, no throttling · median of ${runs} runs`,
  '',
  '| page | path | user | LCP ms, median (runs) | TBT ms | budget ms | accessibility score / min (failing audits) | |',
  '|---|---|---|---:|---:|---:|---|---|',
  ...rows,
  '',
  'TBT is reported, not budgeted: INP needs real interactions and is measured by perf/scripts/journeys.mjs.',
  'Accessibility: Lighthouse runs a subset of axe on the loaded page. The full WCAG 2.1 AA check, with form errors',
  'and dialogs, is the e2e suite (npm run test:a11y).',
  '',
].join('\n');
fs.writeFileSync(path.join(outDir, 'SUMMARY.md'), summary);
console.log(
  failed
    ? `\n${failed} page(s) over the LCP budget or under the accessibility score`
    : '\nall pages within the LCP and accessibility budgets'
);
process.exit(failed ? 1 : 0);
