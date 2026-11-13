import { test, expect } from '../helpers/session';

/**
 * Closing the preview while its file is still on the way cancels the download: that must stay silent (no uncaught
 * "AbortError: Aperçu fermé" in the page, which the Next dev overlay shows as a runtime error).
 */
test('closing the preview mid-download raises no uncaught error', async ({ asRole }) => {
  test.setTimeout(120_000);
  const { page } = await asRole('ADMIN');
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.name}: ${e.message}\n${e.stack ?? ''}`));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await page.route('**/api/documents/*/consultations', route =>
    route.request().method() === 'POST' ? route.fulfill({ status: 200, body: '{"data":{}}' }) : route.continue()
  );
  const res = await page.request.get('/api/documents?limit=100');
  const rows: { id: string; name: string; documentableId?: string }[] = (await res.json())?.data?.documents ?? [];
  const doc = rows.find(d => d.documentableId && /\.(pdf|docx|xlsx)$/i.test(d.name));
  test.skip(!doc, 'no previewable document on this stack');

  await page.goto(`/dao/${doc!.documentableId}`);
  await page.getByRole('tab', { name: 'Dossier', exact: true }).click();
  const open = page
    .getByRole('button', { name: new RegExp(`^(Aperçu : |Lire )${doc!.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) })
    .first();

  // the file answers slowly: the dialog closes while the headers, then the body, are still on the way
  for (const delay of [0, 300, 1500]) {
    await page.route('**/api/documents/*/download*', async route => {
      await new Promise(r => setTimeout(r, 1000));
      await route.continue();
    });
    await open.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(delay);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.waitForTimeout(1500);
    await page.unroute('**/api/documents/*/download*');
  }
  // a slow link: the dialog closes while the body is streaming in (the progress reader is mid-read)
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 50,
    downloadThroughput: 20 * 1024,
    uploadThroughput: 20 * 1024,
  });
  for (const delay of [500, 1500, 3000]) {
    await open.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(delay);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.waitForTimeout(1000);
  }
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // and once the file has fully arrived
  await open.click();
  await page.waitForTimeout(3000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);

  expect(errors.filter(e => /abort|Aperçu fermé/i.test(e))).toEqual([]);
});
