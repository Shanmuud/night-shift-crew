import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createEffects } from "../src/effects.mjs";
import { appendJsonl } from "../src/store.mjs";

test("effects journals completed work and skips repeats", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-effects-"));
  const events = [];
  const effects = createEffects({
    file: join(directory, "effects.jsonl"),
    log: async (...args) => events.push(args)
  });
  let calls = 0;
  assert.deepEqual(await effects.once("work", async () => ({ value: ++calls })), { value: 1 });
  assert.deepEqual(await effects.once("work", async () => ({ value: ++calls })), { value: 1 });
  assert.equal(calls, 1);
  assert.equal((await effects.status("work")).status, "done");
  assert.equal(events[0][1], "effect.skip");
});

test("effects mark restarted work as interrupted and find duplicate completions", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-effects-"));
  const file = join(directory, "effects.jsonl");
  await appendJsonl(file, { key: "interrupted", status: "started" });
  await appendJsonl(file, { key: "duplicate", status: "done" });
  await appendJsonl(file, { key: "duplicate", status: "done" });
  const effects = createEffects({ file, log: async () => {} });
  let context;
  await effects.once("interrupted", async (received) => {
    context = received;
    return "ok";
  });
  assert.deepEqual(context, { interrupted: true });
  assert.deepEqual(await effects.duplicates(), ["duplicate"]);
});
