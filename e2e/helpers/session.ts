import { test as base, type Page, type BrowserContext } from '@playwright/test';
import { TEST_USERS, TestRole, TestUser } from '../fixtures/test-users';

export const test = base.extend<{
  asRole: (role: TestRole) => Promise<{ page: Page; context: BrowserContext; user: TestUser }>;
}>({
  asRole: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];

    const asRole = async (role: TestRole) => {
      const user = TEST_USERS[role];
      const context = await browser.newContext({ storageState: user.storageStatePath });
      contexts.push(context);
      const page = await context.newPage();
      return { page, context, user };
    };

    await use(asRole);

    for (const ctx of contexts) await ctx.close();
  },
});

export { expect } from '@playwright/test';
