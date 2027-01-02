// Per-code suppression for consecutive frames, including alternating codes
// when more than one barcode is accidentally visible. Only a gap in observations
// allows the same code again; different new barcodes are accepted immediately.
export const SCAN_ABSENCE_MS = 1800;
export function continuousScanner(absence = SCAN_ABSENCE_MS) {
  const seen = new Map<string, number>();
  return {
    reset() {
      seen.clear();
    },
    accept(code: string, at = Date.now()) {
      for (const [key, time] of seen)
        if (at - time >= absence) seen.delete(key);
      const accepted = !seen.has(code);
      seen.set(code, at);
      return accepted;
    },
  };
}
