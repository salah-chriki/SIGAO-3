/**
 * Runs once when the Next.js server starts (not during `next build`). In production a missing or inconsistent
 * API_URL stops the start here, with the reason in the log, instead of every page failing later with a network
 * error; in development the default (http://localhost:5010/api) applies and nothing is checked.
 */
export async function register() {
  // This exact form (a positive test on NEXT_RUNTIME around the import) is what lets the bundler leave the
  // Node-only module out of the edge build of this file.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { verifyServerConfigurationAtStartup } = await import('@/lib/server-config');
    verifyServerConfigurationAtStartup();
  }
}
