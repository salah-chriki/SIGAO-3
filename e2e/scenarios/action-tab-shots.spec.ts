import path from 'path';
import { test, expect } from '../helpers/session';
import { API_URL, type TestRole } from '../fixtures/test-users';

/**
 * Screenshots of the DAO "Action" tab, one per role and stage (where the role acts, and one where it waits).
 * Read-only: nothing is clicked. One page load per test (several loads in one test end on the sign-in page).
 * Output: ../ux-audit/screens/action-tab/<ACTION_SHOTS label>/.
 */

const LABEL = process.env.ACTION_SHOTS ?? 'current';
const SHOTS = path.resolve(process.cwd(), '../ux-audit/screens/action-tab', LABEL);

const CASES: [TestRole, string][] = [
  ['ST', 'ELABORATION'],
  ['ST', 'CONTRACTING'],
  ['SM', 'VALIDATION_SM'],
  ['SM', 'READY_FOR_PUBLICATION'],
  ['SM', 'TENDERING'],
  ['SM', 'AWARDING'],
  ['SM', 'CONTRACTING'],
  ['SM', 'VALIDATION_CE'],
  ['CE', 'VALIDATION_CE'],
  ['CE', 'AWARDING'],
  ['SB', 'VALIDATION_ESTIMATION_SB'],
  ['SB', 'TENDERING'],
];

for (const [role, stage] of CASES) {
  test(`action tab: ${role} at ${stage}`, async ({ asRole }) => {
    test.setTimeout(90_000);
    const { page, context } = await asRole(role);
    const token = (await context.cookies()).find(c => c.name === 'token')?.value;
    expect(token).toBeTruthy();
    const res = await page.request.get(`${API_URL}/projects/summary?pageSize=200`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const rows: { id: string; stage: string }[] = (await res.json())?.items ?? [];
    const project = rows.find(r => r.stage === stage);
    test.skip(!project, `no project at ${stage} for ${role}`);

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/dao/${project!.id}`);
    const tab = page.getByRole('tab', { name: /^Action/ });
    await expect(tab).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${SHOTS}/${role}-${stage}-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/${role}-${stage}-phone.png`, fullPage: true });
  });
}
