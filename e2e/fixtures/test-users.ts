export type TestRole = 'ST' | 'SM' | 'CE' | 'SB' | 'SOR' | 'TP' | 'ADMIN';

export interface TestUser {
  role: TestRole;
  email: string;
  password: string;
  storageStatePath: string;
}

function envOrThrow(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(
      `Missing env var ${key}. Copy .env.test.local.example to .env.test.local and fill in credentials.`,
    );
  }
  return value;
}

export const TEST_USERS: Record<TestRole, TestUser> = {
  ST: {
    role: 'ST',
    email: envOrThrow('TEST_USER_ST_EMAIL'),
    password: envOrThrow('TEST_USER_ST_PASSWORD'),
    storageStatePath: 'e2e/.auth/st.json',
  },
  SM: {
    role: 'SM',
    email: envOrThrow('TEST_USER_SM_EMAIL'),
    password: envOrThrow('TEST_USER_SM_PASSWORD'),
    storageStatePath: 'e2e/.auth/sm.json',
  },
  CE: {
    role: 'CE',
    email: envOrThrow('TEST_USER_CE_EMAIL'),
    password: envOrThrow('TEST_USER_CE_PASSWORD'),
    storageStatePath: 'e2e/.auth/ce.json',
  },
  SB: {
    role: 'SB',
    email: envOrThrow('TEST_USER_SB_EMAIL'),
    password: envOrThrow('TEST_USER_SB_PASSWORD'),
    storageStatePath: 'e2e/.auth/sb.json',
  },
  SOR: {
    role: 'SOR',
    email: envOrThrow('TEST_USER_SOR_EMAIL'),
    password: envOrThrow('TEST_USER_SOR_PASSWORD'),
    storageStatePath: 'e2e/.auth/sor.json',
  },
  TP: {
    role: 'TP',
    email: envOrThrow('TEST_USER_TP_EMAIL'),
    password: envOrThrow('TEST_USER_TP_PASSWORD'),
    storageStatePath: 'e2e/.auth/tp.json',
  },
  ADMIN: {
    role: 'ADMIN',
    email: envOrThrow('TEST_USER_ADMIN_EMAIL'),
    password: envOrThrow('TEST_USER_ADMIN_PASSWORD'),
    storageStatePath: 'e2e/.auth/admin.json',
  },
};

export const API_URL = process.env.E2E_API_URL || 'http://localhost:5010/api';
export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';
