// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { contentSecurityPolicy } from '../content-security-policy';
import { middleware } from '@/middleware';

// security audit 2026-11-14 (A14-16): scripts run only with the request's nonce
describe('content security policy', () => {
  const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(policy ?? '')?.[1];

  it('allows scripts only through the nonce, and nothing framing the app', () => {
    const policy = contentSecurityPolicy('abc', false);
    expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(policy).not.toContain('unsafe-eval');
    expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });

  it('allows eval and hot reload in development only', () => {
    expect(contentSecurityPolicy('abc', true)).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy('abc', true)).toContain('connect-src \'self\' ws: wss:');
  });

  it('gives every page request a nonce of its own, on the response and on the request Next.js renders', () => {
    const first = middleware(new NextRequest('http://app.test/daos'));
    const second = middleware(new NextRequest('http://app.test/daos'));
    const nonce = nonceOf(first.headers.get('content-security-policy'));
    expect(nonce).toMatch(/^[A-Za-z0-9+/=]{20,}$/);
    expect(nonceOf(second.headers.get('content-security-policy'))).not.toBe(nonce);
    expect(nonceOf(first.headers.get('x-middleware-request-content-security-policy'))).toBe(nonce);
  });

  it('leaves API calls without a page policy', () => {
    const response = middleware(new NextRequest('http://app.test/api/projects'));
    expect(response.headers.get('content-security-policy')).toBeNull();
    expect(response.headers.get('x-correlation-id')).toBeTruthy();
  });
});
