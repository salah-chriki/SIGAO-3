#!/usr/bin/env node
/**
 * Screenshots every route at 375 / 1280 / 1440 px, with the worst-case data seeded by seed-worst-case.mjs, plus
 * empty, validation-error and not-found states, open overlays (menus, selects, dialogs) and every DAO tab. On each
 * shot it also runs the rendered-style checks (rendered-checks.mjs) and axe (WCAG 2.2 A/AA), saved to rendered.json.
 *
 * Usage: node scripts/design-audit/screenshots.mjs [--label before] [--only daos]
 * Needs the dev server (E2E_BASE_URL) and the local API running. Output: docs/design-audit/out/<label>/
 */
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { renderedChecks } from './rendered-checks.mjs';

dotenv.config({ path: path.resolve(process.cwd(), '.env.test.local'), quiet: true });
const args = process.argv.slice(2);
const arg = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const LABEL = arg('label', 'before');
const ONLY = arg('only', null);
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:5010/api';
const OUT = path.resolve(process.cwd(), 'docs/design-audit/out', LABEL);
const seed = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'docs/design-audit/out/seed.json'), 'utf8'));
const WIDTHS = [375, 1280, 1440];
const HEIGHT = { 375: 812, 1280: 800, 1440: 900 };
const BOGUS = '00000000-0000-4000-8000-000000000000';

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

/** A DAO the given role has in its queue, falling back to the seeded worst case. */
async function daoForStage(t, stages) {
  const r = await fetch(`${API}/projects`, { headers: { Authorization: `Bearer ${t}` } });
  const list = r.ok ? await r.json() : [];
  return list.find(p => stages.includes(p.stage))?.id ?? seed.worstDaoId;
}

const typeIn = (placeholder, text) => async page => {
  await page.getByPlaceholder(placeholder).first().fill(text);
  await page.waitForTimeout(800);
};
/** Wrong password for the local test account, so the server error state shows. */
const wrongLogin = async page => {
  await page.locator('input[type=email], input[name=email]').first().fill(process.env.TEST_USER_ST_EMAIL);
  await page.locator('input[type=password]').first().fill('mot-de-passe-incorrect');
  await page.getByRole('button', { name: /Se connecter/i }).click();
  await page.waitForTimeout(1500);
};
const click = locate => async page => {
  await locate(page).first().click();
  await page.waitForTimeout(700);
};
// The tab's name can carry a hint (« Historique 20 événements »): match its start
const openTab = name => click(p => p.getByRole('tab', { name: new RegExp(`^${name}`) }));
const openAccountMenu = click(p => p.locator('header [aria-haspopup="menu"]'));
const openNotifications = click(p => p.locator('header button:has(svg.lucide-bell)'));
const openMobileMenu = click(p => p.getByRole('button', { name: 'Ouvrir le menu' }));
const openFirstSelect = click(p => p.locator('main [role=combobox]'));
const clickButton = name => async page => {
  await page.getByRole('button', { name }).first().click({ force: true });
  await page.waitForTimeout(800);
};

