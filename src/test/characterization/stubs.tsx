/**
 * Stand-ins for leaf components in characterization tests. A stub renders its name and a stable summary of
 * the props it received, so a test pins *what the parent passes down* without depending on the child's
 * internals. Function props become buttons named `<Component>.<prop>` that call the prop with the arguments
 * registered in `stubArgs` (default: the frozen action date), which lets a test fire any callback the parent
 * hands to a child, exactly as the real child would.
 *
 * Imports nothing from the app (see fake-backend.ts).
 */
import React from 'react';

export const ACTION_DATE = new Date('2026-03-20T09:30:00.000Z');

/** Arguments a stub passes when its `<Component>.<prop>` button is clicked */
export const stubArgs: Record<string, unknown[]> = {};

function summarize(value: unknown, depth = 0): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'function') return 'fn';
  if (value instanceof Date) return `Date(${isNaN(value.getTime()) ? 'invalid' : value.toISOString()})`;
  if (value instanceof Set) return `Set(${value.size})`;
  if (value instanceof Map) return `Map(${value.size})`;
  if (Array.isArray(value))
    return depth > 0 ? `[${value.length}]` : `[${value.map(v => summarize(v, depth + 1)).join(', ')}]`;
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    // a domain object is identified, not dumped: the parent's job is to pass the right one
    if (typeof v.id === 'string' && depth > 0) return `#${v.id}`;
    if (typeof v.id === 'string' && ('dao' in v || 'stage' in v)) return `Project#${v.id}@${String(v.stage)}`;
    if (typeof v.id === 'string' && 'role' in v) return `User#${v.id}(${String(v.role)})`;
    if (depth > 0) return '{…}';
    return `{${Object.keys(v)
      .sort()
      .map(k => `${k}: ${summarize(v[k], depth + 1)}`)
      .join(', ')}}`;
  }
  return JSON.stringify(value);
}

export function stubComponent(name: string) {
  function Stub(props: Record<string, unknown>) {
    const keys = Object.keys(props)
      .filter(k => k !== 'children')
      .sort();
    const fns = keys.filter(k => typeof props[k] === 'function');
    return (
      <div data-stub={name}>
        {`<${name} ${keys
          .filter(k => !fns.includes(k))
          .map(k => `${k}=${summarize(props[k])}`)
          .join(' ')}${fns.length ? ` callbacks=${fns.join(',')}` : ''}>`}
        {fns.map(k => (
          <button
            key={k}
            type="button"
            onClick={() => (props[k] as (...a: unknown[]) => unknown)(...(stubArgs[`${name}.${k}`] ?? [ACTION_DATE]))}
          >
            {`${name}.${k}`}
          </button>
        ))}
        {props.children as React.ReactNode}
      </div>
    );
  }
  Stub.displayName = `Stub(${name})`;
  return Stub;
}

/** A module whose named exports (and default) are stubs */
export function stubModule(...names: string[]) {
  const mod: Record<string, unknown> = {};
  for (const n of names) mod[n] = stubComponent(n);
  mod.default = mod[names[0]];
  return mod;
}
