/**
 * Adds `mutateApi` to a test's `@/lib/api` mock, answering from the test's own `fetchFromApi` fake: a write the
 * fake throws on comes back as a refused result, the way lib/api.ts mutateApi reports it.
 *   vi.mock('@/lib/api', async () => (await import('@/test/characterization/with-mutate-api')).withMutateApi({ fetchFromApi: … }))
 */
export function withMutateApi<M extends { fetchFromApi: (path: string, options?: RequestInit) => Promise<unknown> }>(
  mock: M
) {
  return {
    ...mock,
    mutateApi: async (path: string, options: RequestInit = {}) => {
      try {
        return { ok: true as const, data: await mock.fetchFromApi(path, options) };
      } catch (error) {
        const status = (error as { status?: number }).status ?? 500;
        return { ok: false as const, status, serverMessage: (error as Error).message ?? '' };
      }
    },
  };
}
