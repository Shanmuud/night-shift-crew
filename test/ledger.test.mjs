import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLedger, slugFor } from "../src/ledger.mjs";

async function newLedger() {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-ledger-"));
  return createLedger({ file: join(directory, "ledger.json") });
}

test("ledger persists issues, orders queued work, and counts statuses", async () => {
  const ledger = await newLedger();
  await ledger.upsert("low", { priority: 1, status: "queued" });
  await ledger.upsert("high", { priority: 10, status: "queued" });
  assert.equal((await ledger.nextQueued()).slug, "high");
  await ledger.setStatus("high", "in_progress", { step: "brief" });
  assert.equal((await ledger.inProgress()).step, "brief");
  assert.equal((await ledger.counts()).queued, 1);
  assert.equal((await ledger.counts()).in_progress, 1);
  assert.equal((await ledger.get("low")).status, "queued");
});

test("ledger permits transient retry transitions", async () => {
  const ledger = await newLedger();
  await ledger.upsert("issue", { status: "queued" });
  await ledger.setStatus("issue", "in_progress");
  await ledger.setStatus("issue", "queued");
  await ledger.setStatus("issue", "in_progress");
  await ledger.setStatus("issue", "rejected");
  await ledger.setStatus("issue", "queued");
  await ledger.setStatus("issue", "in_progress");
  await ledger.setStatus("issue", "failed");
  assert.equal((await ledger.setStatus("issue", "queued")).status, "queued");
});

test("slug generation preserves edge-case trimming behavior", () => {
  const cases = [
    ["--a-b--", "a-b"],
    ["---", "issue"],
    ["a", "a"],
    ["-a", "a"],
    ["a-", "a"],
    ["a--b", "a-b"],
    ["___", "issue"],
    ["a b", "a-b"]
  ];
  for (const [key, expected] of cases) assert.equal(slugFor({ key }), expected);
});

test("ledger rejects illegal transitions and makes safe slugs", async () => {
  const ledger = await newLedger();
  await ledger.upsert("issue", {});
  await assert.rejects(ledger.setStatus("issue", "ready"), /Illegal ledger status transition/);
  await assert.rejects(ledger.upsert("bad", { status: "unknown" }), /Invalid ledger status/);
  assert.equal(
    slugFor({ key: "AX-1", rule: "js:S100", component: "src/My File.js" }),
    "ax-1-js-s100-my-file-js"
  );
});
