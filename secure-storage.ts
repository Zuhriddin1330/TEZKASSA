// Chunked atomic adapter: only the generation pointer is overwritten after all chunks are saved.
// This avoids SecureStore's platform-specific large value limits for Supabase sessions.
type SecureKV = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};
export function secureSessionStorage(kv: SecureKV, generation: () => string) {
  const chains = new Map<string, Promise<unknown>>();
  function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const run = (chains.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    chains.set(key, run);
    void run
      .finally(() => {
        if (chains.get(key) === run) chains.delete(key);
      })
      .catch(() => {});
    return run;
  }
  const base = (key: string) => "tk09." + key.replace(/[^A-Za-z0-9_.-]/g, "_");
  const pointer = async (key: string) => {
    const value = await kv.getItemAsync(base(key));
    if (!value) return null;
    try {
      const p = JSON.parse(value);
      if (
        typeof p.g === "string" &&
        /^[A-Za-z0-9_-]+$/.test(p.g) &&
        Number.isInteger(p.n) &&
        p.n >= 1 &&
        p.n <= 128
      )
        return p;
    } catch {}
    throw Error("Secure session metadata cannot be read");
  };
  const part = (key: string, g: string, i: number) =>
    base(key) + "." + g + "." + i;
  async function cleanup(key: string, p: { g: string; n: number } | null) {
    if (p)
      await Promise.all(
        Array.from({ length: p.n }, (_, i) =>
          kv.deleteItemAsync(part(key, p.g, i)).catch(() => {}),
        ),
      );
  }
  return {
    getItem: (key: string) =>
      serial(key, async () => {
        const p = await pointer(key);
        if (!p) return null;
        const values = await Promise.all(
          Array.from({ length: p.n }, (_, i) =>
            kv.getItemAsync(part(key, p.g, i)),
          ),
        );
        if (values.some((v) => v === null))
          throw Error("Secure session data is incomplete");
        return values.join("");
      }),
    setItem: (key: string, value: string) =>
      serial(key, async () => {
        const old = await pointer(key),
          g = generation();
        // 400 UTF-16 code units = at most 1600 UTF-8 bytes. Avoid splitting surrogate pairs.
        const chars = Array.from(value),
          pieces: string[] = [];
        for (let i = 0; i < chars.length; i += 400)
          pieces.push(chars.slice(i, i + 400).join(""));
        if (!pieces.length) pieces.push("");
        if (pieces.length > 128) throw Error("Session is too large");
        const next = { g, n: pieces.length };
        try {
          for (let i = 0; i < pieces.length; i++)
            await kv.setItemAsync(part(key, g, i), pieces[i]);
          await kv.setItemAsync(base(key), JSON.stringify(next));
        } catch (e) {
          await cleanup(key, next);
          throw e;
        }
        await cleanup(key, old);
      }),
    removeItem: (key: string) =>
      serial(key, async () => {
        const old = await pointer(key).catch(() => null);
        await kv.deleteItemAsync(base(key));
        await cleanup(key, old);
      }),
  };
}
