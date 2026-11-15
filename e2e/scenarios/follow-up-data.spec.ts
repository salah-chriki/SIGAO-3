import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '../helpers/session';
import { API_URL } from '../fixtures/test-users';

/**
 * Data for the follow-up checks (not part of the regular suite: runs only with FOLLOW_UP_DATA=<dir>).
 *
 * 1. Fills the 2026 holidays from the proposal and confirms the four feasts at the dates the Ministère des Habous
 *    announced (Fitr 20/03, Adha 27/05, Moharram 17/06, Mawlid 25/08), recording what each change moved.
 * 2. Saves the « Délais et goulets » report over the whole data (Admin scope) for the independent recalculation
 *    (flow-audit/reconcile_goulets.py).
 *
 *   FOLLOW_UP_DATA=<dir> E2E_API_URL=http://localhost:5011/api npx playwright test e2e/scenarios/follow-up-data.spec.ts --project=chromium
 */
const OUT = process.env.FOLLOW_UP_DATA;
const ANNOUNCED: Record<string, string> = {
  'AID_AL_FITR:1447': '2026-03-20',
  'AID_AL_ADHA:1447': '2026-05-27',
  'MOHARRAM:1448': '2026-06-17',
  'AID_AL_MAWLID:1448': '2026-08-25',
};
const SOURCE = 'Communiqué du ministère des Habous (relayé par la MAP)';

test('holidays 2026 and the goulets report', async ({ asRole }) => {
  test.skip(!OUT, 'FOLLOW_UP_DATA not set');
  test.setTimeout(180_000);
  fs.mkdirSync(OUT!, { recursive: true });
  const { page, context } = await asRole('ADMIN');
  const token = (await context.cookies()).find(c => c.name === 'token')?.value;
  expect(token).toBeTruthy();
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const log: unknown[] = [];

  const proposal = await (await page.request.get(`${API_URL}/work-calendar/holidays/proposal/2026`, { headers })).json();
  log.push({ step: 'proposal', missing: proposal.days.filter((d: { state: string }) => d.state === 'missing').length });
  const applied = await page.request.post(`${API_URL}/work-calendar/holidays/proposal/2026`, { headers });
  expect(applied.ok()).toBeTruthy();
  const appliedBody = await applied.json();
  log.push({ step: 'apply', added: appliedBody.result.length, impact: appliedBody.impact });

  const calendar = await (await page.request.get(`${API_URL}/work-calendar`, { headers })).json();
  for (const [group, date] of Object.entries(ANNOUNCED)) {
    const first = calendar.holidays.find((h: { groupKey?: string; dayIndex: number }) => h.groupKey === group && h.dayIndex === 1);
    if (!first) {
      log.push({ step: 'confirm', group, skipped: 'not in calendar' });
      continue;
    }
    const res = await page.request.put(`${API_URL}/work-calendar/holidays/${first.id}`, {
      headers,
      data: { date, source: SOURCE },
    });
    const body = res.ok() ? await res.json() : await res.text();
    log.push({ step: 'confirm', group, estimated: first.date.slice(0, 10), announced: date, status: res.status(), body });
  }
  fs.writeFileSync(path.join(OUT!, 'holiday-changes.json'), JSON.stringify(log, null, 2));

  const report = await page.request.get(`${API_URL}/projects/bottlenecks?from=2026-01-01&to=2026-12-31`, { headers });
  expect(report.ok()).toBeTruthy();
  fs.writeFileSync(path.join(OUT!, 'goulets-report.json'), JSON.stringify(await report.json(), null, 2));
  const holidays = await (await page.request.get(`${API_URL}/work-calendar`, { headers })).json();
  fs.writeFileSync(path.join(OUT!, 'work-calendar.json'), JSON.stringify(holidays, null, 2));
});
