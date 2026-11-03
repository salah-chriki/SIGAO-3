// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { jwtExpiry, sessionPlaceholder } from '../session-token';
import { isTokenExpired } from '../auth-utils';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const realJwt = (exp: number) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp, role: 'Admin', sub: 'u1' })}.real-signature`;

describe('session placeholder', () => {
  it('carries the expiry and nothing else of the real token', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const placeholder = sessionPlaceholder(realJwt(exp));
    expect(jwtExpiry(placeholder)).toBe(exp);
    expect(placeholder).not.toContain('real-signature');
    expect(Buffer.from(placeholder.split('.')[1], 'base64').toString()).not.toContain('Admin');
    expect(placeholder.endsWith('.')).toBe(true); // unsigned
  });

  it('is read by the client-side expiry check', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isTokenExpired(sessionPlaceholder(realJwt(now + 3600)))).toBe(false);
    expect(isTokenExpired(sessionPlaceholder(realJwt(now - 60)))).toBe(true);
  });
});
