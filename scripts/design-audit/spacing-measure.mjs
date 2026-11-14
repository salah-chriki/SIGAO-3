#!/usr/bin/env node
/**
 * Rendered spacing census: opens every route at 375 and 1280 px and measures, in the browser, what the user sees:
 *  - main padding (page gutters) and the gap between the header bar and the page title
 *  - the vertical gaps between the page's top-level sections (PageHeader → filters → table …)
 *  - the inset of every card (distance from the card's border to its first content, left and top)
 *  - the gaps between stacked cards/sections inside each card
 * so pages that drift from the shared rhythm stand out side by side.
 *
 * Usage: node scripts/design-audit/spacing-measure.mjs [--label before] [--only daos,users] [--shots]
 * Needs the dev server and the local API (same setup as screenshots.mjs). Output: ../ux-audit/spacing/<label>.json
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { chromium } from '@playwright/test';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local'), quiet: true });
const args = process.argv.slice(2);
const arg = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const LABEL = arg('label', 'before');
const ONLY = arg('only', null);
const SHOTS = args.includes('--shots'); // also save a full-page PNG per page and width
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
const OUT = path.resolve(process.cwd(), '../ux-audit/spacing');
const seed = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'docs/design-audit/out/seed.json'), 'utf8'));
const WIDTHS = [375, 1280];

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

/** Runs in the page. */
function measure() {
  const px = v => Math.round(parseFloat(v) || 0);
  const vis = el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.position !== 'absolute' && s.position !== 'fixed';
  };
  const label = el => {
    const t = (el.querySelector('h1,h2,h3,[role=heading]')?.textContent || el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ');
    return `${el.tagName.toLowerCase()}「${t.slice(0, 40)}」`;
  };
  const kids = el => [...el.children].filter(vis);
  const vGaps = el => {
    const k = kids(el);
    const out = [];
    for (let i = 1; i < k.length; i++) {
      const a = k[i - 1].getBoundingClientRect();
      const b = k[i].getBoundingClientRect();
      if (b.top >= a.bottom - 1) out.push({ gap: Math.round(b.top - a.bottom), after: label(k[i - 1]), before: label(k[i]) });
    }
    return out;
  };
  const main = document.querySelector('main');
  if (!main) return { error: 'no main' };
  const ms = getComputedStyle(main);
  const header = document.querySelector('body header');
  const h1 = document.querySelector('h1');
  // Descend through single-child wrappers to the element that lays out the page's sections
  let root = main;
  while (kids(root).length === 1 && kids(kids(root)[0]).length > 0) root = kids(root)[0];
  const sections = vGaps(root);
  const cards = [...main.querySelectorAll('.rounded-lg.border, [class*="rounded-lg"][class*="border "]')]
    .filter(c => vis(c) && c.getBoundingClientRect().height > 40 && !c.closest('[role=dialog]'))
    .map(c => {
      const cr = c.getBoundingClientRect();
      const s = getComputedStyle(c);
      // first visible descendant that holds text or a control
      const first = [...c.querySelectorAll('*')].find(n => vis(n) && n.children.length === 0 && (n.textContent.trim() || /^(INPUT|BUTTON|SVG|IMG)$/i.test(n.tagName)));
      const fr = first?.getBoundingClientRect();
      return {
        card: label(c),
        padding: `${px(s.paddingTop)}/${px(s.paddingLeft)}`,
        inset: fr ? `${Math.round(fr.top - cr.top)}/${Math.round(fr.left - cr.left)}` : null,
        innerGaps: [...new Set(vGaps(c.firstElementChild && kids(c).length === 1 ? kids(c)[0] : c).map(g => g.gap))],
      };
    });
  return {
    mainPadding: `${px(ms.paddingTop)} ${px(ms.paddingRight)} ${px(ms.paddingBottom)} ${px(ms.paddingLeft)}`,
    headerToTitle: header && h1 ? Math.round(h1.getBoundingClientRect().top - header.getBoundingClientRect().bottom) : null,
    titleLeft: h1 ? Math.round(h1.getBoundingClientRect().left) : null,
    sectionRoot: label(root),
    sections,
    cards,
  };
}

