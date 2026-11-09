#!/usr/bin/env node
/**
 * Read-only live checks for the list and award changes (2026-11-09): opens pages and dialogs, cancels, saves nothing.
 *   node scripts/ux-audit/list-award-checks.mjs   (from SIGAO-3, dev server + local API up)
 * Output: docs/design-audit/out/workflow-checks/list-award.json and screenshots.
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { chromium } from '@playwright/test';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local'), quiet: true });
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
const OUT = path.resolve(process.cwd(), 'docs/design-audit/out/workflow-checks');
fs.mkdirSync(OUT, { recursive: true });

async function token(role) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env[`TEST_USER_${role}_EMAIL`], password: process.env[`TEST_USER_${role}_PASSWORD`] }),
  });
  if (!r.ok) throw new Error(`login ${role}: ${r.status}`);
  return (await r.json()).token;
}
const storageState = t => ({
  cookies: [{ name: 'token', value: t, domain: new URL(BASE).hostname, path: '/', expires: Math.floor(Date.now() / 1000) + 86400, httpOnly: false, secure: false, sameSite: 'Lax' }],
  origins: [{ origin: BASE, localStorage: [{ name: 'token', value: t }, { name: 'auth-storage', value: JSON.stringify({ state: { token: t }, version: 0 }) }] }],
});
const settle = async page => {
  await page.waitForSelector('h1', { timeout: 45000 });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
};

const report = {};
const browser = await chromium.launch();
const t = await token('SM');
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: storageState(t) });
const page = await ctx.newPage();

// 1. The list: "En attente de" filled from the slim list, the link to the inbox
await page.goto(`${BASE}/daos`, { waitUntil: 'networkidle' });
await settle(page);
await page.waitForFunction(() => ![...document.querySelectorAll('tbody td')].some(td => td.textContent === '…'), null, { timeout: 20000 }).catch(() => {});
const headers = await page.locator('thead th').allTextContents();
const col = headers.indexOf('En attente de');
const cells = col >= 0 ? await page.locator(`tbody tr td:nth-child(${col + 1})`).allTextContents() : [];
report.list = {
  hasColumn: col >= 0,
  sample: cells.slice(0, 8),
  inboxLink: await page.getByRole('link', { name: /À traiter par moi/ }).textContent().catch(() => null),
};
await page.screenshot({ path: path.join(OUT, 'list-waiting@1440.png') });

// 2. The header search opens the filtered list
const firstRef = (await page.locator('tbody tr td:first-child').first().textContent())?.trim();
await page.getByRole('searchbox', { name: /Rechercher un appel d’offres/ }).fill(firstRef ?? 'a');
await page.keyboard.press('Enter');
await page.waitForURL(/\/daos\?.*q=/, { timeout: 15000 }).catch(() => {});
await settle(page);
report.headerSearch = { typed: firstRef, url: page.url(), listSearch: await page.inputValue('#search-filter').catch(() => null) };

// 3. The award correction dialog on an AWARDING dossier with an awarded lot (opened, then cancelled)
const r = await fetch(`${API}/projects/summary?stage=AWARDING&page=1&pageSize=20`, { headers: { Authorization: `Bearer ${t}` } });
const ids = r.ok ? ((await r.json())?.items ?? []).map(i => i.id) : [];
report.award = { candidates: ids.length };
for (const id of ids) {
  await page.goto(`${BASE}/dao/${id}`, { waitUntil: 'networkidle' });
  await settle(page);
  const fix = page.getByRole('button', { name: /^Corriger l’attributaire du lot/ }).first();
  if (!(await fix.count())) continue;
  await fix.click();
  const dialog = page.getByRole('dialog');
  const amount = dialog.getByLabel(/Montant de l’offre/);
  const recorded = await amount.inputValue();
  await amount.fill(String(Number(recorded) * 10));
  const check = await dialog.locator('#bid-amount-check').textContent();
  const checkClass = await dialog.locator('#bid-amount-check').getAttribute('class');
  await page.screenshot({ path: path.join(OUT, 'award-correction@1440.png') });
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  report.award = { ...report.award, id, title: 'opened and cancelled', recorded, typedTenTimes: check, flagged: /warning/.test(checkClass ?? '') };
  break;
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'list-award.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
