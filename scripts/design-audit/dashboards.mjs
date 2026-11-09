#!/usr/bin/env node
/**
 * Screenshots /dashboard for every role with a dashboard (Admin, ST, SM, CE, SB), plus the SM board and the Admin
 * reports, at 375 and 1440 px, waiting for the
 * lists to load, and runs axe (WCAG 2.2 A/AA) on each. Usage: node scripts/design-audit/dashboards.mjs [--label x]
 * Needs the dev server and the local API (see .env.test.local). Output: docs/design-audit/out/dashboards-<label>/
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local'), quiet: true });
const args = process.argv.slice(2);
const LABEL = args.includes('--label') ? args[args.indexOf('--label') + 1] : 'after';
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
const OUT = path.resolve(process.cwd(), 'docs/design-audit/out', `dashboards-${LABEL}`);
const ROLES = ['ADMIN', 'ST', 'SM', 'CE', 'SB'];
/** The views moved off the home pages: [role, path, file name] */
const EXTRA = [
  ['SM', '/daos?vue=etapes', 'sm-board'],
  ['ADMIN', '/reports', 'admin-reports'],
  ['ADMIN', '/reports/delais', 'admin-reports-delais'],
];
const WIDTHS = [1440, 375];

async function token(role) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env[`TEST_USER_${role}_EMAIL`], password: process.env[`TEST_USER_${role}_PASSWORD`] }),
  });
  if (!r.ok) throw new Error(`login ${role}: ${r.status}`);
  return (await r.json()).token;
}

function storageState(t) {
  const host = new URL(BASE).hostname;
  return {
    cookies: [{ name: 'token', value: t, domain: host, path: '/', expires: Math.floor(Date.now() / 1000) + 86400, httpOnly: false, secure: false, sameSite: 'Lax' }],
    origins: [{ origin: BASE, localStorage: [{ name: 'token', value: t }, { name: 'auth-storage', value: JSON.stringify({ state: { token: t }, version: 0 }) }] }],
  };
}

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const report = {};
const SHOTS = [...ROLES.map(r => [r, '/dashboard', r.toLowerCase()]), ...EXTRA];
const tokens = {};
for (const [role, route, name] of SHOTS) {
  const t = (tokens[role] ??= await token(role));
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, storageState: storageState(t) });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1', { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const file = `${name}@${width}.png`;
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    report[file] = {
      sidewaysScroll: scrollWidth > width ? scrollWidth : false,
      h1: await page.$$eval('h1', hs => hs.map(h => h.textContent)),
      axe: axe.violations.map(v => ({ id: v.id, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map(n => n.target.join(' ')) })),
      errors: errors.filter(e => !/Download the React DevTools/.test(e)).slice(0, 5),
    };
    await context.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
