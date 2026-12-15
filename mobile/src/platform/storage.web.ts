// Browser: the same localStorage keys as the original single-file game, so progress carries over.
export async function loadStorage() {}
export const storage = {
  get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
