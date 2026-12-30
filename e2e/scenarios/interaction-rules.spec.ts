import type { Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import type { TestRole } from '../fixtures/test-users';

/**
 * The interaction rules of every list and tab, in the running app:
 * - a view (tab, filters, order) is in the URL: a refresh and a new window show the same one, Back and Forward move
 *   between views;
 * - on a slow connection a page shows one skeleton, then its content, never an empty state in between;
 * - a row opens from anywhere on it and from the keyboard, and its own controls act on their own.
 */

/** Filled once no request is running and no placeholder is on screen */
async function settled(page: Page) {
  await expect(page.locator('main').first()).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            [...document.querySelectorAll('[aria-busy="true"], .animate-pulse')].filter(e => e.checkVisibility()).length
        ),
      { timeout: 25_000 }
    )
    .toBe(0);
}

/** What the user sees of the view: the text, the fields and which tabs and toggles are on */
const view = (page: Page) =>
  page.evaluate(() => {
    const main = [...document.querySelectorAll('main')].find(m => m.checkVisibility())!;
    const visible = <T extends Element>(selector: string) =>
      [...main.querySelectorAll<Element>(selector)].filter(e => e.checkVisibility()) as T[];
    return {
      text: main.innerText.replace(/\s+/g, ' ').slice(0, 6000),
      fields: visible<HTMLInputElement>('input').map(i => i.value),
      on: visible('[aria-selected="true"], [aria-pressed="true"], [aria-current="page"]').map(e => e.textContent),
    };
  });

async function firstDao(page: Page) {
  await page.goto('/daos');
  await settled(page);
  return (await page.locator('main tbody a[href^="/dao/"]').first().getAttribute('href'))!;
}

const SHARED: [TestRole, string][] = [
  ['ADMIN', '/daos?q=de&etape=ELABORATION'],
  ['SM', '/daos?vue=etapes&q=de'],
  ['ADMIN', '/dashboard?q=de&tri=-waiting'],
  ['ST', '/dashboard?vue=contractualises'],
  ['ADMIN', '/users?role=ST&q=a'],
  ['ADMIN', '/projects-cadres?q=de'],
  ['ADMIN', '/overview?divisions=toutes&tri=-total'],
  ['ADMIN', '/alertes?q=de'],
  ['ADMIN', '/reports/delais?q=de'],
  ['ADMIN', '/reports/goulets?regroupement=detenteur&du=2026-03-01'],
  ['ADMIN', '/admin/consultation?onglet=regles'],
  ['ADMIN', '/admin/calendrier?annee=2027'],
  ['ADMIN', '/admin/journal?q=dao'],
  ['ADMIN', 'DAO?tab=historique&ordre=anciens'],
];

test.describe('A view is in its URL', () => {
  for (const [role, path] of SHARED)
    test(`refresh and new window: ${role} ${path}`, async ({ asRole }) => {
      const { page, context } = await asRole(role);
      const url = path.startsWith('DAO') ? path.replace('DAO', await firstDao(page)) : path;
      await page.goto(url);
      await settled(page);
      const before = await view(page);
      expect(page.url()).toContain(url);

      await page.reload();
      await settled(page);
      expect(await view(page)).toEqual(before);

      const other = await context.newPage();
      await other.goto(url);
      await settled(other);
      expect(await view(other)).toEqual(before);
    });
});

/** Two view changes made with the controls */
const STEPS: [TestRole, string, string, ((page: Page) => Promise<unknown>)[]][] = [
  [
    'ADMIN',
    'DAO tabs and history order',
    'DAO',
    [p => p.getByRole('tab', { name: /Historique/ }).click(), p => p.getByRole('tab', { name: /Documents/ }).click()],
  ],
  [
    'ADMIN',
    'consultation tabs',
    '/admin/consultation',
    [p => p.getByRole('tab', { name: 'Règles à confirmer' }).click()],
  ],
  ['ADMIN', 'bottleneck grouping', '/reports/goulets', [p => p.getByRole('button', { name: 'Par détenteur' }).click()]],
  [
    'ADMIN',
    'overview order',
    '/overview',
    [
      p => p.getByRole('button', { name: 'Dossiers', exact: true }).click(),
      p => p.getByRole('button', { name: 'Dossiers', exact: true }).click(),
    ],
  ],
  [
    'ADMIN',
    'daos search and filter',
    '/daos',
    [
      p => p.getByLabel('Recherche', { exact: true }).pressSequentially('de', { delay: 60 }),
      async p => {
        await p.getByRole('combobox', { name: 'Étape' }).click();
        await p.getByRole('option').nth(1).click();
      },
    ],
  ],
  [
    'ADMIN',
    'users filter',
    '/users',
    [
      async p => {
        await p.getByRole('combobox', { name: 'Rôle' }).click();
        await p.getByRole('option').nth(1).click();
      },
    ],
  ],
  [
    'ST',
    'ST dashboard tabs',
    '/dashboard',
    [
      p =>
        p
          .getByRole('button', { name: /contractualis/i })
          .first()
          .click(),
    ],
  ],
];

