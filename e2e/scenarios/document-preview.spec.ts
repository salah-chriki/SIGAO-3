import path from 'path';
import fs from 'fs';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from '../helpers/session';
import { WCAG_TAGS } from '../helpers/a11y';

/**
 * Document preview, on whatever PDF / Word / Excel files the running stack already holds (nothing is uploaded and no
 * read is recorded: the consultation POST is answered locally). For each format: the content is drawn, the dialog
 * fits a phone and a desktop without sideways page scroll, and axe finds nothing serious on the dialog.
 * Screenshots: ../ux-audit/screens/document-preview/.
 */

interface ListedDoc {
  id: string;
  name: string;
  documentableId?: string;
  documentableType?: string;
  size?: number;
}

/**
 * The document of a format to preview: one with real content when the stack has one. The other e2e suites upload
 * a 1 KB blank PDF (e2e/fixtures/files/sample.pdf) as CPS, RC… and it is then the newest PDF of the stack: its page
 * is drawn, but it has no ink for « the canvas holds non-white pixels » to find.
 */
const pick = (docs: ListedDoc[], ext: RegExp) =>
  (ext.test('x.pdf') ? docs.find(d => ext.test(d.name) && (d.size ?? 0) > 4096) : undefined) ??
  docs.find(d => ext.test(d.name));

const SHOTS = path.resolve(process.cwd(), '../ux-audit/screens/document-preview');

async function findDocs(page: Page) {
  const res = await page.request.get('/api/documents?limit=100');
  if (!res.ok()) return [];
  const json = await res.json();
  const rows: ListedDoc[] = json?.data?.documents ?? [];
  return rows.filter(d => d.id && d.name && d.documentableId);
}

const KINDS: { ext: RegExp; label: string; drawn: (page: Page) => Promise<void> }[] = [
  {
    ext: /\.pdf$/i,
    label: 'pdf',
    drawn: async page => {
      await expect(page.getByRole('dialog').getByRole('img', { name: /^Page 1 sur/ })).toBeVisible({ timeout: 20_000 });
      // drawn = the canvas holds non-white pixels
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const c = document.querySelector<HTMLCanvasElement>('[role="dialog"] canvas');
              if (!c || !c.width) return false;
              const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
              for (let i = 0; i < d.length; i += 4 * 97) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) return true;
              return false;
            }),
          { timeout: 20_000 }
        )
        .toBe(true);
    },
  },
  {
    ext: /\.docx$/i,
    label: 'word',
    drawn: async page => {
      await expect
        .poll(
          () =>
            page.evaluate(() =>
              Array.from(document.querySelectorAll('[role="dialog"] *')).some(el => el.shadowRoot?.querySelector('section.docx'))
            ),
          { timeout: 20_000 }
        )
        .toBe(true);
    },
  },
  {
    ext: /\.xlsx$/i,
    label: 'excel',
    drawn: async page => {
      await expect(page.getByRole('dialog').getByRole('tablist', { name: 'Feuilles du classeur' })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('dialog').locator('table')).toBeVisible();
    },
  },
];

for (const kind of KINDS) {
  test(`preview: ${kind.label} is drawn, fits desktop and phone, no serious axe issue`, async ({ asRole }) => {
    test.setTimeout(120_000);
    fs.mkdirSync(SHOTS, { recursive: true });
    const { page } = await asRole('ADMIN');
    // never record a read from this check
    await page.route('**/api/documents/*/consultations', route =>
      route.request().method() === 'POST' ? route.fulfill({ status: 200, body: '{"data":{}}' }) : route.continue()
    );
    const docs = await findDocs(page);
    const doc = pick(docs, kind.ext);
    test.skip(!doc, `no ${kind.label} document on this stack`);

    for (const [w, h] of [
      [1280, 900],
      [375, 812],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/dao/${doc!.documentableId}`);
      await page.getByRole('tab', { name: 'Dossier', exact: true }).click();
      const open = page.getByRole('button', { name: new RegExp(`^(Aperçu : |Lire )${doc!.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first();
      await open.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await kind.drawn(page);
      // measure the dialog where it settles, not part-way through its opening animation
      await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => undefined))));

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'sideways page scroll').toBeLessThanOrEqual(0);
      const box = await dialog.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(w);

      const axe = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(WCAG_TAGS).analyze();
      const serious = axe.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);

      await page.screenshot({ path: path.join(SHOTS, `${kind.label}-${w}.png`) });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });
}

