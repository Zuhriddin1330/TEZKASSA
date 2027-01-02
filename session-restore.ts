// Never turn temporary network or SecureStore errors into a fake logged-out state.
// A genuinely missing/invalid session requires sign-in; no stored token is trusted
// as permission to enter a store without a fresh server check.
export async function restoreSession<T>(
  get: () => Promise<{ data: { session: T | null }; error: unknown }>,
  stored: () => Promise<string | null>,
): Promise<{ session: T | null; retry: boolean }> {
  try {
    const result = await get();
    if (result.data.session && !result.error)
      return { session: result.data.session, retry: false };
    if (result.error) {
      return { session: null, retry: (await stored()) !== null };
    }
    return { session: null, retry: false };
  } catch {
    return { session: null, retry: true };
  }
}