test.describe('Back and Forward', () => {
  for (const [role, name, path, steps] of STEPS)
    test(`${role} ${name}`, async ({ asRole }) => {
      const { page } = await asRole(role);
      await page.goto(path === 'DAO' ? await firstDao(page) : path);
      await settled(page);
      const seen = [{ url: page.url(), view: await view(page) }];
      for (const step of steps) {
        await step(page);
        await expect.poll(() => page.url()).not.toBe(seen.at(-1)!.url);
        await page.waitForTimeout(600); // the typed search and the list behind it
        await settled(page);
        seen.push({ url: page.url(), view: await view(page) });
      }
      const at = async (i: number) => {
        await expect.poll(() => page.url()).toBe(seen[i].url);
        await expect.poll(() => view(page), { timeout: 15_000 }).toEqual(seen[i].view);
      };
      for (let i = seen.length - 2; i >= 0; i--) {
        await page.goBack();
        await at(i);
      }
      for (let i = 1; i < seen.length; i++) {
        await page.goForward();
        await at(i);
      }
    });

  test('the page’s own « Retour » steps over its tabs', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/daos');
    await settled(page);
    await page.locator('main tbody a[href^="/dao/"]').first().click();
    await page.waitForURL(/\/dao\/[^/]+$/);
    await settled(page);
    await page.getByRole('tab', { name: /Historique/ }).click();
    await page.getByRole('tab', { name: /Documents/ }).click();
    await expect(page).toHaveURL(/tab=documents/);
    await page.getByRole('button', { name: /^Retour/ }).click();
    await expect(page).toHaveURL(/\/daos$/);
  });
});

const PAGES: [TestRole, string][] = [
  ['ADMIN', '/dashboard'],
  ['ST', '/dashboard'],
  ['SM', '/dashboard'],
  ['CE', '/dashboard'],
  ['SB', '/dashboard'],
  ['SOR', '/dashboard'],
  ['TP', '/dashboard'],
  ['ADMIN', '/daos'],
  ['SM', '/daos?vue=etapes'],
  ['ADMIN', 'DAO'],
  ['ADMIN', 'DAO?tab=documents'],
  ['ADMIN', '/projects-cadres'],
  ['ADMIN', 'PROJECT'],
  ['ADMIN', '/users'],
  ['ADMIN', '/overview'],
  ['ADMIN', '/reports'],
  ['ADMIN', '/reports/delais'],
  ['ADMIN', '/reports/goulets'],
  ['ADMIN', '/alertes'],
  ['ADMIN', '/admin/journal'],
  ['ADMIN', '/admin/organisation'],
  ['ADMIN', '/admin/calendrier'],
  ['ADMIN', '/admin/consultation'],
  ['ADMIN', '/consultation'],
  ['ADMIN', '/profile'],
];

