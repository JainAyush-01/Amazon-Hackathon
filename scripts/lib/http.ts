const USER_AGENT = "RaahRakshak demo-data builder (AWS Winter Hacks 2026 project)";

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function fetchJson<T>(url: string, { attempts = 3, timeoutMs = 30_000 } = {}): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(2000 * attempt);
    }
  }
  throw lastError;
}

/** JSON with every flat object (no nested objects or arrays) kept on one line, for readable generated files. */
export function toCompactJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(
    /\{\n[^{}[\]]*?\n\s*\}/g,
    (block) => `{ ${block.slice(1, -1).trim().split(/,\s*\n\s*/).join(", ")} }`,
  );
}
