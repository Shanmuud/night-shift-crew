import { appendJsonl, readJsonl } from "./store.mjs";

/**
 * Create a crash-safe journal for idempotent side effects.
 * @param {{ file: string, log: (agent: string, event: string, message: string, data?: Record<string, unknown>) => Promise<void> }} options Journal options.
 * @returns {{ once: (key: string, fn: (context: { interrupted: boolean }) => Promise<unknown>) => Promise<unknown>, status: (key: string) => Promise<object | undefined>, duplicates: () => Promise<string[]> }} Journal operations.
 */
export function createEffects({ file, log }) {
  async function eventsFor(key) {
    return (await readJsonl(file)).filter((entry) => entry.key === key);
  }

  return {
    async once(key, fn) {
      const events = await eventsFor(key);
      const completed = events.findLast((entry) => entry.status === "done");
      if (completed) {
        await log("effects", "effect.skip", `Skipped completed effect ${key}`, { key });
        return completed.result;
      }

      const interrupted = events.some((entry) => entry.status === "started");
      await appendJsonl(file, { ts: new Date().toISOString(), key, status: "started" });
      const result = await fn({ interrupted });
      await appendJsonl(file, { ts: new Date().toISOString(), key, status: "done", result });
      return result;
    },

    async status(key) {
      const events = await eventsFor(key);
      return events.at(-1);
    },

    async duplicates() {
      const doneCounts = new Map();
      for (const entry of await readJsonl(file)) {
        if (entry.status === "done") doneCounts.set(entry.key, (doneCounts.get(entry.key) ?? 0) + 1);
      }
      return [...doneCounts].filter(([, count]) => count > 1).map(([key]) => key);
    }
  };
}
