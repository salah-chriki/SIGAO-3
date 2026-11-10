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
}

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
    const doc = docs.find(d => kind.ext.test(d.name));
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
