import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { runShift, workflowFailure } from "../src/shift.mjs";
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
  await git(root, ["init", repo]);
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
    targetBase: "master",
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
