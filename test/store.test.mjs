import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendJsonl, readJson, readJsonl, writeJsonAtomic } from "../src/store.mjs";

async function temporaryDirectory() {
  return mkdtemp(join(tmpdir(), "nightshift-store-"));
}

test("store reads and atomically writes JSON", async () => {
  const directory = await temporaryDirectory();
  const file = join(directory, "nested", "state.json");
  assert.deepEqual(await readJson(file, { empty: true }), { empty: true });
  await writeJsonAtomic(file, { saved: true });
  assert.deepEqual(await readJson(file, {}), { saved: true });
  assert.match(await readFile(file, "utf8"), /"saved"/);
});

test("store appends JSONL and ignores only a torn final line", async () => {
  const directory = await temporaryDirectory();
  const file = join(directory, "events.jsonl");
  await appendJsonl(file, { number: 1 });
  await writeFile(file, `${await readFile(file, "utf8")}{"partial"`, "utf8");
  assert.deepEqual(await readJsonl(file), [{ number: 1 }]);
  await writeFile(file, "not-json\n", "utf8");
  await assert.rejects(readJsonl(file));
});
