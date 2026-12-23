import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import {
  entriesAfterRestart,
  evaluatePlugEvidence,
  fakeFixture,
  stepStarts,
  waitForFinal
} from "../scripts/pull-the-plug.mjs";
import { scoreOmega, scoreWorkTogether } from "../scripts/judge-check.mjs";

const exec = promisify(execFileCallback);

test("fake fixture always creates a committed main branch", async () => {
  for (const defaultBranch of ["main", "master"]) {
    const fixture = await fakeFixture({
      ...process.env,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "init.defaultBranch",
      GIT_CONFIG_VALUE_0: defaultBranch
    });
    try {
      const branch = await exec("git", ["branch", "--show-current"], { cwd: fixture.target });
      const commits = await exec("git", ["rev-list", "--count", "HEAD"], { cwd: fixture.target });
      assert.equal(branch.stdout.trim(), "main");
      assert.equal(commits.stdout.trim(), "1");
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
    }
  }
});

test("pull-the-plug helpers compare completed nodes around a resumed kill target", () => {
  const before = [
    { event: "step.start", slug: "item", node: "prepare_worktree" },
    { event: "step.start", slug: "item", node: "brief" },
    { event: "step.start", slug: "item", node: "tirion_fix" },
    { event: "step.start", slug: "item", node: "commit" },
    { event: "step.start", slug: "item", node: "verify" },
    { event: "step.start", slug: "item", node: "sonar_check" }
  ];
  const after = [
    { event: "step.start", slug: "item", node: "review" },
    { event: "step.start", slug: "item", node: "decide" }
  ];
  const rows = evaluatePlugEvidence({
    before,
    after,
    resume: { slug: "item", step: "sonar_check" },
    slug: "item",
    node: "sonar_check",
    duplicates: [],
    status: "ready"
  });
  assert.equal(stepStarts(before, "item").length, 6);
  assert.ok(rows.every(([, result]) => result));
  const failing = evaluatePlugEvidence({
    before,
    after: [{ event: "step.start", slug: "item", node: "commit" }],
    resume: { slug: "item", step: "sonar_check" },
    slug: "item",
    node: "sonar_check",
    duplicates: [],
    status: "ready"
  });
  assert.equal(failing[1][1], false);
});

test("pull-the-plug ignores final statuses from other ledger items", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-plug-test-"));
  const ledgerFile = join(directory, "ledger.json");
  const child = { exitCode: null };
  await writeFile(
    ledgerFile,
    JSON.stringify({ skipped: { status: "skipped" }, killed: { status: "in_progress" } })
  );
  try {
    let resolved = false;
    const finalItem = waitForFinal(ledgerFile, "killed", child, Date.now() + 2_000);
    finalItem.then(() => {
      resolved = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(resolved, false);
    await writeFile(
      ledgerFile,
      JSON.stringify({ skipped: { status: "skipped" }, killed: { status: "ready" } })
    );
    assert.deepEqual(await finalItem, { status: "ready" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("pull-the-plug checks only post-restart entries when resume is missing", () => {
  const { after, resume } = entriesAfterRestart(
    [
      { event: "step.start", slug: "item", node: "commit", ts: "2026-01-01T00:00:00.000Z" },
      { event: "step.start", slug: "item", node: "sonar_check", ts: "2026-01-01T00:01:01.000Z" }
    ],
    "2026-01-01T00:01:00.000Z"
  );
  const rows = evaluatePlugEvidence({
    before: [
      { event: "step.start", slug: "item", node: "prepare_worktree" },
      { event: "step.start", slug: "item", node: "commit" },
      { event: "step.start", slug: "item", node: "sonar_check" }
    ],
    after,
    resume,
    slug: "item",
    node: "sonar_check",
    duplicates: [],
    status: "ready"
  });
  assert.equal(rows[0][1], false);
  assert.equal(rows[1][1], true);
});

test("Omega scoring covers passing and failing evidence", () => {
  const passing = scoreOmega({
    roles: { count: 3, workflowImports: true },
    histories: { supersteps: 8 },
    plug: { passed: true },
    duplicates: [],
    longest: { durationHours: 6, maxGapMinutes: 15 }
  });
  const failing = scoreOmega({
    roles: { count: 2, workflowImports: false },
    histories: { supersteps: 0 },
    plug: null,
    duplicates: ["repeated"],
    longest: { durationHours: 1, maxGapMinutes: 16 }
  });
  assert.ok(passing.every((item) => item.passed));
  assert.ok(failing.every((item) => !item.passed));
});

test("work-together scoring covers passing and failing evidence", () => {
  const passing = scoreWorkTogether({
    ready: { complete: true, evidence: "1 ready" },
    failed: 0,
    baseline: { issues: 20, items: 10 }
  });
  const failing = scoreWorkTogether({
    ready: { complete: false, evidence: "0 ready" },
    failed: 1,
    baseline: { issues: 0, items: 0 }
  });
  assert.ok(passing.every((item) => item.passed));
  assert.ok(failing.every((item) => !item.passed));
});