async function main() {
  const tokens = { ST: await token('ST'), CE: await token('CE'), ADMIN: await token('ADMIN'), SM: await token('SM') };
  const ceDao = await daoForStage(tokens.CE, ['VALIDATION_CE']);
  const smDao = await daoForStage(tokens.SM, ['READY_FOR_PUBLICATION', 'CONTRACTING']);

  /** id, group, role (null = signed out), path, optional setup, note */
  const SHOTS = [
    ['login', 'Auth', null, '/login'],
    ['login-error', 'Auth', null, '/login', wrongLogin, 'Wrong password'],
    ['forgot-password', 'Auth', null, '/forgot-password'],
    ['reset-password', 'Auth', null, '/reset-password?token=invalid'],
    ['session-expired', 'Auth', null, '/session-expired', null, 'Redirects to /login when signed out'],
    ['unauthorized', 'Auth', 'ST', '/unauthorized'],
    ['dashboard-st', 'Dashboard', 'ST', '/dashboard'],
    ['dashboard-sm', 'Dashboard', 'SM', '/dashboard'],
    ['dashboard-admin', 'Dashboard', 'ADMIN', '/dashboard'],
    ['overview', 'Dashboard', 'ADMIN', '/overview'],
    ['daos', 'DAO', 'ST', '/daos', null, '24+ DAOs, long titles'],
    ['daos-empty', 'DAO', 'ST', '/daos', typeIn('Titre, référence, initiateur, projet…', 'zzzz-aucun-résultat'), 'Search with no result'],
    ['dao-new', 'DAO', 'ST', '/dao/new'],
    ['dao-new-errors', 'DAO', 'ST', '/dao/new', clickButton(/Enregistrer en brouillon/i), 'Submitted empty'],
    ['dao-worst-st', 'DAO', 'ST', `/dao/${seed.worstDaoId}`, null, '16 lots, 12-digit budgets'],
    ['dao-ce', 'DAO', 'CE', `/dao/${ceDao}`],
    ['dao-sm', 'DAO', 'SM', `/dao/${smDao}`],
    ['dao-not-found', 'DAO', 'ST', `/dao/${BOGUS}`, null, 'Unknown id'],
    ['projects-cadres', 'Projets-cadres', 'ST', '/projects-cadres'],
    ['projects-cadres-empty', 'Projets-cadres', 'ST', '/projects-cadres', typeIn('Titre, identifiant, description…', 'zzzz-aucun-résultat'), 'Search with no result'],
    ['project-cadre-detail', 'Projets-cadres', 'ST', `/projects-cadres/${seed.masterId}`, null, 'Long title, many DAOs'],
    ['project-cadre-not-found', 'Projets-cadres', 'ST', `/projects-cadres/${BOGUS}`, null, 'Unknown id'],
    ['reports', 'Rapports', 'ADMIN', '/reports'],
    ['users', 'Utilisateurs', 'ADMIN', '/users'],
    ['users-empty', 'Utilisateurs', 'ADMIN', '/users', typeIn('Nom ou e-mail…', 'zzzz-aucun-résultat'), 'Search with no result'],
    ['users-manage', 'Utilisateurs', 'ADMIN', '/users/manage'],
    ['users-reset-password', 'Utilisateurs', 'ADMIN', '/users/reset-password'],
    ['profile', 'Compte', 'ST', '/profile'],
    ['change-password', 'Compte', 'ST', '/change-password'],
    // DAO tabs (content hidden behind tabs on the first load)
    ['dao-worst-st-dossier', 'DAO', 'ST', `/dao/${seed.worstDaoId}`, openTab('Dossier'), 'Tab Dossier'],
    ['dao-worst-st-echeancier', 'DAO', 'ST', `/dao/${seed.worstDaoId}`, openTab('Échéancier'), 'Tab Échéancier'],
    ['dao-worst-st-historique', 'DAO', 'ST', `/dao/${seed.worstDaoId}`, openTab('Historique'), 'Tab Historique'],
    ['dao-sm-dossier', 'DAO', 'SM', `/dao/${smDao}`, openTab('Dossier'), 'Tab Dossier'],
    // Overlays
    ['overlay-account-menu', 'Overlays', 'ST', '/dashboard', openAccountMenu, 'Account menu open'],
    ['overlay-notifications', 'Overlays', 'SM', '/dashboard', openNotifications, 'Notifications open'],
    ['overlay-mobile-menu', 'Overlays', 'ADMIN', '/dashboard', openMobileMenu, 'Mobile navigation open', [375]],
    ['overlay-select', 'Overlays', 'ST', '/daos', openFirstSelect, 'Select open'],
    ['overlay-delete-dialog', 'Overlays', 'ADMIN', '/users', clickButton(/^Supprimer$/), 'Delete confirmation (not confirmed)'],
    ['overlay-decision-dialog', 'Overlays', 'CE', `/dao/${ceDao}`, clickButton(/Valider l.appel d.offres/i), 'CE validation dialog (not confirmed)'],
  ].filter(s => !ONLY || ONLY.split(',').some(part => s[0].includes(part))); // --only daos,users

  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const manifest = [];
  const rendered = [];
  for (const [id, group, role, url, setup, note, widths] of SHOTS) {
    for (const w of widths ?? WIDTHS) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: HEIGHT[w] },
        deviceScaleFactor: 1,
        locale: 'fr-FR',
        timezoneId: 'Africa/Casablanca',
        reducedMotion: 'reduce',
        ...(role ? { storageState: storageState(tokens[role]) } : {}),
      });
      const page = await ctx.newPage();
      const file = `${id}@${w}.png`;
      let error = null;
      try {
        await page.goto(BASE + url, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => undefined);
        // let skeletons resolve
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-pulse'), null, { timeout: 15_000 }).catch(() => undefined);
        // hide the Next.js dev-tools bubble
        await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => undefined);
        if (setup) await setup(page).catch(e => { error = `setup: ${e.message.split(/\r?\n/)[0]}`; });
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(OUT, file), fullPage: true, animations: 'disabled', caret: 'hide' });
        const checks = await page.evaluate(renderedChecks);
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .exclude('nextjs-portal')
          .analyze()
          .catch(e => ({ violations: [], error: e.message }));
        rendered.push({
          id, width: w, url, file, ...checks,
          axe: axe.violations.map(v => ({ rule: v.id, impact: v.impact, help: v.help, count: v.nodes.length, targets: v.nodes.slice(0, 6).map(n => ({ target: n.target.join(' '), summary: n.failureSummary?.split(/\r?\n/).slice(1, 2).join(' ').slice(0, 160) })) })),
        });
      } catch (e) {
        error = e.message.split('\n')[0];
      }
      const scrollW = await page.evaluate(() => document.documentElement.scrollWidth).catch(() => null);
      manifest.push({ id, group, role, url, note: note ?? '', width: w, file, finalUrl: page.url().replace(BASE, ''), overflowX: scrollW && scrollW > w ? scrollW - w : 0, error });
      console.log(`${error ? '✗' : '✓'} ${file}${scrollW > w ? `  (horizontal overflow ${scrollW - w}px)` : ''}${error ? `  ${error}` : ''}`);
      await ctx.close();
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(OUT, 'rendered.json'), JSON.stringify(rendered, null, 1));
}

await main();
