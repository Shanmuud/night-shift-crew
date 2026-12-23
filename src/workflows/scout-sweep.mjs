import { agentStep, defineWorkflow, inputStep, outputStep, toolStep } from "@future-agi/omega-core";
import { tool } from "@future-agi/omega-sdk";
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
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
export function isBlockedPath(file) {
  return /(?:(^|\/)(?:test|tests|spec|fixture|fixtures|vendor|dist|build)(?:\/|$)|\.min\.js$)/i.test(file);
}

function blocked(item, maxEffort) {
  if (item.severity === "BLOCKER") return "BLOCKER severity is never unattended.";
  if (item.issues.some((issue) => !["CODE_SMELL", "BUG"].includes(issue.type)))
    return "Only CODE_SMELL and BUG issues are eligible.";
  if (item.effortMin > maxEffort) return `Estimated effort exceeds ${maxEffort} minutes.`;
  if (isBlockedPath(item.file))
    return "Tests, fixtures, generated, vendored, and minified files are excluded.";
  return null;
}

export function isTestPath(file) {
  return /(?:(^|\/)(?:test|tests|spec|fixture|fixtures)(?:\/|$)|\.(?:test|spec)\.[^/]+$)/i.test(file);
}
const identifier = /[A-Za-z_$][\w$]*/;

function declarationAt(source, line) {
  const rows = source.split(/\r?\n/);
  if (line < 1 || line > rows.length) return { namesUnknown: true };
  const start = rows.slice(0, line - 1).reduce((total, row) => total + row.length + 1, 0);
  const prefix = source.slice(start).match(/^\s*(?:export\s+)?(?:var|let)\s+/);
  if (!prefix) return { names: [] };
  const limit = rows.slice(line - 1, line + 199).join("\n").length + start;
  const names = [];
  let index = start + prefix[0].length;
  let expectName = true;
  let depth = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (; index < source.length && index < limit; index += 1) {
    const character = source[index];
    const next = source[index + 1];
    if (lineComment) {
      if (character === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === "*" && next === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (!escaped && character === quote) quote = "";
      escaped = !escaped && character === "\\";
      continue;
    }
    if (character === "/" && next === "/") {
      lineComment = true;
      index += 1;
      continue;
    }
    if (character === "/" && next === "*") {
      blockComment = true;
      index += 1;
      continue;
    }
    if (["'", '"', "`"].includes(character)) {
      quote = character;
      continue;
    }
    if (character === "/") {
      quote = "/";
      continue;
    }
    if (depth === 0 && expectName) {
      const match = source.slice(index).match(new RegExp(`^${identifier.source}`));
      if (match) {
        names.push(match[0]);
        index += match[0].length - 1;
        expectName = false;
        continue;
      }
      if (!/\s/.test(character)) return { namesUnknown: true };
      continue;
    }
    if ("([{".includes(character)) depth += 1;
    else if (")] }".replace(" ", "").includes(character)) {
      depth -= 1;
      if (depth < 0) return { namesUnknown: true };
    } else if (depth === 0 && character === ",") expectName = true;
    else if (depth === 0 && character === ";") {
      const endLine = line + (source.slice(start, index).match(/\n/g)?.length ?? 0);
      return {
        names,
        declarationLines: new Set(Array.from({ length: endLine - line + 1 }, (_, offset) => line + offset))
      };
    }
  }
  return { namesUnknown: true };
}

function exportedNames(source, issueLines) {
  const names = new Set();
  const declarationLines = new Set();
  for (const line of issueLines) {
    const declaration = declarationAt(source, line);
    if (declaration.namesUnknown) return { names: [], namesUnknown: true };
    for (const name of declaration.names) names.add(name);
    for (const declarationLine of declaration.declarationLines ?? []) declarationLines.add(declarationLine);
  }
  return { names: [...names], declarationLines, namesUnknown: false };
}

async function sourceFiles(root) {
  const paths = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) paths.push(path);
    }
  }
  try {
    await visit(root);
  } catch {
    return [];
  }
  return paths;
}

