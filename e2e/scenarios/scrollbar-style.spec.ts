import { test, expect } from '../helpers/session';

/**
 * Every scroll box inside the page gets the themed slim scrollbar (globals.css `:where(body *)`), the page itself
 * keeps the browser's. Headless screenshots hide scrollbars, so this reads the computed style instead.
 */
test('scroll boxes use the themed scrollbar; the page keeps the browser’s', async ({ asRole }) => {
  const { page } = await asRole('SM');
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await page.locator('.header-panel-scroll').waitFor();

  const styles = await page.evaluate(() => {
    const read = (el: Element | null) =>
      el ? { width: getComputedStyle(el).scrollbarWidth, color: getComputedStyle(el).scrollbarColor } : null;
    return {
      html: read(document.documentElement),
      panel: read(document.querySelector('.header-panel-scroll')),
      table: read(document.querySelector('.scrollbar-themed')),
      anyDiv: read(document.querySelector('main div')),
    };
  });
  console.log(JSON.stringify(styles));
  expect(styles.html?.width).toBe('auto');
  for (const box of [styles.panel, styles.anyDiv]) {
    expect(box?.width).toBe('thin');
    expect(box?.color).not.toBe('auto');
  }
});
