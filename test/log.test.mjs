import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogger } from "../src/log.mjs";
import { readJsonl } from "../src/store.mjs";

test("logger writes machine and human shift logs", async () => {
  const runsDir = await mkdtemp(join(tmpdir(), "nightshift-log-"));
  const log = createLogger({ runsDir, shiftId: "2026-01-01-0101", echo: false });
  await log("scout", "issue.found", "Found an issue", { key: "A-1" });

  const directory = join(runsDir, "2026-01-01-0101");
  assert.deepEqual(await readJsonl(join(directory, "log.jsonl")), [
    {
      ts: (await readJsonl(join(directory, "log.jsonl")))[0].ts,
      agent: "scout",
      event: "issue.found",
      message: "Found an issue",
      key: "A-1"
    }
  ]);
  assert.match(
    await readFile(join(directory, "log.md"), "utf8"),
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \[scout\] Found an issue\n$/
  );
});
