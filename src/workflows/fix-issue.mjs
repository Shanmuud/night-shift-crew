import { agentStep, defineWorkflow, inputStep, outputStep, toolStep } from "@future-agi/omega-core";
import { tool } from "@future-agi/omega-sdk";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { runShellCommand, tailOutput } from "../command.mjs";
import { outputSecrets, redact } from "../redact.mjs";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import * as Fixer from "../agents/fixer.mjs";
import * as Gatekeeper from "../agents/gatekeeper.mjs";
import {
  commitAll,
  diffSummary,
  ensureBranch,
  ensureWorktree,
  findCommitWithTrailer,
  headSha,
  linkNodeModules,
  resetWorktree,
  revisionSha,
  worktreeIsDirty,
  removeBranch,
  removeWorktree,
  writePatch
} from "../git.mjs";
import { runTirion } from "../tirion.mjs";
import { runOrResume } from "./runner.mjs";

const exec = promisify(execFile);
const stripHtml = (text) => {
  const input = String(text ?? "");
  const parts = [];
  let cursor = 0;
  let opening;
  while ((opening = input.indexOf("<", cursor)) !== -1) {
    const closing = input.indexOf(">", opening + 1);
    if (closing === -1) break;
    parts.push(input.slice(cursor, opening), " ");
    cursor = closing + 1;
  }
  return parts.join("").concat(input.slice(cursor)).replace(/\s+/g, " ").trim();
};
const lineOf = (issue) => issue.textRange?.startLine ?? issue.line ?? 1;

export function worktreeName(slug) {
  return `w-${createHash("sha1").update(slug).digest("hex").slice(0, 8)}`;
}

function baseWorktreeName(baseSha) {
  return `b-${createHash("sha1").update(baseSha).digest("hex").slice(0, 8)}`;
}

function describeIssue(issue) {
  const rule = issue.rule ?? "unknown rule";
  const file = issue.component?.split(":").at(-1) ?? "unknown file";
  return `${rule} ${file}:${lineOf(issue)}: ${issue.message ?? ""}`;
}

function sonarFailureReason(gate, newCodeIssues) {
  const conditions = (gate.conditions ?? [])
    .filter((condition) => condition.status === "ERROR")
    .map(
      (condition) =>
        `${condition.metricKey ?? "quality gate condition"} ${condition.actualValue ?? "?"} > ${condition.errorThreshold ?? "?"}`
    );
  const issues = newCodeIssues.slice(0, 5).map(describeIssue);
  return [...conditions, ...issues].join("; ") || "SonarQube quality gate failed.";
}

function approvedBrief(brief, item) {
  const header = `File: ${item.file}; Rule: ${item.rule}`;
  const constraint =
    "Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.";
  const risk =
    item.risk === "behaviour-sensitive"
      ? "This is behaviour-sensitive: keep behaviour identical for every input you can see."
      : "";
  return `${header}\n\n${brief}\n\n${risk}\n${constraint}`;
}
async function issueContext(ctx, item) {
  const info = await ctx.sonar.ruleInfo(item.rule);
  const rows = (await readFile(join(ctx.config.targetRepo, item.file), "utf8")).split(/\r?\n/);
  const excerpts = item.issues.map((issue) => {
    const line = lineOf(issue);
    const start = Math.max(0, line - 16);
    return rows
      .slice(start, line + 15)
      .map((row, index) => `${start + index + 1}: ${row}`)
      .join("\n");
  });
  return `Rule: ${item.rule} — ${info.name}\nIntent: ${stripHtml(info.htmlDesc).slice(0, 1500)}\nFile: ${item.file}\nIssues:\n${item.issues.map((issue) => `- line ${lineOf(issue)}: ${issue.message}`).join("\n")}\nCode excerpts:\n${excerpts.join("\n---\n")}`;
}
export function isForbiddenPath(file) {
  return /(?:(^|\/)(?:test|tests|spec|fixture|fixtures)|(^|\/)(?:package(?:-lock)?\.json|\.env|[^/]+\.config\.[^/]+)$)/i.test(
    file
  );
}

