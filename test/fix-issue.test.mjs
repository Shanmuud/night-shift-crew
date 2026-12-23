import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { access, mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createFixIssueTools, worktreeName } from "../src/workflows/fix-issue.mjs";

const exec = promisify(execFileCallback);

async function git(cwd, args) {
  return exec("git", args, { cwd });
}

async function fixture(t, slug) {
  const root = await mkdtemp(join(tmpdir(), "nightshift-fix-issue-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const targetRepo = join(root, "target");
  const worktreesDir = join(root, "worktrees");
  await git(root, ["-c", "init.defaultBranch=main", "init", targetRepo]);
  await git(targetRepo, ["config", "user.name", "Test"]);
  await git(targetRepo, ["config", "user.email", "test@example.invalid"]);
  await writeFile(join(targetRepo, "a.js"), "const value = 1;\n");
  await git(targetRepo, ["add", "."]);
  await git(targetRepo, ["commit", "-m", "base"]);
  const baseSha = (await git(targetRepo, ["rev-parse", "HEAD"])).stdout.trim();
  await writeFile(join(targetRepo, "a.js"), "const value = 2;\n");
  await git(targetRepo, ["commit", "-am", "fix"]);
  const sha = (await git(targetRepo, ["rev-parse", "HEAD"])).stdout.trim();
  const worktree = join(worktreesDir, worktreeName(slug));
  await mkdir(worktreesDir, { recursive: true });
  await git(targetRepo, ["worktree", "add", "-b", `nightshift/${slug}`, worktree, sha]);
  return { root, targetRepo, worktree, baseSha, sha, worktreesDir };
}

function decisionValue({ baseSha, sha, testsPassed = true, guardPassed = true }) {
  return {
    brief: "Fix the issue.",
    tirion: { sessionId: "session" },
    commit: { sha },
    verify: {
      tests: { passed: testsPassed, timedOut: false, stdout: "x".repeat(2500), stderr: "stderr" },
      guard: {
        passed: guardPassed,
        reason: guardPassed ? "" : "Diff exceeded the allowed files, lines, or paths."
      }
    },
    sonar: {
      passed: true,
      targetGone: true,
      introduced: [],
      remaining: [],
      gate: { status: "OK" },
      newCodeIssues: []
    },
    review: JSON.stringify({ verdict: "approve", note: "Looks good." }),
    baseSha
  };
}

function context({ targetRepo, worktreesDir, worktree, events, githubEnabled = false, existingPr = false }) {
  const statuses = [];
  return {
    statuses,
    ctx: {
      config: { targetRepo, targetBase: "main", worktreesDir, githubEnabled, gitBin: "git" },
      shiftDir: join(worktreesDir, "..", "shift"),
      effects: { once: async (_key, fn) => fn({ interrupted: false }) },
      ledger: {
        setStatus: async (slug, status, value) => {
          if (worktree) await assert.rejects(access(worktree));
          events.push(`status:${status}`);
          statuses.push({ slug, status, ...value });
        }
      },
      lessons: { remember: async () => undefined },
      log: async (_agent, event, _message, data) => events.push({ event, ...data }),
      exec: async (command, args) => {
        events.push({ command, args });
        if (command === "gh" && args[1] === "list") {
          return { stdout: existingPr ? '[{"number": 41}]' : "[]" };
        }
        if (command === "gh" && args[1] === "create") return { stdout: "42\n" };
        return { stdout: "" };
      }
    }
  };
}

async function decide(ctx, item, value) {
  const tool = createFixIssueTools(ctx, item).find((candidate) => candidate.name === "decide");
  return tool.execute(value);
}

test("decide cleans up before final statuses and persists verify outcomes", async (t) => {
  const slug = "rejected";
  const state = await fixture(t, slug);
  const events = [];
  const { ctx, statuses } = context({ ...state, events });
  await decide(
    ctx,
    { slug, rule: "js:R1", file: "a.js" },
    decisionValue({ ...state, testsPassed: false, guardPassed: false })
  );

  assert.equal(statuses[0].status, "rejected");
  assert.equal(events.at(-1), "status:rejected");
  assert.equal(statuses[0].tests.stdout.length, 2000);
  assert.deepEqual(statuses[0].guard, {
    passed: false,
    reasons: ["Diff exceeded the allowed files, lines, or paths."]
  });
});

test("decide opens draft PRs from ready branches and records base movement", async (t) => {
  const slug = "created";
  const state = await fixture(t, slug);
  const events = [];
  const { ctx, statuses } = context({ ...state, events, githubEnabled: true });
  await decide(ctx, { slug, rule: "js:R1", file: "a.js" }, decisionValue(state));

  const readyBranch = `ready/${slug}`;
  const gitPush = events.find((event) => event.command === "git");
  const ghList = events.find((event) => event.command === "gh" && event.args[1] === "list");
  const ghCreate = events.find((event) => event.command === "gh" && event.args[1] === "create");
  assert.ok(gitPush.args.includes(readyBranch));
  assert.ok(ghList.args.includes(readyBranch));
  assert.ok(ghCreate.args.includes(readyBranch));
  assert.deepEqual(
    events.find((event) => event.event === "pr.create"),
    {
      event: "pr.create",
      slug,
      branch: readyBranch,
      draft: true,
      pr: "42"
    }
  );
  assert.equal(statuses[0].branch, readyBranch);
  assert.equal(statuses[0].tests.passed, true);
  assert.deepEqual(statuses[0].guard, { passed: true, reasons: [] });
  assert.equal(statuses[0].baseMoved, true);
  assert.match(statuses[0].note, /^base moved:/);
  assert.equal(events.at(-1), "status:ready");
});

test("decide reuses an existing draft PR from the ready branch", async (t) => {
  const slug = "reused";
  const state = await fixture(t, slug);
  const events = [];
  const { ctx } = context({ ...state, events, githubEnabled: true, existingPr: true });
  await decide(ctx, { slug, rule: "js:R1", file: "a.js" }, decisionValue(state));

  const reuse = events.find((event) => event.event === "pr.reuse");
  assert.deepEqual(reuse, { event: "pr.reuse", slug, branch: `ready/${slug}`, draft: true, pr: 41 });
  assert.equal(
    events.some((event) => event.command === "gh" && event.args[1] === "create"),
    false
  );
});
