import { readJson, writeJsonAtomic } from "./store.mjs";
import { trimChar } from "./text.mjs";

const STATUSES = ["discovered", "skipped", "queued", "in_progress", "ready", "rejected", "failed"];
const TRANSITIONS = {
  discovered: new Set(["skipped", "queued"]),
  queued: new Set(["in_progress"]),
  in_progress: new Set(["queued", "ready", "rejected", "failed"]),
  skipped: new Set(),
  ready: new Set(),
  rejected: new Set(["queued"]),
  failed: new Set(["queued"])
};

function timestamp() {
  return new Date().toISOString();
}

function validStatus(status) {
  return STATUSES.includes(status);
}

function assertTransition(from, to) {
  if (!validStatus(to) || !TRANSITIONS[from]?.has(to)) {
    throw new Error(`Illegal ledger status transition: ${from} -> ${to}.`);
  }
}

/**
 * Create a persistent per-shift issue ledger.
 * @param {{ file: string }} options Ledger storage options.
 * @returns {{ get: (slug: string) => Promise<object | undefined>, all: () => Promise<object[]>, upsert: (slug: string, patch: object) => Promise<object>, setStatus: (slug: string, status: string, extra?: object) => Promise<object>, nextQueued: () => Promise<object | undefined>, inProgress: () => Promise<object | undefined>, counts: () => Promise<Record<string, number>> }} Ledger operations.
 */
export function createLedger({ file }) {
  async function read() {
    return readJson(file, {});
  }

  async function persist(entries) {
    await writeJsonAtomic(file, entries);
  }

  return {
    async get(slug) {
      return (await read())[slug];
    },

    async all() {
      return Object.values(await read());
    },

    async upsert(slug, patch) {
      const entries = await read();
      const current = entries[slug];
      const nextStatus = patch.status ?? current?.status ?? "discovered";
      if (!validStatus(nextStatus)) throw new Error(`Invalid ledger status: ${nextStatus}.`);
      if (current && patch.status && patch.status !== current.status) {
        assertTransition(current.status, patch.status);
      }
      if (!current && nextStatus !== "discovered") assertTransition("discovered", nextStatus);

      const now = timestamp();
      const entry = {
        ...current,
        ...patch,
        slug,
        status: nextStatus,
        createdAt: current?.createdAt ?? now,
        updatedAt: now
      };
      if (nextStatus === "queued" && current?.status !== "queued") entry.queuedAt = now;
      entries[slug] = entry;
      await persist(entries);
      return entry;
    },

    async setStatus(slug, status, extra = {}) {
      const entries = await read();
      const current = entries[slug];
      if (!current) throw new Error(`Unknown ledger issue: ${slug}.`);
      if (current.status === status) return current;
      assertTransition(current.status, status);
      const now = timestamp();
      const entry = { ...current, ...extra, status, updatedAt: now };
      if (status === "queued") entry.queuedAt = now;
      entries[slug] = entry;
      await persist(entries);
      return entry;
    },

    async nextQueued() {
      const queued = (await this.all()).filter((entry) => entry.status === "queued");
      return queued.sort((left, right) => {
        const priorityDifference = (Number(right.priority) || 0) - (Number(left.priority) || 0);
        return (
          priorityDifference ||
          String(left.queuedAt ?? left.createdAt).localeCompare(String(right.queuedAt ?? right.createdAt))
        );
      })[0];
    },

    async inProgress() {
      return (await this.all()).find((entry) => entry.status === "in_progress");
    },

    async counts() {
      const result = Object.fromEntries(STATUSES.map((status) => [status, 0]));
      for (const entry of await this.all()) result[entry.status] += 1;
      return result;
    }
  };
}

/**
 * Build a concise filesystem-safe identifier from a SonarQube issue.
 * @param {{ key?: string, rule?: string, component?: string, file?: string }} issue SonarQube issue fields.
 * @returns {string} Lowercase issue slug.
 */
export function slugFor(issue) {
  const fileName = (issue.component ?? issue.file ?? "").split(/[\\/]/).at(-1);
  const source = [issue.key, issue.rule, fileName].filter(Boolean).join("-").toLowerCase();
  const slug = trimChar(source.replace(/[^a-z0-9]+/g, "-"), "-").slice(0, 80);
  return slug || "issue";
}
