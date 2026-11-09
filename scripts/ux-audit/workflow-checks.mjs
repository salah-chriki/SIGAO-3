#!/usr/bin/env node
/**
 * Read-only checks for the workflow-friction review (2026-11-09). Records nothing in the workflow: it only opens
 * pages, sets list filters and navigates. Usage (from SIGAO-3, dev server + local API up):
 *   node scripts/ux-audit/workflow-checks.mjs
 * Output: docs/design-audit/out/workflow-checks/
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

const report = {};
const browser = await chromium.launch();
let shot = 0;
const settle = async page => {
  await page.waitForSelector('h1', { timeout: 30000 }).catch(async error => {
    await page.screenshot({ path: path.join(OUT, `unsettled-${++shot}.png`) });
    console.error('unsettled at', page.url());
    throw error;
  });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1200);
};

// 1. SM: filter the list, open a DAO, come back
{
  const t = await token('SM');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: storageState(t) });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/daos`, { waitUntil: 'networkidle' });
  await settle(page);
  await page.fill('#search-filter', 'a');
  await page.click('#stage-filter');
  const option = page.getByRole('option').nth(1);
  const stageChosen = await option.textContent();
  await option.click();
  await page.waitForTimeout(1500);
  const before = { url: page.url(), search: await page.inputValue('#search-filter'), stage: await page.textContent('#stage-filter'), rows: await page.locator('tbody tr').count() };
  await page.locator('tbody tr a[href^="/dao/"]').first().click();
  await settle(page);
  await page.goBack();
  await settle(page);
  const after = { url: page.url(), search: await page.inputValue('#search-filter'), stage: await page.textContent('#stage-filter'), rows: await page.locator('tbody tr').count() };
  report.listFiltersAfterBack = { stageChosen, before, after };
  await ctx.close();
}

// 2. What SB and CE see on their decision panel (first dossier waiting for them)
for (const [role, stage] of [['SB', 'VALIDATION_ESTIMATION_SB'], ['CE', 'VALIDATION_CE']]) {
  const t = await token(role);
  const r = await fetch(`${API}/projects/summary?stage=${stage}&page=1&pageSize=1`, { headers: { Authorization: `Bearer ${t}` } }).catch(() => null);
  const body = r && r.ok ? await r.json() : null;
  const id = body?.items?.[0]?.id ?? body?.[0]?.id;
  if (!id) { report[`${role}Panel`] = { note: `no dossier at ${stage} reachable via /projects/summary (${r?.status})` }; continue; }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: storageState(t) });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dao/${id}`, { waitUntil: 'networkidle' });
  await settle(page);
  const panel = await page.locator('[role="tabpanel"]').first().innerText();
  await page.screenshot({ path: path.join(OUT, `${role.toLowerCase()}-decision@1440.png`), fullPage: false });
  report[`${role}Panel`] = { id, mentionsMAD: /MAD|DH|\d[\d\s ]{3,},\d{2}/.test(panel), mentionsLot: /lot/i.test(panel), excerpt: panel.slice(0, 600) };
  await ctx.close();
}

// 3. After the fixes: the decision panels say why the buttons wait, and a typed comment survives a closed dialog
for (const [role, stage, buttons] of [
  ['CE', 'VALIDATION_CE', ['Valider l’appel d’offres', 'Demander des révisions']],
  ['SM', 'VALIDATION_SM', ['Transmettre au CE pour validation', 'Retourner au ST pour corrections']],
]) {
  const t = await token(role);
  const r = await fetch(`${API}/projects/summary?stage=${stage}&page=1&pageSize=1`, { headers: { Authorization: `Bearer ${t}` } });
  const id = r.ok ? (await r.json())?.items?.[0]?.id : null;
  if (!id) { report[`${role}Gate`] = { note: `no dossier at ${stage}` }; continue; }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: storageState(t) });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dao/${id}`, { waitUntil: 'networkidle' });
  await settle(page);
  const state = {};
  for (const name of buttons) state[name] = await page.getByRole('button', { name, exact: true }).isDisabled().catch(() => 'absent');
  report[`${role}Gate`] = {
    id,
    disabled: state,
    reason: await page.locator('[id$="-blocked"]').first().textContent().catch(() => null),
    summary: await page.getByRole('heading', { name: 'Ce que vous validez' }).isVisible().catch(() => false),
  };
  await page.screenshot({ path: path.join(OUT, `${role.toLowerCase()}-after@1440.png`) });
  await ctx.close();
}
{
  const t = await token('SB');
  const r = await fetch(`${API}/projects/summary?stage=VALIDATION_ESTIMATION_SB&page=1&pageSize=1`, { headers: { Authorization: `Bearer ${t}` } });
  const id = r.ok ? (await r.json())?.items?.[0]?.id : null;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: storageState(t) });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dao/${id}`, { waitUntil: 'networkidle' });
  await settle(page);
  // The SB's decision waits for the required pieces, like the server (decision of 2026-11-09)
  const reserve = page.getByRole('button', { name: 'Émettre une réserve', exact: true });
  report.sbGate = {
    id,
    disabled: {
      'Valider l’estimation': await page.getByRole('button', { name: 'Valider l’estimation', exact: true }).isDisabled(),
      'Émettre une réserve': await reserve.isDisabled(),
    },
    reason: await page.locator('#sb-decision-blocked').textContent().catch(() => null),
    checklist: await page.getByText(/sur \d+ consulté/).first().textContent().catch(() => null),
  };
  await page.screenshot({ path: path.join(OUT, 'sb-after@1440.png') });
  if (await reserve.isDisabled()) {
    await ctx.close();
  } else {
  await reserve.click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('textarea').fill('Lot 2 : +12 % par rapport à l’enveloppe');
  const dateValue = await dialog.locator('input[type="date"]').inputValue();
  await page.screenshot({ path: path.join(OUT, 'sb-reserve-dialog@1440.png') });
  await page.waitForTimeout(1200); // the draft is saved shortly after typing
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Émettre une réserve', exact: true }).click();
  const restored = await page.getByRole('dialog').locator('textarea').inputValue();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  report.sbReserveDraft = { id, dateValue, restoredAfterCancel: restored, summary: await page.getByRole('heading', { name: 'L’estimation à valider' }).isVisible() };
  // leave no draft behind in this browser profile (the context is thrown away anyway)
  await ctx.close();
  }
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
