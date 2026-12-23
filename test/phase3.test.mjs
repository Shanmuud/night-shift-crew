import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { parse as parseScout } from "../src/agents/scout.mjs";
import { parse as parseGatekeeper } from "../src/agents/gatekeeper.mjs";
import { createEffects } from "../src/effects.mjs";
import { createLedger } from "../src/ledger.mjs";
import { createLessons } from "../src/lessons.mjs";
import { createLogger } from "../src/log.mjs";
import { createModel } from "../src/model.mjs";
import { createSonar } from "../src/sonar.mjs";
import { readJson, readJsonl } from "../src/store.mjs";
import { runFixIssue, worktreeName } from "../src/workflows/fix-issue.mjs";
import { candidateFacts, runScoutSweep } from "../src/workflows/scout-sweep.mjs";

const exec = promisify(execFileCallback);
async function git(cwd, args) {
  await exec("git", args, { cwd });
}
async function fixture(t) {
  const root = await mkdtemp(join(process.cwd(), ".nightshift-phase3-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = join(root, "target");
  await mkdir(join(repo, "src"), { recursive: true });
  await git(root, ["init", repo]);
  await git(repo, ["config", "user.name", "Test"]);
  await git(repo, ["config", "user.email", "test@example.invalid"]);
  await mkdir(join(repo, "node_modules"), { recursive: true });
  await writeFile(join(repo, "src", "a.js"), "const a = 1;\nconst b = 2;\n", "utf8");
  await writeFile(join(repo, "src", "b.js"), "const c = 3;\n", "utf8");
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
    },
    {
      key: "a2",
      rule: "js:R1",
      component: "project:src/a.js",
      line: 2,
      message: "second",
      type: "CODE_SMELL",
      severity: "MAJOR"
    },
    {
      key: "b1",
      rule: "js:R2",
      component: "project:src/b.js",
      line: 1,
      message: "blocked",
      type: "BUG",
      severity: "BLOCKER"
    },
    {
      key: "v1",
      rule: "js:R3",
      component: "project:src/b.js",
      line: 1,
      message: "human review required",
      type: "VULNERABILITY",
      severity: "MAJOR"
    }
  ];
  const issuesFile = join(root, "issues.json");
  await writeFile(issuesFile, JSON.stringify(issues), "utf8");
  const shiftId = "test";
  const runsDir = join(root, "runs");
  const config = {
    targetRepo: repo,
    targetBase: "master",
    targetTestCmd: 'node -e "process.exit(0)"',
    worktreesDir: join(root, "worktrees"),
    runsDir,
    sonarProjectKey: "project",
    sonarMode: "local",
    maxIssuesPerItem: 10,
    maxEffortMin: 30,
    maxDiffFiles: 3,
    maxDiffLines: 80,
    fakeSonar: true,
    fakeSonarIssues: issuesFile,
    fakeTirion: true,
    tirionBin: "tirion",
    tirionTimeoutMin: 1
  };
  const log = createLogger({ runsDir, shiftId, echo: false });
  const shiftDir = join(runsDir, shiftId);
  return {
    config,
    shiftDir,
    log,
    sonar: createSonar(config),
    model: createModel({ model: "scripted" }),
    effects: createEffects({ file: join(shiftDir, "effects.jsonl"), log }),
    ledger: createLedger({ file: join(shiftDir, "ledger.json") }),
    lessons: createLessons({ file: join(root, "memory.json"), log }),
    baseline: issues
  };
}

test("agent JSON parsers preserve fenced and fallback behavior", () => {
  const gateCases = [
    ['{"verdict":"approve","note":"plain"}', "approve"],
    ['```json\n{"verdict":"approve","note":"json fence"}\n```', "approve"],
    ['```\n{"verdict":"approve","note":"plain fence"}\n```', "approve"],
    ['before {"verdict":"approve","note":"surrounded"} after', "approve"],
    ['{"verdict":"approve","note":"{nested}"}', "approve"],
    ['{"verdict":"approve"} then {"verdict":"reject"}', "reject"],
    ["", "reject"],
    ["not JSON", "reject"]
  ];
  for (const [input, verdict] of gateCases) assert.equal(parseGatekeeper(input).verdict, verdict);

  const candidates = [{ slug: "one" }];
  const scoutCases = [
    ['[{"slug":"one","verdict":"safe"}]', "safe"],
    ['```json\n[{"slug":"one","verdict":"safe"}]\n```', "safe"],
    ['```\n[{"slug":"one","verdict":"attempt"}]\n```', "attempt"],
    ['before [{"slug":"one","verdict":"safe"}] after', "safe"],
    ['[{"slug":"one","verdict":"safe","reason":"{nested}"}]', "safe"],
    ['[{"slug":"one","verdict":"safe"}] then [{"slug":"one","verdict":"attempt"}]', "unsafe"],
    ["", "unsafe"],
    ["not JSON", "unsafe"]
  ];
  for (const [input, verdict] of scoutCases) assert.equal(parseScout(input, candidates)[0].verdict, verdict);
});

