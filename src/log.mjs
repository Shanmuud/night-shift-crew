import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { appendJsonl } from "./store.mjs";

function formatHumanTimestamp(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Create a logger that records machine-readable and human-readable shift events.
 * @param {{ runsDir: string, shiftId: string, echo?: boolean }} options Logger options.
 * @returns {(agent: string, event: string, message: string, data?: Record<string, unknown>) => Promise<void>} Event logger.
 */
export function createLogger({ runsDir, shiftId, echo = true }) {
  const shiftDirectory = join(runsDir, shiftId);
  const jsonlFile = join(shiftDirectory, "log.jsonl");
  const markdownFile = join(shiftDirectory, "log.md");

  return async function log(agent, event, message, data = {}) {
    const now = new Date();
    const entry = { ts: now.toISOString(), agent, event, message, ...data };
    const humanLine = `${formatHumanTimestamp(now)} [${agent}] ${message}`;
    await mkdir(shiftDirectory, { recursive: true });
    await appendJsonl(jsonlFile, entry);
    await appendFile(markdownFile, `${humanLine}\n`, "utf8");
    if (echo) console.log(humanLine);
  };
}