function reassignmentPattern(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?:\\b${escaped}\\b\\s*(?:=(?!=)|\\+=|-=|\\*=|\\/=|%=|&=|\\|=|\\^=|<<=|>>=|>>>=)|(?:\\+\\+|--)\\s*\\b${escaped}\\b|\\b${escaped}\\b\\s*(?:\\+\\+|--))`
  );
}

export async function candidateFacts(repo, item) {
  if (/(:|^)S6861$/i.test(item.rule)) {
    const issueLines = new Set(item.issues.map(lineOf));
    let source = "";
    try {
      source = await readFile(join(repo, item.file), "utf8");
    } catch {
      return { exportedNames: [], namesUnknown: true };
    }
    const parsed = exportedNames(source, issueLines);
    if (parsed.namesUnknown) return { exportedNames: [], namesUnknown: true };
    const names = parsed.names;
    const declarationLines = parsed.declarationLines;
    const files = await sourceFiles(join(repo, "src"));
    return {
      exportedNames: await Promise.all(
        names.map(async (name) => {
          const examples = [];
          const pattern = reassignmentPattern(name);
          for (const path of files) {
            const file = relative(repo, path).replaceAll("\\", "/");
            if (isTestPath(file)) continue;
            const rows = (await readFile(path, "utf8")).split(/\r?\n/);
            for (let index = 0; index < rows.length; index += 1) {
              if (file === item.file && declarationLines.has(index + 1)) continue;
              if (pattern.test(rows[index])) examples.push(`${file}:${index + 1}`);
              if (examples.length === 3) break;
            }
            if (examples.length === 3) break;
          }
          return { name, reassigned: examples.length > 0, examples };
        })
      ),
      ...(names.length === 0 ? { namesUnknown: true } : {})
    };
  }
  if (/(:|^)S7773$/i.test(item.rule)) {
    const globals = new Set();
    try {
      const rows = (await readFile(join(repo, item.file), "utf8")).split(/\r?\n/);
      for (const issue of item.issues) {
        const line = rows[lineOf(issue) - 1] ?? "";
        for (const global of ["isNaN", "isFinite", "parseInt", "parseFloat", "NaN"])
          if (new RegExp(`\\b${global}\\b`).test(line)) globals.add(global);
      }
    } catch {
      // The source is optional evidence; an empty fact set fails safely in the Scout.
    }
    const replacements = [...globals].map((global) => ({
      global,
      coercesArgument: global === "isNaN" || global === "isFinite",
      sameSemantics: ["parseInt", "parseFloat", "NaN"].includes(global)
    }));
    return replacements.length === 1 ? replacements[0] : { globals: replacements };
  }
  if (/(:|^)S7767$/i.test(item.rule)) return { sameSemantics: false };
  return {};
}

async function fakeToolDelay(ctx) {
  if (!ctx.config.fakeTirion && !ctx.config.fakeSonar) return;
  const delay = Number(ctx.config.fakeStepDelayMs ?? 0);
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
}

export function createScoutTools(ctx, sweepNumber) {
  const candidates = [];
  return [
    // Omega replays completed nodes; cut-off writes re-run through the effects journal's reconciliation.
    tool({
      name: "fetch_issues",
      description: "Fetch baseline issues.",
      inputSchema: {},
      annotations: { readOnly: true },
      execute: async () => {
        await fakeToolDelay(ctx);
        return {
          issues: await ctx.effects.once(`sweep:${sweepNumber}`, () =>
            ctx.sonar.searchIssues(ctx.config.sonarProjectKey)
          )
        };
      }
    }),
    tool({
      name: "prefilter",
      description: "Apply deterministic safety filters.",
      inputSchema: { issues: "array" },
      annotations: { idempotent: true },
      execute: async ({ issues }) => {
        await fakeToolDelay(ctx);
        const result = await ctx.effects.once(`sweep:${sweepNumber}:prefilter`, async () => {
          const known = new Set((await ctx.ledger.all()).map((entry) => entry.slug));
          const selected = [];
          const items = ctx.sonar.groupIntoItems(issues, ctx.config.maxIssuesPerItem);
          for (const item of items) {
            if (known.has(item.slug)) continue;
            const reason = blocked(item, ctx.config.maxEffortMin);
            if (reason) {
              await ctx.ledger.upsert(item.slug, {
                ...item,
                facts: {},
                scoutVerdict: "unsafe",
                status: "skipped",
                reason
              });
              await ctx.log(
                "scout",
                "item.skipped",
                `skipped ${item.slug} (${item.issues.length} issues): ${reason}`,
                { slug: item.slug }
              );
              continue;
            }
            item.ruleName = (await ctx.sonar.ruleInfo(item.rule)).name;
            item.excerpt = await excerpt(ctx.config.targetRepo, item.file, lineOf(item.issues[0]));
            selected.push(item);
          }
          return { candidates: selected.slice(0, 25) };
        });
        candidates.splice(0, candidates.length, ...result.candidates);
        return result;
      }
    }),
    tool({
      name: "facts",
      description: "Compute deterministic candidate facts.",
      inputSchema: { candidates: "array" },
      annotations: { readOnly: true },
      execute: async ({ candidates: selected }) => {
        await fakeToolDelay(ctx);
        candidates.length = 0;
        candidates.push(
          ...(await Promise.all(
            selected.map(async (item) => ({
              ...item,
              facts: await candidateFacts(ctx.config.targetRepo, item)
            }))
          ))
        );
        return {
          candidates,
          scoutInput: Scout.buildInput({
            candidates,
            lessons: await ctx.lessons.recall(candidates.map((item) => item.rule))
          })
        };
      }
    }),
    tool({
      name: "enqueue",
      description: "Persist scout decisions.",
      inputSchema: { text: "string" },
      annotations: { idempotent: true },
      execute: async ({ text }) => {
        await fakeToolDelay(ctx);
        return ctx.effects.once(`sweep:${sweepNumber}:enqueue`, async () => {
          const decisions = Scout.parse(text, candidates.slice(0, 25));
          for (const item of candidates.slice(0, 25)) {
            const decision = decisions.find((entry) => entry.slug === item.slug);
            await ctx.ledger.upsert(item.slug, {
              ...item,
              scoutVerdict: decision.verdict,
              status: "discovered"
            });
            if (["safe", "attempt"].includes(decision.verdict)) {
              const behaviourSensitive = decision.verdict === "attempt";
              await ctx.ledger.setStatus(item.slug, "queued", {
                priority: decision.priority + (decision.verdict === "safe" ? 5 : 0),
                reason: decision.reason,
                ...(behaviourSensitive ? { risk: "behaviour-sensitive" } : {})
              });
              await ctx.log(
                "scout",
                "item.queued",
                `${decision.verdict} ${item.slug} (${item.issues.length} issues): ${decision.reason}`,
                {
                  slug: item.slug,
                  priority: decision.priority,
                  risk: behaviourSensitive ? "behaviour-sensitive" : undefined
                }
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
        });
      }
    })
  ];
}

export async function runScoutSweep(ctx, sweepNumber) {
  const tools = createScoutTools(ctx, sweepNumber);
  const model = ctx.model;
  const workflow = defineWorkflow({
    id: "scout-sweep",
    name: "Scout sweep",
    steps: [
      inputStep(),
      toolStep("fetch_issues", "fetch_issues", { arguments: {} }),
      toolStep("prefilter", "prefilter", { arguments: { issues: "{{nodes.fetch_issues.content.issues}}" } }),
      toolStep("facts", "facts", { arguments: { candidates: "{{nodes.prefilter.content.candidates}}" } }),
      agentStep("scout", Scout.spec(model), { input: "{{nodes.facts.content.scoutInput}}" }),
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
    stepOrder: ["fetch_issues", "prefilter", "facts", "scout", "enqueue"]
  });
}