async function main() {
  const tokens = { ST: await token('ST'), CE: await token('CE'), ADMIN: await token('ADMIN'), SM: await token('SM') };
  const PAGES = [
    ['login', null, '/login'],
    ['forgot-password', null, '/forgot-password'],
    ['reset-password', null, '/reset-password?token=invalid'],
    ['unauthorized', 'ST', '/unauthorized'],
    ['dashboard-st', 'ST', '/dashboard'],
    ['dashboard-sm', 'SM', '/dashboard'],
    ['dashboard-admin', 'ADMIN', '/dashboard'],
    ['overview', 'ADMIN', '/overview'],
    ['alertes', 'ADMIN', '/alertes'],
    ['daos', 'ST', '/daos'],
    ['dao-new', 'ST', '/dao/new'],
    ['dao-st', 'ST', `/dao/${seed.worstDaoId}`],
    ['dao-not-found', 'ST', '/dao/00000000-0000-4000-8000-000000000000'],
    ['projects-cadres', 'ST', '/projects-cadres'],
    ['project-cadre', 'ST', `/projects-cadres/${seed.masterId}`],
    ['reports', 'ADMIN', '/reports'],
    ['reports-delais', 'ADMIN', '/reports/delais'],
    ['users', 'ADMIN', '/users'],
    ['users-manage', 'ADMIN', '/users/manage'],
    ['users-reset-password', 'ADMIN', '/users/reset-password'],
    ['admin-journal', 'ADMIN', '/admin/journal'],
    ['admin-organisation', 'ADMIN', '/admin/organisation'],
    ['profile', 'ST', '/profile'],
    ['change-password', 'ST', '/change-password'],
  ].filter(p => !ONLY || ONLY.split(',').some(o => p[0].includes(o)));

  const browser = await chromium.launch();
  const results = [];
  for (const [id, role, url] of PAGES) {
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: 900 },
        locale: 'fr-FR',
        reducedMotion: 'reduce',
        ...(role ? { storageState: storageState(tokens[role]) } : {}),
      });
      const page = await ctx.newPage();
      try {
        await page.goto(BASE + url, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => undefined);
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-pulse'), null, { timeout: 15_000 }).catch(() => undefined);
        await page.waitForTimeout(400);
        results.push({ id, width: w, finalUrl: page.url().replace(BASE, ''), ...(await page.evaluate(measure)) });
        if (SHOTS) {
          await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => undefined);
          fs.mkdirSync(path.join(OUT, LABEL), { recursive: true });
          await page.screenshot({ path: path.join(OUT, LABEL, `${id}@${w}.png`), fullPage: true, animations: 'disabled' });
        }
        console.log(`✓ ${id}@${w}`);
      } catch (e) {
        results.push({ id, width: w, error: e.message.split('\n')[0] });
        console.log(`✗ ${id}@${w} ${e.message.split('\n')[0]}`);
      }
      await ctx.close();
    }
  }
  await browser.close();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${LABEL}.json`), JSON.stringify(results, null, 1));
  // Summary table
  const lines = ['| page | w | main padding | header→h1 | h1 x | section gaps | card paddings / insets |', '|---|---|---|---|---|---|---|'];
  for (const r of results) {
    if (r.error) { lines.push(`| ${r.id} | ${r.width} | ${r.error} |||||`); continue; }
    const gaps = r.sections.map(s => s.gap).join(', ');
    const cards = [...new Set(r.cards.map(c => `${c.padding}→${c.inset}`))].join(' · ');
    lines.push(`| ${r.id} | ${r.width} | ${r.mainPadding} | ${r.headerToTitle} | ${r.titleLeft} | ${gaps} | ${cards} |`);
  }
  fs.writeFileSync(path.join(OUT, `${LABEL}.md`), lines.join('\n'));
  console.log(lines.join('\n'));
}

await main();
