import { afterEach, describe, expect, it } from 'vitest';
import { clearDrafts, draftKey, loadDraft, removeDraft, reviveDate, saveDraft, stripSecrets } from '@/lib/form-drafts';
import { loginUrlFor, safeReturnPath } from '@/lib/return-path';

const DAY = 24 * 60 * 60 * 1000;

afterEach(() => localStorage.clear());

describe('form drafts', () => {
  it('saves and loads per user and per form', () => {
    saveDraft('u1', 'dao-new', { title: 'Réseau' });
    expect(loadDraft('u1', 'dao-new')?.value).toEqual({ title: 'Réseau' });
    expect(loadDraft('u2', 'dao-new')).toBeNull();
    expect(loadDraft('u1', 'other')).toBeNull();
  });

  it('never stores password fields, at any depth', () => {
    saveDraft('u1', 'user', { email: 'a@b', password: 'x', nested: { confirmPassword: 'x', ok: 1 } });
    expect(JSON.parse(localStorage.getItem(draftKey('u1', 'user'))!).value).toEqual({
      email: 'a@b',
      nested: { ok: 1 },
    });
    expect(stripSecrets([{ motDePasse: 1, a: 2 }])).toEqual([{ a: 2 }]);
  });

  it('drops a draft of another version or older than 7 days', () => {
    const now = Date.now();
    saveDraft('u1', 'f', { a: 1 }, 1, now - 8 * DAY);
    expect(loadDraft('u1', 'f', 1, now)).toBeNull();
    expect(localStorage.getItem(draftKey('u1', 'f'))).toBeNull();

    saveDraft('u1', 'f', { a: 1 }, 1);
    expect(loadDraft('u1', 'f', 2)).toBeNull();
  });

  it('drops a corrupt draft instead of throwing', () => {
    localStorage.setItem(draftKey('u1', 'f'), '{not json');
    expect(loadDraft('u1', 'f')).toBeNull();
  });

  it('clearDrafts removes one user’s drafts and anyone’s expired ones', () => {
    const now = Date.now();
    saveDraft('u1', 'a', 1, 1, now);
    saveDraft('u2', 'b', 2, 1, now);
    saveDraft('u3', 'old', 3, 1, now - 8 * DAY);
    localStorage.setItem('unrelated', 'keep');
    clearDrafts('u1', now);
    expect(loadDraft('u1', 'a', 1, now)).toBeNull();
    expect(loadDraft('u2', 'b', 1, now)?.value).toBe(2);
    expect(localStorage.getItem(draftKey('u3', 'old'))).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep');
    removeDraft('u2', 'b');
    expect(loadDraft('u2', 'b')).toBeNull();
  });

  it('revives dates that went through JSON', () => {
    const d = new Date(2026, 10, 4);
    expect(reviveDate(JSON.parse(JSON.stringify(d)))?.getTime()).toBe(d.getTime());
    expect(reviveDate('nope')).toBeUndefined();
    expect(reviveDate(undefined)).toBeUndefined();
  });
});

describe('return path after login', () => {
  it('accepts paths inside the app only', () => {
    expect(safeReturnPath('/dao/123?tab=docs')).toBe('/dao/123?tab=docs');
    expect(safeReturnPath('https://evil.example')).toBeNull();
    expect(safeReturnPath('//evil.example')).toBeNull();
    expect(safeReturnPath('/\\evil.example')).toBeNull();
    expect(safeReturnPath('profile')).toBeNull();
    expect(safeReturnPath(null)).toBeNull();
  });

  // security audit R3-04: browsers strip tabs/newlines, so "/\t/evil.example" resolved to https://evil.example
  it('refuses paths that a browser would resolve to another site', () => {
    for (const from of ['/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '/x\\..\\..\\/evil', '/\u0000/evil.example']) {
      expect(safeReturnPath(from)).toBeNull();
      expect(loginUrlFor(from)).toBe('/login');
    }
    expect(safeReturnPath('/dao/a%2Fb?x=1#top')).toBe('/dao/a%2Fb?x=1#top');
  });

  it('never returns to an auth page', () => {
    expect(safeReturnPath('/login')).toBeNull();
    expect(safeReturnPath('/logout')).toBeNull();
    expect(safeReturnPath('/session-expired')).toBeNull();
    expect(safeReturnPath('/login-help')).toBe('/login-help');
  });

  it('builds the login URL', () => {
    expect(loginUrlFor('/dao/new', 'expired')).toBe('/login?from=%2Fdao%2Fnew&reason=expired');
    expect(loginUrlFor('//evil', 'expired')).toBe('/login?reason=expired');
    expect(loginUrlFor('/login')).toBe('/login');
  });
});
