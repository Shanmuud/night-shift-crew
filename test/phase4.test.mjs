import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { finishPastEndWork, loadShift, runShift, workflowFailure } from "../src/shift.mjs";
import { readJson, readJsonl } from "../src/store.mjs";

const exec = promisify(execFileCallback);

async function git(cwd, args) {
  await exec("git", args, { cwd });
}

async function fixture(t) {
  const root = await mkdtemp(join(process.cwd(), ".nightshift-phase4-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = join(root, "target");
  await mkdir(join(repo, "src"), { recursive: true });
  await git(root, ["-c", "init.defaultBranch=main", "init", repo]);
  await git(repo, ["config", "user.name", "Test"]);
  await git(repo, ["config", "user.email", "test@example.invalid"]);
  await mkdir(join(repo, "node_modules"), { recursive: true });
  await writeFile(join(repo, "src", "a.js"), "const a = 1;\n", "utf8");
  await git(repo, ["add", "."]);
  await git(repo, ["commit", "-m", "base"]);
  const issues = [
    {
      key: "a1",
      rule: "js:R1",
      component: "project:src/a.js",
      line: 1,
      message: "first",
      type: "CODE_SMELL",
      severity: "MAJOR"
    }
  ];
  const issueFile = join(root, "issues.json");
  await writeFile(issueFile, JSON.stringify(issues), "utf8");
  return {
    targetRepo: repo,
    targetBase: "main",
    targetTestCmd: 'node -e "process.exit(0)"',
    worktreesDir: join(root, "worktrees"),
    runsDir: join(root, "runs"),
    sonarProjectKey: "project",
    sonarMode: "local",
    sonarHostUrl: "http://localhost:9000",
    sonarSources: "src",
    model: "scripted",
    maxIssuesPerItem: 10,
    maxEffortMin: 30,
    maxDiffFiles: 3,
    maxDiffLines: 80,
    maxIssues: 5,
    maxAttempts: 2,
    shiftHours: 0.01,
    minMinutesPerIssue: 0.1,
    heartbeatMinutes: 0.1,
    rescanMinutes: 100,
    fakeSonar: true,
    fakeSonarIssues: issueFile,
    fakeTirion: true,
    tirionBin: "tirion",
    tirionTimeoutMin: 1,
    githubEnabled: false,
    echo: false
  };
}

test("workflow failures identify and redact their failed step", () => {
  const failure = workflowFailure(
    {
      status: "failed",
      steps: [{ nodeId: "brief" }, { nodeId: "commit", error: "token secret-value failed" }]
    },
    { sonarToken: "secret-value" }
  );
  assert.deepEqual(failure.failedStep, { node: "commit", stepIndex: 4, stepTotal: 8 });
  assert.match(failure.error, /\*\*\*/);

  const sonarFailure = workflowFailure(
    { status: "failed", steps: [{ nodeId: "input" }, { nodeId: "sonar_check", error: "failed" }] },
    {}
  );
  assert.deepEqual(sonarFailure.failedStep, { node: "sonar_check", stepIndex: 6, stepTotal: 8 });
});

test("expired running shift keeps its id and finishes only checkpointed work", async (t) => {
  const root = await mkdtemp(join(process.cwd(), ".nightshift-expired-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const runsDir = join(root, "runs");
  const shiftId = "2026-01-01-0000";
  const endsAt = "2026-01-01T00:00:00.000Z";
  await mkdir(join(runsDir, shiftId, "checkpoints"), { recursive: true });
  await writeFile(join(runsDir, "current.json"), JSON.stringify({ shiftId, status: "running", endsAt }));
  await writeFile(join(runsDir, shiftId, "checkpoints", "cut-off.json"), JSON.stringify({ checkpoint: {} }));
  const current = await loadShift({ runsDir, shiftHours: 1 }, () => new Date("2026-01-01T00:01:00Z"));
  assert.deepEqual(current, { shiftId, status: "running", endsAt, resumed: true, afterEnd: true });

  const entries = { "cut-off": { slug: "cut-off", status: "in_progress", attempt: 1 } };
  const ctx = {
    shiftDir: join(runsDir, shiftId),
    ledger: {
      all: async () => Object.values(entries),
      get: async (slug) => entries[slug],
      setStatus: async (slug, status, extra) => {
        entries[slug] = { ...entries[slug], ...extra, status };
        return entries[slug];
      }
    }
  };
  const state = { shiftId };
  const resumed = [];
  await finishPastEndWork(
    ctx,
    state,
    () => new Date("2026-01-01T00:01:00Z"),
    { requested: false },
    async (_ctx, _state, item) => {
      resumed.push(item.slug);
      await ctx.ledger.setStatus(item.slug, "ready");
    }
  );
  assert.deepEqual(resumed, ["cut-off"]);
  assert.equal(entries["cut-off"].status, "ready");
});

test("expired shift with no in-progress work writes its report and completes", async (t) => {
  const config = await fixture(t);
  const shiftId = "2026-01-01-0000";
  const shiftDir = join(config.runsDir, shiftId);
  await mkdir(shiftDir, { recursive: true });
  await writeFile(
    join(config.runsDir, "current.json"),
    JSON.stringify({
      shiftId,
      startedAt: "2025-12-31T23:00:00.000Z",
      endsAt: "2026-01-01T00:00:00.000Z",
      status: "running"
    })
  );
  await runShift({ config, now: () => new Date("2026-01-01T00:01:00Z"), sleep: async () => undefined });
  const current = await readJson(join(config.runsDir, "current.json"), null);
  const log = await readJsonl(join(shiftDir, "log.jsonl"));
  assert.equal(current.shiftId, shiftId);
  assert.equal(current.status, "ended");
  await readFile(join(shiftDir, "morning-report.md"), "utf8");
  assert.ok(log.some((entry) => entry.event === "shift.after_end"));
  assert.ok(!log.some((entry) => entry.event === "scout.sweep"));
});

test("short shift writes a complete morning report", async (t) => {
  const config = await fixture(t);
  let clock = new Date("2026-01-01T00:00:00Z");
  await runShift({
    config,
    now: () => clock,
    sleep: async (milliseconds) => {
      clock = new Date(clock.getTime() + Math.max(milliseconds, 1));
    }
  });
  const current = await readJson(join(config.runsDir, "current.json"), null);
  const report = await readFile(join(config.runsDir, current.shiftId, "morning-report.md"), "utf8");
  const html = await readFile(join(config.runsDir, current.shiftId, "morning-report.html"), "utf8");
  const ledger = await readJson(join(config.runsDir, current.shiftId, "ledger.json"), {});
  const log = await readJsonl(join(config.runsDir, current.shiftId, "log.jsonl"));
  assert.equal(current.status, "ended");
  assert.match(report, /Good morning/);
  assert.match(html, /Night Shift report/);
  assert.equal(Object.values(ledger).find((item) => item.status === "ready")?.slug, "js-r1-src-a.js");
  assert.ok(log.some((entry) => entry.event === "heartbeat"));
});
