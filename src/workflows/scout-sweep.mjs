import { agentStep, defineWorkflow, inputStep, outputStep, tool, toolStep } from "@future-agi/omega-core";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as Scout from "../agents/scout.mjs";
import { runOrResume } from "./runner.mjs";

function lineOf(issue) {
  return issue.textRange?.startLine ?? issue.line ?? 1;
}
async function excerpt(repo, file, line) {
  try {
    const rows = (await readFile(join(repo, file), "utf8")).split(/\r?\n/);
    const start = Math.max(0, line - 16);
    return rows
      .slice(start, line + 15)
      .map((row, index) => `${start + index + 1}: ${row}`)
      .join("\n");
  } catch {
    return "(unavailable)";
  }
}
function blocked(item, maxEffort) {
  if (item.severity === "BLOCKER") return "BLOCKER severity is never unattended.";
  if (item.issues.some((issue) => !["CODE_SMELL", "BUG"].includes(issue.type)))
    return "Only CODE_SMELL and BUG issues are eligible.";
  if (item.effortMin > maxEffort) return `Estimated effort exceeds ${maxEffort} minutes.`;
  if (/(^|\/)(test|tests|spec|fixture|fixtures|vendor|dist|build)(\/|$)|\.min\.js$/i.test(item.file))
    return "Tests, fixtures, generated, vendored, and minified files are excluded.";
  return null;
}

export async function runScoutSweep(ctx, sweepNumber) {
  const candidates = [];
  const tools = [
    tool({
      name: "fetch_issues",
      description: "Fetch baseline issues.",
      inputSchema: {},
      execute: async () => ({
        issues: await ctx.effects.once(`sweep:${sweepNumber}`, () =>
          ctx.sonar.searchIssues(ctx.config.sonarProjectKey)
        )
      })
    }),
    tool({
      name: "prefilter",
      description: "Apply deterministic safety filters.",
      inputSchema: { issues: "array" },
      execute: async ({ issues }) => {
        const known = new Set((await ctx.ledger.all()).map((entry) => entry.slug));
        const items = ctx.sonar.groupIntoItems(issues, ctx.config.maxIssuesPerItem);
        for (const item of items) {
          if (known.has(item.slug)) continue;
          const reason = blocked(item, ctx.config.maxEffortMin);
          if (reason) {
            await ctx.ledger.upsert(item.slug, { ...item, status: "skipped", reason });
            await ctx.log(
              "scout",
              "item.skipped",
              `skipped ${item.slug} (${item.issues.length} issues): ${reason}`,
              {
                slug: item.slug
              }
            );
            continue;
          }
          item.ruleName = (await ctx.sonar.ruleInfo(item.rule)).name;
          item.excerpt = await excerpt(ctx.config.targetRepo, item.file, lineOf(item.issues[0]));
          candidates.push(item);
        }
        const selected = candidates.slice(0, 25);
        return {
          candidates: selected,
          scoutInput: Scout.buildInput({
            candidates: selected,
            lessons: await ctx.lessons.recall(selected.map((item) => item.rule))
          })
        };
      }
    }),
    tool({
      name: "enqueue",
      description: "Persist scout decisions.",
      inputSchema: { text: "string" },
      execute: async ({ text }) => {
        const decisions = Scout.parse(text, candidates.slice(0, 25));
        for (const item of candidates.slice(0, 25)) {
          const decision = decisions.find((entry) => entry.slug === item.slug);
          await ctx.ledger.upsert(item.slug, { ...item, status: "discovered" });
          if (decision.verdict === "safe") {
            await ctx.ledger.setStatus(item.slug, "queued", {
              priority: decision.priority,
              reason: decision.reason
            });
            await ctx.log(
              "scout",
              "item.queued",
              `safe ${item.slug} (${item.issues.length} issues): ${decision.reason}`,
              { slug: item.slug, priority: decision.priority }
            );
          } else {
            await ctx.ledger.setStatus(item.slug, "skipped", { reason: decision.reason });
            await ctx.log(
              "scout",
              "item.skipped",
              `unsafe ${item.slug} (${item.issues.length} issues): ${decision.reason}`,
              { slug: item.slug }
            );
          }
        }
        return { decisions };
      }
    })
  ];
  const model = ctx.model;
  const workflow = defineWorkflow({
    id: "scout-sweep",
    name: "Scout sweep",
    steps: [
      inputStep(),
      toolStep("fetch_issues", "fetch_issues", { arguments: {} }),
      toolStep("prefilter", "prefilter", { arguments: { issues: "{{nodes.fetch_issues.content.issues}}" } }),
      agentStep("scout", Scout.spec(model), { input: "{{nodes.prefilter.content.scoutInput}}" }),
      toolStep("enqueue", "enqueue", { arguments: { text: "{{nodes.scout.content}}" } }),
      outputStep("final", { inputFrom: "nodes.enqueue.content" })
    ]
  }).workflow;
  return runOrResume({
    workflow,
    input: {},
    checkpointName: `sweep-${sweepNumber}`,
    shiftDir: ctx.shiftDir,
    model,
    agents: [Scout.spec(model)],
    tools,
    log: ctx.log,
    ledger: ctx.ledger,
    stepOrder: ["fetch_issues", "prefilter", "scout", "enqueue"]
  });
}
