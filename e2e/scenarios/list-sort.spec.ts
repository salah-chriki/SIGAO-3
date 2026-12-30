import { test, expect } from '../helpers/session';

/**
 * A3, end to end (header → ?tri= → API sort → rows): the budget column sorts the rows, both ways, and a third click
 * goes back to the default order. The rows are polled: the table keeps the previous rows while the next page loads.
 */
const parseAmount = (text: string | null) => Number((text ?? '').replace(/[^\d,]/g, '').replace(',', '.'));
const isSorted = (values: number[], dir: 'asc' | 'desc') =>
  values.length > 1 && values.every((v, i) => i === 0 || (dir === 'asc' ? values[i - 1] <= v : values[i - 1] >= v));

test('/daos: sorting by budget orders the rows, both ways, then back to the default order', async ({ asRole }) => {
  const { page } = await asRole('ADMIN');
  await page.goto('/daos');
  const table = page.getByRole('table');
  // the budget cell is the row's right-aligned amount (page.tsx DaoRow)
  const budgets = async () =>
    (await table.locator('tbody tr td.text-right').allTextContents()).map(parseAmount);
  const stable = async () => {
    let last = '';
    await expect
      .poll(
        async () => {
          const now = JSON.stringify(await budgets());
          const same = now === last && now !== '[]';
          last = now;
          return same;
        },
        { intervals: [1000], timeout: 20000 }
      )
      .toBe(true);
    return JSON.parse(last) as number[];
  };
  const defaultOrder = await stable();

  const header = table.getByRole('columnheader', { name: /Budget/ });
  await header.getByRole('button').click();
  await expect(page).toHaveURL(/tri=budget/);
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  await expect.poll(async () => isSorted(await budgets(), 'asc'), { timeout: 15000 }).toBe(true);
  const ascending = await stable();

  await header.getByRole('button').click();
  await expect(page).toHaveURL(/tri=-budget/);
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  await expect.poll(async () => isSorted(await budgets(), 'desc'), { timeout: 15000 }).toBe(true);
  const descending = await stable();
  expect(descending[0]).toBeGreaterThanOrEqual(Math.max(...ascending));

  await header.getByRole('button').click();
  await expect(page).not.toHaveURL(/tri=/);
  await expect(header).not.toHaveAttribute('aria-sort', /.+/);
  // polled like the others: until the answer comes, the table still shows the descending rows
  await expect.poll(budgets, { timeout: 15000 }).toEqual(defaultOrder);
});
