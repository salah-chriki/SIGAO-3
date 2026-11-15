#!/usr/bin/env node
/**
 * Cognitive-load audit captures: every route each role can open, at 1280 px (and 375 px for the main daily
 * screens), plus every DAO tab for a dossier in that role's queue. Read-only: it opens pages and tabs, never
 * confirms a dialog. Also records, per shot, counts that proxy information density (visible text words, badges,
 * buttons, distinct colours of badges, number of numbers on screen).
 *
 * Usage: node scripts/ux-audit/cognitive-shots.mjs [--out <dir>] [--only id1,id2]
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { chromium } from '@playwright/test';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local'), quiet: true });
const args = process.argv.slice(2);
const arg = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const OUT = path.resolve(arg('out', path.resolve(process.cwd(), '../ux-audit/screens/cognitive')));
const ONLY = arg('only', null);
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
const ROLES = ['ST', 'SM', 'CE', 'SB', 'SOR', 'TP', 'ADMIN'];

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
async function projects(t) {
  const r = await fetch(`${API}/projects`, { headers: { Authorization: `Bearer ${t}` } });
  if (!r.ok) return [];
  const j = await r.json();
  return Array.isArray(j) ? j : (j.items ?? []);
}

const ROLE_STAGES = {
  ST: ['DRAFT', 'ELABORATION', 'REVISION'],
  SM: ['VALIDATION_SM', 'READY_FOR_PUBLICATION', 'TENDERING', 'CONTRACTING', 'EVALUATION'],
  CE: ['VALIDATION_CE'],
  SB: ['VALIDATION_ESTIMATION_SB'],
  SOR: ['CONTRACTING'],
  TP: ['CONTRACTING'],
  ADMIN: ['TENDERING', 'CONTRACTING'],
};

function density() {
  const visible = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const main = document.querySelector('main') ?? document.body;
  const text = main.innerText ?? '';
  const words = text.split(/\s+/).filter(Boolean).length;
  const numbers = (text.match(/\b\d[\d\s.,]*\b/g) ?? []).length;
  const buttons = [...main.querySelectorAll('button, a[href]')].filter(visible).length;
  const badgeEls = [...main.querySelectorAll('[class*="badge"], [data-slot=badge], [class*="rounded-full"][class*="px-"]')].filter(visible);
  const badgeColours = new Set(badgeEls.map(b => getComputedStyle(b).backgroundColor)).size;
  const headings = [...main.querySelectorAll('h1,h2,h3,h4')].filter(visible).map(h => `${h.tagName}:${h.innerText.trim().slice(0, 60)}`);
  const pageHeight = document.documentElement.scrollHeight;
  return { words, numbers, buttons, badges: badgeEls.length, badgeColours, headings, pageHeight };
}

async function main() {
  const tokens = {};
  for (const r of ROLES) tokens[r] = await token(r).catch(e => (console.log(`✗ ${e.message}`), null));
  const daoFor = {};
  for (const r of ROLES) {
    if (!tokens[r]) continue;
    const list = await projects(tokens[r]);
    daoFor[r] = list.find(p => ROLE_STAGES[r].includes(p.stage ?? p.currentStage))?.id ?? list[0]?.id ?? null;
    console.log(`${r}: ${list.length} dossiers, sample ${daoFor[r]} (${list.find(p => p.id === daoFor[r])?.stage ?? '?'})`);
  }
  const anyDao = daoFor.ADMIN ?? daoFor.SM;
  const shots = [];
  const add = (id, role, url, setup, widths = [1280]) => shots.push({ id, role, url, setup, widths });
  const tab = name => async page => {
    await page.getByRole("tab", { name: new RegExp(`^${name}`) }).first().click({ timeout: 8000 });
    await page.waitForTimeout(900);
  };
  const clickSel = sel => async page => {
    await page.locator(sel).first().click({ timeout: 8000 });
    await page.waitForTimeout(900);
  };

  for (const r of ROLES) {
    if (!tokens[r]) continue;
    const lc = r.toLowerCase();
    add(`dashboard-${lc}`, r, '/dashboard', null, [1280, 375]);
    add(`daos-${lc}`, r, '/daos', null, r === 'ST' || r === 'SM' ? [1280, 375] : [1280]);
    add(`alertes-${lc}`, r, '/alertes');
    add(`notifications-${lc}`, r, '/dashboard', clickSel('header button:has(svg.lucide-bell)'));
    add(`alerts-popover-${lc}`, r, '/dashboard', clickSel('header button[aria-label*="lerte"]'));
    add(`account-menu-${lc}`, r, '/dashboard', clickSel('header [aria-haspopup="menu"]'));
    if (daoFor[r]) {
      add(`dao-${lc}-action`, r, `/dao/${daoFor[r]}`, null, [1280, 375]);
      add(`dao-${lc}-dossier`, r, `/dao/${daoFor[r]}`, tab('Dossier'));
      add(`dao-${lc}-echeancier`, r, `/dao/${daoFor[r]}`, tab('Échéancier'));
      add(`dao-${lc}-historique`, r, `/dao/${daoFor[r]}`, tab('Historique'));
      add(`dao-${lc}-parcours`, r, `/dao/${daoFor[r]}/parcours`);
    }
  }
  add('overview-admin', 'ADMIN', '/overview');
  add('projects-cadres-st', 'ST', '/projects-cadres');
  add('reports-admin', 'ADMIN', '/reports');
  add('reports-delais-admin', 'ADMIN', '/reports/delais');
  add('reports-goulets-admin', 'ADMIN', '/reports/goulets');
  add('admin-calendrier', 'ADMIN', '/admin/calendrier');
  add('admin-journal', 'ADMIN', '/admin/journal');
  add('admin-organisation', 'ADMIN', '/admin/organisation');
  add('users-admin', 'ADMIN', '/users');
  add('users-manage-admin', 'ADMIN', '/users/manage');
  add('dao-new-st', 'ST', '/dao/new');
  add('profile-st', 'ST', '/profile');
  add('mobile-menu-sm', 'SM', '/dashboard', clickSel('button[aria-label="Ouvrir le menu"]'), [375]);
  if (anyDao) add('dao-admin-dossier-any', 'ADMIN', `/dao/${anyDao}`, tab('Dossier'));

  const list = shots.filter(s => !ONLY || ONLY.split(',').some(p => s.id.includes(p)));
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const manifest = [];
  for (const s of list) {
    for (const w of s.widths) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: w < 500 ? 812 : 800 },
        locale: 'fr-FR',
        timezoneId: 'Africa/Casablanca',
        reducedMotion: 'reduce',
        storageState: storageState(tokens[s.role]),
      });
      const page = await ctx.newPage();
      const file = `${s.id}@${w}.png`;
      let error = null;
      let d = null;
      try {
        await page.goto(BASE + s.url, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => undefined);
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-pulse'), null, { timeout: 15_000 }).catch(() => undefined);
        await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => undefined);
        if (s.setup) await s.setup(page).catch(e => { error = `setup: ${e.message.split(/\r?\n/)[0]}`; });
        await page.waitForTimeout(500);
        d = await page.evaluate(density);
        await page.screenshot({ path: path.join(OUT, file), fullPage: true, animations: 'disabled', caret: 'hide' });
      } catch (e) {
        error = e.message.split('\n')[0];
      }
      manifest.push({ id: s.id, role: s.role, url: s.url, width: w, file, finalUrl: page.url().replace(BASE, ''), error, ...d });
      console.log(`${error ? '✗' : '✓'} ${file} ${d ? `words=${d.words} buttons=${d.buttons} badges=${d.badges} h=${d.pageHeight}` : ''} ${error ?? ''}`);
      await ctx.close();
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

await main();