test.describe('Slow connection: one skeleton, then the content', () => {
  for (const [role, path] of PAGES)
    test(`${role} ${path}`, async ({ asRole }) => {
      const { page } = await asRole(role);
      let url = path;
      if (path.startsWith('DAO')) url = path.replace('DAO', await firstDao(page));
      if (path === 'PROJECT') {
        await page.goto('/projects-cadres');
        await settled(page);
        url = (await page.locator('main tbody a[href^="/projects-cadres/"]').first().getAttribute('href'))!;
      }
      // the browser knows this session's role, as after a sign-in
      if (page.url() === 'about:blank') {
        await page.goto('/profile');
        await settled(page);
      }
      // every data request takes longer than the one before it, so the parts of a page arrive one by one
      let n = 0;
      await page.route(
        request => request.pathname.startsWith('/api/') || request.pathname === url.split('?')[0],
        async (route, request) => {
          if (request.isNavigationRequest()) return route.continue();
          await new Promise(resolve => setTimeout(resolve, 700 + 250 * Math.min(n++, 6)));
          await route.continue();
        }
      );
      await page.addInitScript(() => {
        const log: string[] = [];
        (window as never as { __log: string[] }).__log = log;
        let first: DOMRect[] | null = null;
        let reported = false;
        const sample = () => {
          const main = document.body;
          if (main) {
            const shown = (e: Element) => e.checkVisibility({ opacityProperty: true });
            // placeholders on the page itself: not the header's, nor a spinner inside a button
            const waits = [...document.querySelectorAll('.animate-pulse')].filter(
              e => shown(e) && !e.closest('header')
            );
            // a second skeleton: placeholders where the first one had none (a part may give way to its real content)
            const blocks = waits.map(e => e.getBoundingClientRect()).filter(r => r.top < innerHeight);
            const near = (a: DOMRect, b: DOMRect) => Math.abs(a.left - b.left) < 12 && Math.abs(a.top - b.top) < 12;
            if (blocks.length > 0) first ??= blocks;
            const moved = blocks.filter(b => !first!.some(a => near(a, b)));
            const second = moved.length > blocks.length * 0.1;
            if (second && !reported) {
              reported = true;
              log.push(
                `MOVED ${moved.length}/${blocks.length} at ${moved.slice(0, 3).map(r => `${Math.round(r.left)},${Math.round(r.top)}`)}`
              );
            }
            const heading = [...document.querySelectorAll('main h1')].some(shown);
            const empty = [...document.querySelectorAll('main *')].some(
              e => e.children.length === 0 && /^(Aucun|Aucune|Rien) /.test(e.textContent ?? '') && shown(e)
            );
            const state =
              waits.length > 0
                ? second
                  ? 'second skeleton'
                  : 'skeleton'
                : heading
                  ? `content${empty ? '+empty' : ''}`
                  : 'blank';
            if (log.at(-1) !== state) log.push(state);
          }
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await page.goto(url);
      await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
      await settled(page);
      await page.waitForTimeout(1500);
      const log = (await page.evaluate(() => (window as never as { __log: string[] }).__log)).filter(
        s => s !== 'blank'
      );
      console.log(`SLOW ${role} ${path}: ${log.join(' → ')}`);
      const loading = log.filter(s => s.includes('skeleton'));
      // one skeleton at most, first, and an empty state only if it is the final one
      expect(loading.length, log.join(' → ')).toBeLessThanOrEqual(1);
      expect(log.length, log.join(' → ')).toBeLessThanOrEqual(2);
    });
});

test.describe('Rows', () => {
  const ROWS: [TestRole, string, RegExp][] = [
    ['ADMIN', '/daos', /\/dao\/[^/]+$/],
    ['ADMIN', '/projects-cadres', /\/projects-cadres\/[^/?]+$/],
    ['ADMIN', '/users', /\/(users\/manage\?id=|profile)/],
    ['ADMIN', '/reports/delais', /\/dao\/[^/]+$/],
    ['ADMIN', '/overview', /\/daos\?/],
    ['ADMIN', '/dashboard', /\/dao\//],
  ];
  for (const [role, path, target] of ROWS) {
    test(`keyboard: Enter on the row’s link, ${path}`, async ({ asRole }) => {
      const { page } = await asRole(role);
      await page.goto(path);
      await settled(page);
      const link = page.locator('main tbody tr').first().getByRole('link').first();
      await page.locator('main input, main button').first().focus();
      // reached with Tab alone
      let reached = false;
      for (let i = 0; i < 80 && !reached; i++) {
        await page.keyboard.press('Tab');
        reached = await link.evaluate(e => e === document.activeElement);
      }
      expect(reached).toBe(true);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(target);
    });
    for (const width of [1440, 768])
      test(`mouse: a click on the arrow opens the row, ${path} at ${width} px`, async ({ asRole }) => {
        const { page } = await asRole(role);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await settled(page);
        const chevron = page.locator('main tbody tr svg.lucide-chevron-right').first();
        // the cue is on screen before any hover or sideways scroll
        await chevron.evaluate(e =>
          window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - innerHeight / 2)
        );
        await expect(chevron).toBeInViewport();
        // by position, like a mouse: the row's link lies over the chevron
        const box = (await chevron.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(page).toHaveURL(target);
      });
  }

  test('keyboard: /daos, the project link of a row goes to the project', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/daos');
    await settled(page);
    await page.locator('main tbody a[href^="/projects-cadres/"]').first().focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/projects-cadres\/[^/]+$/);
  });

  test('keyboard: /users, a row’s delete button opens its confirmation, not the row', async ({ asRole }) => {
    const { page } = await asRole('ADMIN');
    await page.goto('/users');
    await settled(page);
    await page
      .locator('main tbody')
      .getByRole('button', { name: /Supprimer/ })
      .first()
      .focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toBeVisible();
    await expect(page).toHaveURL(/\/users$/);
    await page.keyboard.press('Escape'); // nothing is deleted
  });

  test('keyboard and mouse: a document row opens its preview, its history button only the history', async ({
    asRole,
  }) => {
    const { page } = await asRole('ADMIN');
    await page.goto(`${await firstDao(page)}?tab=documents`);
    await settled(page);
    const preview = page.locator('[data-preview-for]').first();
    test.skip((await preview.count()) === 0, 'this dossier has no document');
    await page
      .getByRole('button', { name: /^Historique de/ })
      .first()
      .focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: /^Historique de/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const row = page.locator('li', { has: preview }).last();
    await row.click({ position: { x: 30, y: 12 } });
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await preview.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