function guard(diff, config, item) {
  const allowed = diff.files.every((file) => file.path === item.file);
  const passed =
    diff.files.length <= config.maxDiffFiles &&
    diff.added + diff.removed <= config.maxDiffLines &&
    diff.files.every((file) => !isForbiddenPath(file.path)) &&
    allowed;
  return {
    passed,
    files: diff.files,
    lines: diff.added + diff.removed,
    reason: passed ? "" : "Diff exceeded the allowed files, lines, or paths."
  };
}
async function fakeToolDelay(ctx) {
  if (!ctx.config.fakeTirion && !ctx.config.fakeSonar) return;
  const delay = Number(ctx.config.fakeStepDelayMs ?? 0);
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
}

function delayedTool(ctx, definition) {
  const execute = definition.execute;
  return tool({
    ...definition,
    execute: async (input) => {
      await fakeToolDelay(ctx);
      return execute(input);
    }
  });
}

async function pathExists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function packageBin(command) {
  const words = command.trim().split(/\s+/);
  if (words[0] === "npx") return words.find((word, index) => index > 0 && !word.startsWith("-"));
  if (["node", "npm", "pnpm", "yarn", "bun"].includes(words[0])) return null;
  return words[0];
}

async function assertTargetDependencies(config) {
  const nodeModules = join(config.targetRepo, "node_modules");
  const bin = packageBin(config.targetTestCmd);
  if ((await pathExists(nodeModules)) && (!bin || (await pathExists(join(nodeModules, ".bin", bin))))) return;

  const message = "target dependencies are missing: run npm install in TARGET_REPO";
  await config.log?.("operator", "target.dependencies.missing", message, {
    targetRepo: config.targetRepo,
    bin
  });
  throw new Error(message);
}

export async function resetDirtyBaseWorktree({ worktree, baseSha, slug, log }) {
  if ((await headSha(worktree)) !== baseSha || !(await worktreeIsDirty(worktree))) return false;
  await resetWorktree(worktree, baseSha);
  await log("operator", "worktree.reset", `Reset dirty worktree for ${slug}.`, { slug });
  return true;
}

async function testWorktree(command, cwd, config) {
  const result = await runShellCommand({ command, cwd, timeoutMs: 10 * 60 * 1000 });
  const secrets = outputSecrets(config);
  return {
    passed: result.exitCode === 0 && !result.timedOut,
    timedOut: result.timedOut,
    stdout: redact(tailOutput(result.stdout), secrets),
    stderr: redact(tailOutput(result.stderr), secrets)
  };
}

function recordedTests(tests) {
  return {
    ...tests,
    stdout: String(tests.stdout ?? "").slice(0, 2000),
    stderr: String(tests.stderr ?? "").slice(0, 2000)
  };
}

function recordedGuard(guardResult) {
  return { passed: guardResult.passed, reasons: guardResult.reason ? [guardResult.reason] : [] };
}