test("worktree names are compact and deterministic", () => {
  assert.equal(worktreeName("js-r1-src-a.js"), "w-a9987bdf");
});

test("sweep queues safe items and records deterministic skips", async (t) => {
  const ctx = await fixture(t);
  await runScoutSweep(ctx, 1);
  const entries = await ctx.ledger.all();
  const queued = entries.find((entry) => entry.rule === "js:R1");
  const skipped = entries.find((entry) => entry.rule === "js:R2");
  const vulnerability = entries.find((entry) => entry.rule === "js:R3");
  assert.equal(queued.status, "queued");
  assert.deepEqual(queued.facts, {});
  assert.equal(queued.scoutVerdict, "safe");
  assert.equal(skipped.status, "skipped");
  assert.deepEqual(skipped.facts, {});
  assert.equal(skipped.scoutVerdict, "unsafe");
  assert.equal(vulnerability.status, "skipped");
  assert.equal(vulnerability.reason, "Only CODE_SMELL and BUG issues are eligible.");
});

test("Scout facts identify S6861 assignments and Number replacement semantics", async (t) => {
  const ctx = await fixture(t);
  await writeFile(
    join(ctx.config.targetRepo, "src", "exports.js"),
    "export var stable = 1, mutable = 2;\nmutable += 1;\nconst parsed = parseInt('1', 10);\n",
    "utf8"
  );
  const mutable = await candidateFacts(ctx.config.targetRepo, {
    rule: "javascript:S6861",
    file: "src/exports.js",
    issues: [{ line: 1 }]
  });
  assert.deepEqual(mutable.exportedNames, [
    { name: "stable", reassigned: false, examples: [] },
    { name: "mutable", reassigned: true, examples: ["src/exports.js:2"] }
  ]);
  await writeFile(
    join(ctx.config.targetRepo, "src", "weekdays.js"),
    "var defaultLocaleWeekdays =\n  'Sunday_Monday_Tuesday_Wednesday_Thursday_Friday_Saturday'.split('_'),\n  defaultLocaleWeekdaysShort = 'Sun_Mon_Tue_Wed_Fri_Sat'.split('_'),\n  defaultWeekdaysRegex = matchWord;\ndefaultWeekdaysRegex = /weekday/;\n",
    "utf8"
  );
  const weekdays = await candidateFacts(ctx.config.targetRepo, {
    rule: "javascript:S6861",
    file: "src/weekdays.js",
    issues: [{ line: 1 }, { line: 3 }, { line: 4 }]
  });
  assert.deepEqual(weekdays.exportedNames, [
    { name: "defaultLocaleWeekdays", reassigned: false, examples: [] },
    { name: "defaultLocaleWeekdaysShort", reassigned: false, examples: [] },
    {
      name: "defaultWeekdaysRegex",
      reassigned: true,
      examples: ["src/weekdays.js:5"]
    }
  ]);
  const unknown = await candidateFacts(ctx.config.targetRepo, {
    rule: "javascript:S6861",
    file: "src/weekdays.js",
    issues: [{ line: 2 }]
  });
  assert.deepEqual(unknown, { exportedNames: [], namesUnknown: true });
  const parseIntFacts = await candidateFacts(ctx.config.targetRepo, {
    rule: "javascript:S7773",
    file: "src/exports.js",
    issues: [{ line: 3, message: "Use Number.parseInt" }]
  });
  assert.deepEqual(parseIntFacts, {
    global: "parseInt",
    coercesArgument: false,
    sameSemantics: true
  });
  const truncation = await candidateFacts(ctx.config.targetRepo, {
    rule: "javascript:S7767",
    file: "src/exports.js",
    issues: []
  });
  assert.deepEqual(truncation, { sameSemantics: false });
});
test("fix workflow creates ready patch and done checkpoint", async (t) => {
  const ctx = await fixture(t);
  await runScoutSweep(ctx, 1);
  const item = await ctx.ledger.nextQueued();
  const workflow = await runFixIssue(ctx, item);
  assert.equal(workflow.status, "succeeded", JSON.stringify(workflow));
  const result = await ctx.ledger.get(item.slug);
  assert.equal(result.status, "ready");
  assert.ok(result.branch);
  assert.match(await readFile(result.patch, "utf8"), /Nightshift-Issue/);
  assert.ok(await readJson(join(ctx.shiftDir, "checkpoints", `${item.slug}.done.json`), null));
});

test("fix workflow rejects new-code issues with their rule and line", async (t) => {
  const ctx = await fixture(t);
  ctx.sonar.newCodeIssues = async () => [
    {
      rule: "js:NEW",
      component: "project:src/a.js",
      line: 2,
      message: "introduced by the fix"
    }
  ];

  await runScoutSweep(ctx, 1);
  const item = await ctx.ledger.nextQueued();
  await runFixIssue(ctx, item);

  const result = await ctx.ledger.get(item.slug);
  assert.equal(result.status, "rejected");
  assert.match(result.reasons.join("; "), /js:NEW src\/a\.js:2: introduced by the fix/);
});

