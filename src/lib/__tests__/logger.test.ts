import { describe, expect, it } from 'vitest';
import { correlationIdOf, sanitize, sanitizeString } from '../logger';

describe('logger sanitization', () => {
  it('redacts values whose key names a secret, at any depth', () => {
    const out = sanitize({
      email: 'jane.doe@sigao.ma',
      password: 'S3cret!',
      nested: { Authorization: 'Bearer abc', resetToken: 'xyz', count: 3 },
    }) as Record<string, any>;
    expect(out.password).toBe('***REDACTED***');
    expect(out.nested.Authorization).toBe('***REDACTED***');
    expect(out.nested.resetToken).toBe('***REDACTED***');
    expect(out.nested.count).toBe(3);
    expect(out.email).toBe('j***@sigao.ma');
  });

  it('removes JWTs and bearer values from free text and escapes line breaks', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
    const s = sanitizeString(`upstream said: Authorization: Bearer ${jwt}\nforged line`);
    expect(s).not.toContain(jwt);
    expect(s).not.toContain('\n');
    expect(s).toContain('\\n');
  });

  it('serializes errors and survives circular references', () => {
    const a: Record<string, unknown> = { name: 'a' };
    a.self = a;
    const out = sanitize({ a, err: new Error('failed for bob@example.org') }) as Record<string, any>;
    expect(out.a.self).toBe('[circular]');
    expect(out.err.message).toBe('failed for b***@example.org');
  });

  it('keeps a well-formed incoming correlation id and replaces anything else', () => {
    expect(correlationIdOf({ headers: new Headers({ 'x-correlation-id': 'abc-123-def-456' }) })).toBe('abc-123-def-456');
    const generated = correlationIdOf({ headers: new Headers({ 'x-correlation-id': '<script>' }) });
    expect(generated).not.toBe('<script>');
    expect(generated).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);
  });
});
