/**
 * Feature flags for migrations that keep the old and new code paths side by side (perf/adr/).
 *
 * A flag is on when it's set to "1" at build time (NEXT_PUBLIC_*; the pages are statically prerendered,
 * so a runtime env var wouldn't reach them). window.__SIGAO_FLAGS__ overrides it per browser, which the
 * tests and the perf comparison harness use to run both paths on one build.
 */
export interface RuntimeFlags {
  /** perf/adr/0001: load session start-up data with one server action instead of six */
  SESSION_BOOTSTRAP?: boolean;
}

declare global {
  interface Window {
    __SIGAO_FLAGS__?: RuntimeFlags;
  }
}

const buildTimeFlags: RuntimeFlags = {
  SESSION_BOOTSTRAP: process.env.NEXT_PUBLIC_SESSION_BOOTSTRAP === '1',
};

export function isFlagOn(name: keyof RuntimeFlags): boolean {
  if (typeof window !== 'undefined' && window.__SIGAO_FLAGS__ && name in window.__SIGAO_FLAGS__) {
    return window.__SIGAO_FLAGS__[name] === true;
  }
  return buildTimeFlags[name] === true;
}