test("cloud candidate lookups use the fix branch", async (t) => {
  const ctx = await fixture(t);
  const calls = [];
  const searchIssues = ctx.sonar.searchIssues;
  ctx.config.sonarMode = "cloud";
  ctx.sonar.searchIssues = async (...args) => {
    calls.push(args);
    return searchIssues(...args);
  };
  ctx.sonar.newCodeIssues = async (...args) => {
    calls.push(args);
    return [];
  };

  await runScoutSweep(ctx, 1);
  calls.length = 0;
  const item = await ctx.ledger.nextQueued();
  await runFixIssue(ctx, item);

  assert.deepEqual(calls, [
    [ctx.config.sonarProjectKey, { branch: `nightshift/${item.slug}` }],
    [ctx.config.sonarProjectKey, { branch: `nightshift/${item.slug}` }]
  ]);
});

test("local candidate scans base then fix with distinct project versions", async (t) => {
  const ctx = await fixture(t);
  const scans = [];
  ctx.config.fakeSonar = false;
  ctx.sonar = createSonar(
    { ...ctx.config, sonarHostUrl: "http://sonar.test", sonarToken: "token" },
    {
      fetchImpl: async (url) => {
        if (url.pathname.endsWith("ce/task")) return { json: async () => ({ task: { status: "SUCCESS" } }) };
        if (url.pathname.endsWith("issues/search")) {
          const issues = url.searchParams.get("componentKeys") === "project" ? ctx.baseline : [];
          return { json: async () => ({ total: issues.length, issues }) };
        }
        if (url.pathname.endsWith("project_status"))
          return { json: async () => ({ projectStatus: { status: "OK", conditions: [] } }) };
        return { json: async () => ({ rule: { name: "Rule", htmlDesc: "Description" } }) };
      },
      run: (_file, args, options, callback) => {
        scans.push({ args, cwd: options.cwd });
        mkdir(join(options.cwd, ".scannerwork"), { recursive: true })
          .then(() =>
            writeFile(join(options.cwd, ".scannerwork", "report-task.txt"), "ceTaskId=task\n", "utf8")
          )
          .then(() => callback(null, "", ""), callback);
      }
    }
  );

  await runScoutSweep(ctx, 1);
  const item = await ctx.ledger.nextQueued();
  await runFixIssue(ctx, item);

  assert.deepEqual(
    scans.map(({ args }) => args.find((arg) => arg.startsWith("-Dsonar.projectVersion="))),
    [`-Dsonar.projectVersion=base-${item.slug}-1`, `-Dsonar.projectVersion=fix-${item.slug}-1`]
  );
  assert.match(scans[0].cwd, /[\\/]b-[a-f0-9]{8}$/);
  assert.match(scans[1].cwd, /[\\/]w-[a-f0-9]{8}$/);
});

test("fix workflow logs missing target dependencies as an operator problem", async (t) => {
  const ctx = await fixture(t);
  await rm(join(ctx.config.targetRepo, "node_modules"), { recursive: true, force: true });
  await runScoutSweep(ctx, 1);
  await runFixIssue(ctx, await ctx.ledger.nextQueued());

  const log = await readJsonl(join(ctx.shiftDir, "log.jsonl"));
  assert.ok(
    log.some(
      (entry) =>
        entry.agent === "operator" &&
        entry.event === "target.dependencies.missing" &&
        entry.message === "target dependencies are missing: run npm install in TARGET_REPO"
    )
  );
});
test("parsers accept fenced JSON and fail safe on garbage", () => {
  assert.equal(
    parseScout('```json\n[{"slug":"x","verdict":"safe","reason":"ok","priority":2}]\n```', [{ slug: "x" }])[0]
      .verdict,
    "safe"
  );
  assert.equal(
    parseScout('[{"slug":"x","verdict":"attempt","reason":"edge case","priority":2}]', [{ slug: "x" }])[0]
      .verdict,
    "attempt"
  );
  assert.equal(parseScout("nonsense", [{ slug: "x" }])[0].verdict, "unsafe");
  assert.equal(parseGatekeeper("garbage").verdict, "reject");
});
test("resume does not duplicate completed Tirion or commit effects", async (t) => {
  const ctx = await fixture(t);
  await runScoutSweep(ctx, 1);
  const item = await ctx.ledger.nextQueued();
  let crashed = false;
  ctx.hooks = {
    afterCommit: async () => {
      if (!crashed) {
        crashed = true;
        throw new Error("simulated crash");
      }
    }
  };
  const interrupted = await runFixIssue(ctx, item);
  assert.equal(interrupted.status, "failed");
  await runFixIssue(ctx, item);
  const effects = await readJsonl(join(ctx.shiftDir, "effects.jsonl"));
  for (const key of [`${item.slug}:tirion:1`, `${item.slug}:commit:1`])
    assert.equal(effects.filter((entry) => entry.key === key && entry.status === "done").length, 1);
  assert.equal((await ctx.ledger.get(item.slug)).status, "ready");
  assert.equal(
    (await readJsonl(join(ctx.shiftDir, "log.jsonl"))).find((entry) => entry.event === "workflow.resume")
      .node,
    "verify"
  );
});
