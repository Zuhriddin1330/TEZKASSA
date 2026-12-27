export class PrintTimeoutError extends Error {
  constructor() {
    super(
      "Printer javob bermadi. Savdo saqlangan; avval qog‘ozni tekshirib, keyin qayta urinib ko‘ring.",
    );
    this.name = "PrintTimeoutError";
  }
}
export function ensureJobActive(signal: AbortSignal) {
  if (signal.aborted) throw Error("Amal bekor qilindi");
}
// The timeout only stops waiting. A job already handed to Android/printer may still finish.
export async function boundedJob<T>(
  work: (signal: AbortSignal) => Promise<T>,
  ms: number,
  controller = new AbortController(),
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const stop = new Promise<never>((_, reject) => {
    cancel = () => reject(Error("Amal bekor qilindi"));
    if (controller.signal.aborted) cancel();
    else controller.signal.addEventListener("abort", cancel, { once: true });
    timeout = setTimeout(() => {
      reject(new PrintTimeoutError());
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([
      stop,
      Promise.resolve().then(() => {
        ensureJobActive(controller.signal);
        return work(controller.signal);
      }),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    if (cancel) controller.signal.removeEventListener("abort", cancel);
  }
}