// A zoomed-in document scrolls sideways in the reading area itself: its scrollbar at the bottom of the view (not after
// the last page), the arrow keys move it, the toolbar stays in view, and "Ajuster" brings it back to the width.
for (const kind of KINDS.filter(k => k.label !== 'excel')) {
  test(`preview: zoomed-in ${kind.label} scrolls sideways in the reading area`, async ({ asRole }) => {
    test.setTimeout(120_000);
    const { page } = await asRole('ADMIN');
    await page.route('**/api/documents/*/consultations', route =>
      route.request().method() === 'POST' ? route.fulfill({ status: 200, body: '{"data":{}}' }) : route.continue()
    );
    const doc = pick(await findDocs(page), kind.ext);
    test.skip(!doc, `no ${kind.label} document on this stack`);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/dao/${doc!.documentableId}`);
    await page.getByRole('tab', { name: 'Dossier', exact: true }).click();
    await page
      .getByRole('button', { name: new RegExp(`^(Aperçu : |Lire )${doc!.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await kind.drawn(page);

    const zoomIn = dialog.getByRole('button', { name: /^Agrandir/ });
    while (await zoomIn.isEnabled()) await zoomIn.click();

    const state = () =>
      page.evaluate(() => {
        const s = document.querySelector<HTMLElement>('[data-preview-scroller]')!;
        const inner = Array.from(s.querySelectorAll<HTMLElement>('*')).filter(el => {
          const o = getComputedStyle(el).overflowX;
          return (o === 'auto' || o === 'scroll') && el.scrollWidth > el.clientWidth;
        });
        const zoom = s.querySelector<HTMLElement>('[role="group"][aria-label="Zoom"]')!.getBoundingClientRect();
        const view = s.getBoundingClientRect();
        return {
          overflow: s.scrollWidth - s.clientWidth,
          left: s.scrollLeft,
          innerScrollers: inner.length,
          toolbarInView: zoom.left >= view.left && zoom.right <= view.right,
        };
      });

    const zoomed = await state();
    expect(zoomed.overflow, 'the reading area itself is wider than its view').toBeGreaterThan(0);
    expect(zoomed.innerScrollers, 'no nested sideways scroller').toBe(0);
    // zooming keeps the middle of the document in the middle
    expect(zoomed.left).toBeGreaterThan(0);

    await page.evaluate(() => {
      const s = document.querySelector<HTMLElement>('[data-preview-scroller]')!;
      s.scrollLeft = 0;
      s.focus();
    });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await state()).left, { message: 'arrow keys scroll sideways' }).toBeGreaterThan(0);
    await page.evaluate(() => {
      const s = document.querySelector<HTMLElement>('[data-preview-scroller]')!;
      s.scrollLeft = s.scrollWidth;
    });
    expect((await state()).toolbarInView, 'toolbar stays in view').toBe(true);
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, `${kind.label}-zoomed-scrolled-right.png`) });

    await dialog.getByRole('button', { name: 'Ajuster' }).click();
    await expect.poll(async () => (await state()).overflow, { message: 'fit to width' }).toBeLessThanOrEqual(0);
  });
}

// A wide spreadsheet says which columns are in view and lets a plain mouse page across it; the grid scrolls in itself.
test('preview: a wide spreadsheet can be paged across with the column buttons', async ({ asRole }) => {
  test.setTimeout(120_000);
  const { page } = await asRole('ADMIN');
  await page.route('**/api/documents/*/consultations', route =>
    route.request().method() === 'POST' ? route.fulfill({ status: 200, body: '{"data":{}}' }) : route.continue()
  );
  const doc = (await findDocs(page)).find(d => /\.xlsx$/i.test(d.name));
  test.skip(!doc, 'no Excel document on this stack');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/dao/${doc!.documentableId}`);
  await page.getByRole('tab', { name: 'Dossier', exact: true }).click();
  await page
    .getByRole('button', { name: new RegExp(`^(Aperçu : |Lire )${doc!.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('table')).toBeVisible({ timeout: 20_000 });
  const columns = dialog.getByRole('group', { name: 'Colonnes' });
  test.skip(!(await columns.isVisible()), 'this sheet fits the dialog');

  const left = () => page.evaluate(() => document.getElementById('xl-panel')!.scrollLeft);
  const next = columns.getByRole('button', { name: 'Colonnes suivantes' });
  const previous = columns.getByRole('button', { name: 'Colonnes précédentes' });
  await expect(previous).toBeDisabled();
  const before = await columns.textContent();

  await next.click();
  await expect.poll(left, { message: 'the grid moved right' }).toBeGreaterThan(0);
  await expect(columns).not.toHaveText(before!);
  await expect(previous).toBeEnabled();
  await page.screenshot({ path: path.join(SHOTS, 'excel-columns-paged.png') });

  // to the last column, then back to the first; each step waits for the smooth scroll to end
  const settle = async () => {
    let last = -1;
    await expect
      .poll(async () => {
        const now = await left();
        const still = now === last;
        last = now;
        return still;
      })
      .toBe(true);
  };
  await settle();
  for (let i = 0; i < 60 && (await next.isEnabled()); i++) {
    await next.click();
    await settle();
  }
  await expect(next).toBeDisabled();
  for (let i = 0; i < 60 && (await previous.isEnabled()); i++) {
    await previous.click();
    await settle();
  }
  await expect.poll(left).toBe(0);
  await expect(columns).toHaveText(before!);

  // the page itself never scrolls sideways: the grid does
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('the proxy serves the preview as bytes only, sandboxed and never cached', async ({ asRole }) => {
  const { page } = await asRole('ADMIN');
  await page.goto('/');
  const doc = (await findDocs(page))[0];
  test.skip(!doc, 'no document on this stack');
  const preview = await page.request.get(`/api/documents/${doc!.id}/download?preview=true`);
  expect(preview.status()).toBe(200);
  expect(preview.headers()['content-disposition']).toBeUndefined();
  expect(preview.headers()['content-security-policy']).toContain('sandbox');
  expect(preview.headers()['cache-control']).toContain('no-store');
  const download = await page.request.get(`/api/documents/${doc!.id}/download`);
  expect(download.headers()['content-disposition']).toMatch(/^attachment/);
});
