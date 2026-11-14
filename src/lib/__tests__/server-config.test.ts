import { describe, expect, it } from 'vitest';
import { checkServerConfiguration } from '@/lib/server-config';

describe('checkServerConfiguration', () => {
  it('accepts an API on the same machine, built and started with the same address', () => {
    const report = checkServerConfiguration(
      { API_URL: 'http://localhost:5010/api' },
      'http://localhost:5010/api/:path*'
    );
    expect(report).toEqual({ errors: [], warnings: [] });
  });

  it('refuses a missing API_URL', () => {
    expect(checkServerConfiguration({}, null).errors).toHaveLength(1);
    expect(checkServerConfiguration({ API_URL: '  ' }, null).errors[0]).toMatch(/API_URL is not set/);
  });

  it.each([
    ['not a URL', 'localhost:5010/api', /not a valid URL|must start with/],
    ['another scheme', 'ftp://api.example.ma/api', /must start with http/],
    ['a trailing slash', 'http://localhost:5010/api/', /must not end with a slash/],
  ])('refuses %s', (_name, value, message) => {
    expect(checkServerConfiguration({ API_URL: value }, null).errors.join(' ')).toMatch(message);
  });

  it('refuses to start a build made for another API', () => {
    const report = checkServerConfiguration({ API_URL: 'http://api-b:5010/api' }, 'http://localhost:5010/api/:path*');
    expect(report.errors.join(' ')).toMatch(/build was made for another API/);
  });

  it('does not compare when there is no build to read', () => {
    expect(checkServerConfiguration({ API_URL: 'https://api.example.ma/api' }, null)).toEqual({
      errors: [],
      warnings: [],
    });
  });

  it('warns about clear-text traffic to another machine, not to this one', () => {
    expect(checkServerConfiguration({ API_URL: 'http://10.0.0.5:5010/api' }, null).warnings).toHaveLength(1);
    expect(checkServerConfiguration({ API_URL: 'http://127.0.0.1:5010/api' }, null).warnings).toHaveLength(0);
  });
});
