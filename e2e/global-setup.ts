import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '..', '.env.test.local') });

import { TEST_USERS, TestRole } from './fixtures/test-users';
import { loginViaApi, buildStorageState } from './helpers/auth';

async function globalSetup() {
  const authDir = path.resolve(__dirname, '.auth');
  if (!fs.existsSync(authDir)) {
    fs.mkdirSync(authDir, { recursive: true });
  }

  const roles = Object.keys(TEST_USERS) as TestRole[];
  console.log(`\n[e2e setup] Authenticating ${roles.length} test users...`);

  for (const role of roles) {
    const user = TEST_USERS[role];
    try {
      const { token } = await loginViaApi(user);
      const state = buildStorageState(token);
      fs.writeFileSync(
        path.resolve(__dirname, '..', user.storageStatePath),
        JSON.stringify(state, null, 2),
      );
      console.log(`[e2e setup] ✓ ${role} authenticated`);
    } catch (error) {
      console.error(`[e2e setup] ✗ ${role} failed:`, (error as Error).message);
      throw error;
    }
  }

  console.log('[e2e setup] All users authenticated.\n');
}

export default globalSetup;