export function createFixIssueTools(ctx, item) {
  const branch = `nightshift/${item.slug}`;
  const worktree = join(ctx.config.worktreesDir, worktreeName(item.slug));
  const attempt = Number(item.attempt ?? 1);
  return [
    delayedTool(ctx, {
      name: "prepare_worktree",
      description: "Create an isolated worktree.",
      inputSchema: {},
      // Omega replays finished nodes; cut-off nodes re-run through the effects journal (`src/effects.mjs`).
      // Its git and SonarQube operations reconcile world state before repeating work.
      annotations: { idempotent: true },
      execute: async () =>
        ctx.effects.once(`${item.slug}:worktree:${attempt}`, async () => {
          await assertTargetDependencies({ ...ctx.config, log: ctx.log });
          const state = await ensureWorktree({
            repo: ctx.config.targetRepo,
            base: ctx.config.targetBase || "HEAD",
            branch,
            dir: worktree
          });
          await linkNodeModules(ctx.config.targetRepo, worktree);
          return { ...state, briefContext: await issueContext(ctx, item) };
        })
    }),
    delayedTool(ctx, {
      name: "tirion_fix",
      description: "Run Tirion from an approved brief.",
      inputSchema: { brief: "string", baseSha: "string" },
      annotations: { idempotent: true },
      execute: async ({ brief, baseSha }) => {
        const existing = await findCommitWithTrailer(worktree, baseSha, "Nightshift-Issue", item.slug);
        if (existing) return { skipped: true, sha: existing };
        await resetDirtyBaseWorktree({
          worktree,
          baseSha,
          slug: item.slug,
          log: ctx.log
        });
        const briefFile = join(ctx.shiftDir, "briefs", `${item.slug}.md`);
        const completeBrief = approvedBrief(brief, item);
        await mkdir(join(ctx.shiftDir, "briefs"), { recursive: true });
        await writeFile(briefFile, completeBrief, "utf8");
        await writeFile(
          `${briefFile}.json`,
          JSON.stringify({ file: item.file, lines: item.issues.map(lineOf) }),
          "utf8"
        );
        return ctx.effects.once(`${item.slug}:tirion:${attempt}`, () =>
          runTirion({
            config: ctx.config,
            dir: worktree,
            briefFile,
            transcriptFile: join(ctx.shiftDir, "tirion", `${item.slug}.log`),
            log: ctx.log,
            slug: item.slug
          })
        );
      }
    }),
    delayedTool(ctx, {
      name: "commit",
      description: "Commit the isolated change.",
      inputSchema: { baseSha: "string", tirion: "object" },
      annotations: { idempotent: true },
      execute: async ({ baseSha, tirion }) =>
        ctx.effects.once(`${item.slug}:commit:${attempt}`, async () => {
          const old = await findCommitWithTrailer(worktree, baseSha, "Nightshift-Issue", item.slug);
          if (old) return { sha: old, existing: true };
          const sha = await commitAll(
            worktree,
            `nightshift: fix ${item.rule}\n\nNightshift-Issue: ${item.slug}\nTirion-Session: ${tirion.sessionId ?? "unknown"}`
          );
          return { sha, noChange: !sha };
        })
    }),
    delayedTool(ctx, {
      name: "verify",
      description: "Run tests and diff guard.",
      inputSchema: { baseSha: "string" },
      annotations: { idempotent: true },
      execute: async ({ baseSha }) => {
        const diff = await diffSummary(worktree, baseSha);
        return {
          tests: await testWorktree(ctx.config.targetTestCmd, worktree, ctx.config),
          guard: guard(diff, ctx.config, item),
          diff
        };
      }
    }),
    delayedTool(ctx, {
      name: "sonar_check",
      description: "Scan and compare candidate issues.",
      inputSchema: { sha: "string", baseSha: "string" },
      annotations: { idempotent: true },
      execute: async ({ sha, baseSha }) => {
        if (!sha) return { passed: false, reason: "No change was committed." };
        return ctx.effects.once(`${item.slug}:scan:${sha}`, async () => {
          const projectKey =
            ctx.config.sonarMode === "local"
              ? `${ctx.config.sonarProjectKey}-candidate`
              : ctx.config.sonarProjectKey;
          if (ctx.config.sonarMode === "local") {
            const baseWorktree = join(ctx.config.worktreesDir, baseWorktreeName(baseSha));
            const baseBranch = `nightshift/base-${baseWorktreeName(baseSha).slice(2)}`;
            await ensureWorktree({
              repo: ctx.config.targetRepo,
              base: baseSha,
              branch: baseBranch,
              dir: baseWorktree
            });
            try {
              await linkNodeModules(ctx.config.targetRepo, baseWorktree);
              await ctx.sonar.scan({
                dir: baseWorktree,
                projectKey,
                projectVersion: `base-${item.slug}-${attempt}`
              });
            } finally {
              await removeWorktree(ctx.config.targetRepo, baseWorktree);
              await removeBranch(ctx.config.targetRepo, baseBranch);
            }
            await ctx.sonar.scan({
              dir: worktree,
              projectKey,
              projectVersion: `fix-${item.slug}-${attempt}`
            });
          } else {
            await ctx.sonar.scan({ dir: worktree, projectKey, branch });
          }
          const issueOptions = ctx.config.sonarMode === "cloud" ? { branch } : {};
          const [candidate, newCodeIssues, gate] = await Promise.all([
            ctx.sonar.searchIssues(projectKey, issueOptions),
            ctx.sonar.newCodeIssues(projectKey, issueOptions),
            ctx.sonar.qualityGate(projectKey, ctx.config.sonarMode === "cloud" ? branch : undefined)
          ]);
          const baseline = ctx.baseline ?? [];
          const compared = ctx.sonar.compareIssues(baseline, candidate, item);
          const reason =
            gate.status === "OK" && newCodeIssues.length === 0 ? "" : sonarFailureReason(gate, newCodeIssues);
          return {
            ...compared,
            gate,
            newCodeIssues,
            reason,
            passed:
              compared.targetGone &&
              compared.introduced.length === 0 &&
              newCodeIssues.length === 0 &&
              gate.status === "OK",
            baseSha
          };
        });
      }
    }),
    delayedTool(ctx, {
      name: "decide",
      description: "Apply deterministic acceptance rules.",
      inputSchema: {
        brief: "string",
        tirion: "object",
        commit: "object",
        verify: "object",
        sonar: "object",
        review: "string",
        baseSha: "string"
      },
      annotations: { idempotent: true },
      execute: async (value) => {
        const review = Gatekeeper.parse(value.review);
        const reasons = [];
        if (!value.verify.tests.passed) reasons.push("tests failed");
        if (!value.verify.guard.passed) reasons.push(value.verify.guard.reason);
        if (!value.sonar.passed) reasons.push(value.sonar.reason ?? "SonarQube did not pass");
        if (review.verdict !== "approve") reasons.push(`Gatekeeper rejected: ${review.note}`);
        const ready = reasons.length === 0;
        const effect = ready ? `${item.slug}:mark-ready` : `${item.slug}:reject`;
        const result = await ctx.effects.once(effect, async () => {
          const tests = recordedTests(value.verify.tests);
          const guardResult = recordedGuard(value.verify.guard);
          const readyBranch = `ready/${item.slug}`;
          if (ready) {
            await ensureBranch(ctx.config.targetRepo, readyBranch, value.commit.sha);
            const patch = join(ctx.shiftDir, "ready", `${item.slug}.patch`);
            await writePatch(ctx.config.targetRepo, value.baseSha, value.commit.sha, patch);
            const currentBase = await revisionSha(ctx.config.targetRepo, ctx.config.targetBase || "HEAD");
            const baseMoved = currentBase !== value.baseSha;
            let pr;
            if (ctx.config.githubEnabled) {
              const title = `nightshift: fix ${item.rule} in ${item.file}`;
              const body = `${value.brief}\n\nGatekeeper: ${review.verdict}\n${review.note}`;
              const execute = ctx.exec ?? exec;
              await execute(ctx.config.gitBin ?? process.env.GIT_BIN ?? "git", [
                "-C",
                ctx.config.targetRepo,
                "push",
                "origin",
                readyBranch
              ]);
              const listed = await execute("gh", ["pr", "list", "--head", readyBranch, "--json", "number"], {
                cwd: ctx.config.targetRepo
              });
              const existingPr = JSON.parse(listed.stdout || "[]")[0];
              if (existingPr) {
                pr = existingPr.number;
                await ctx.log("operator", "pr.reuse", `Reused draft PR for ${item.slug}.`, {
                  slug: item.slug,
                  branch: readyBranch,
                  draft: true,
                  pr
                });
              } else {
                const created = await execute(
                  "gh",
                  ["pr", "create", "--draft", "--head", readyBranch, "--title", title, "--body", body],
                  { cwd: ctx.config.targetRepo }
                );
                pr = created.stdout?.trim();
                await ctx.log("operator", "pr.create", `Created draft PR for ${item.slug}.`, {
                  slug: item.slug,
                  branch: readyBranch,
                  draft: true,
                  pr
                });
              }
            }
            await ctx.effects.once(`${item.slug}:cleanup:${attempt}`, () =>
              removeWorktree(ctx.config.targetRepo, worktree)
            );
            await ctx.ledger.setStatus(item.slug, "ready", {
              branch: readyBranch,
              readyBranch,
              patch,
              pr,
              ...(baseMoved ? { baseMoved: true, note: `base moved: ${value.baseSha}..${currentBase}` } : {}),
              tests,
              guard: guardResult,
              tirion: value.tirion,
              gatekeeper: { verdict: review.verdict, note: review.note },
              sonar: {
                targetGone: value.sonar.targetGone,
                introduced: value.sonar.introduced,
                remaining: value.sonar.remaining,
                gate: value.sonar.gate,
                newCodeIssues: value.sonar.newCodeIssues,
                gateStatus: value.sonar.gate?.status
              }
            });
            return { ready: true, branch: readyBranch, patch, gatekeeper: review };
          }
          await ctx.effects.once(`${item.slug}:cleanup:${attempt}`, () =>
            removeWorktree(ctx.config.targetRepo, worktree)
          );
          await ctx.ledger.setStatus(item.slug, "rejected", {
            reasons,
            tests,
            guard: guardResult,
            gatekeeper: { verdict: review.verdict, note: review.note },
            sonar: {
              targetGone: value.sonar.targetGone,
              introduced: value.sonar.introduced,
              remaining: value.sonar.remaining,
              gate: value.sonar.gate,
              newCodeIssues: value.sonar.newCodeIssues,
              gateStatus: value.sonar.gate?.status
            }
          });
          return { ready: false, reasons, gatekeeper: review };
        });
        await ctx.effects.once(`${item.slug}:lesson:${result.ready ? "ready" : "rejected"}`, () =>
          ctx.lessons.remember({
            rule: item.rule,
            file: item.file,
            outcome: result.ready ? "ready" : "rejected",
            reason: result.ready ? review.note : result.reasons.join("; ")
          })
        );
        return result;
      }
    })
  ];
}

export async function runFixIssue(ctx, item) {
  const tools = createFixIssueTools(ctx, item);
  const attempt = Number(item.attempt ?? 1);
  const model = ctx.model;
  const fixer = Fixer.spec(model);
  const gatekeeper = Gatekeeper.spec(model);
  const workflow = defineWorkflow({
    id: "fix-issue",
    name: "Fix issue",
    steps: [
      inputStep(),
      toolStep("prepare_worktree", "prepare_worktree", { arguments: {} }),
      agentStep("brief", fixer, { input: "{{nodes.prepare_worktree.content.briefContext}}" }),
      toolStep("tirion_fix", "tirion_fix", {
        arguments: { brief: "{{nodes.brief.content}}", baseSha: "{{nodes.prepare_worktree.content.baseSha}}" }
      }),
      toolStep("commit", "commit", {
        arguments: {
          baseSha: "{{nodes.prepare_worktree.content.baseSha}}",
          tirion: "{{nodes.tirion_fix.content}}"
        },
        retry: { maxAttempts: 1, backoffMs: 0 }
      }),
      toolStep("verify", "verify", { arguments: { baseSha: "{{nodes.prepare_worktree.content.baseSha}}" } }),
      toolStep("sonar_check", "sonar_check", {
        arguments: {
          sha: "{{nodes.commit.content.sha}}",
          baseSha: "{{nodes.prepare_worktree.content.baseSha}}"
        }
      }),
      agentStep("review", gatekeeper, {
        input:
          "## Brief\n{{nodes.brief.content}}\n\n## Risk\n{{input.risk}}\n\n## Diff\n{{nodes.verify.content.diff.text}}\n\n## Tests\nPassed: {{nodes.verify.content.tests.passed}}\nOutput tail: {{nodes.verify.content.tests.stdout}}\n{{nodes.verify.content.tests.stderr}}\n\n## Diff guard\n{{nodes.verify.content.guard}}\n\n## SonarQube\nTarget gone: {{nodes.sonar_check.content.targetGone}}\nIntroduced issues: {{nodes.sonar_check.content.introduced}}\nGate status: {{nodes.sonar_check.content.gate.status}}\nGate result: {{nodes.sonar_check.content.reason}}\nNew-code issues: {{nodes.sonar_check.content.newCodeIssues}}"
      }),
      toolStep("decide", "decide", {
        arguments: {
          brief: "{{nodes.brief.content}}",
          tirion: "{{nodes.tirion_fix.content}}",
          commit: "{{nodes.commit.content}}",
          verify: "{{nodes.verify.content}}",
          sonar: "{{nodes.sonar_check.content}}",
          review: "{{nodes.review.content}}",
          baseSha: "{{nodes.prepare_worktree.content.baseSha}}"
        }
      }),
      outputStep("final", { inputFrom: "nodes.decide.content" })
    ]
  }).workflow;
  if ((await ctx.ledger.get(item.slug))?.status === "queued")
    await ctx.ledger.setStatus(item.slug, "in_progress", { attempt });
  return runOrResume({
    workflow,
    input: {
      risk:
        item.risk === "behaviour-sensitive"
          ? "Behaviour-sensitive: verify identical behaviour for every visible input."
          : "None."
    },
    checkpointName: item.slug,
    shiftDir: ctx.shiftDir,
    model,
    agents: [fixer, gatekeeper],
    tools,
    log: ctx.log,
    ledger: ctx.ledger,
    slug: item.slug,
    stepOrder: [
      "prepare_worktree",
      "brief",
      "tirion_fix",
      "commit",
      "verify",
      "sonar_check",
      "review",
      "decide"
    ],
    afterCheckpoint: async ({ next }) => {
      if (next === "verify" && ctx.hooks?.afterCommit) await ctx.hooks.afterCommit();
    }
  });
}
