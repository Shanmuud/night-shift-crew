import { access, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { agentStep, defineWorkflow, inputStep, outputStep } from "@future-agi/omega-core";
import * as Reporter from "./agents/reporter.mjs";
import { createRuntime } from "./workflows/runner.mjs";
import { readJson, readJsonl } from "./store.mjs";

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const CREW_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function relativePath(from, to, fallback) {
  const path = relative(from, to).split(sep).join("/");
  return path && !isAbsolute(path) && !path.split("/").includes("..") ? path : fallback;
}

function targetPath(config) {
  return relativePath(CREW_ROOT, config.targetRepo, "<target>");
}

function pathPattern(path) {
  return new RegExp(
    [...resolve(path)]
      .map((character) => {
        if (character === "\\" || character === "/") return "[\\\\/]";
        return character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join(""),
    "gi"
  );
}

function redactLogMessage(config, message) {
  const replacements = [
    [config.targetRepo, "<target>"],
    [config.runsDir, "<runs>"],
    [CREW_ROOT, "."],
    [homedir(), "~"]
  ];
  return replacements.reduce(
    (redacted, [path, replacement]) => redacted.replace(pathPattern(path), replacement),
    String(message ?? "")
  );
}

async function patchFile(shiftDir, item) {
  const fallback = join(shiftDir, "ready", `${item.slug}.patch`);
  if (!item.patch) return fallback;
  try {
    await access(item.patch);
    return item.patch;
  } catch {
    return fallback;
  }
}

async function patchPath(config, shiftDir, item) {
  const patch = await patchFile(shiftDir, item);
  const fromCrewRoot = relativePath(CREW_ROOT, patch, "");
  if (fromCrewRoot) return fromCrewRoot;
  const fromRuns = relativePath(config.runsDir, patch, "");
  return fromRuns ? `<runs>/${fromRuns}` : `<runs>/ready/${item.slug}.patch`;
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

const STEP_WORDS = {
  prepare_worktree: "preparing the worktree",
  brief: "writing the brief",
  tirion_fix: "a Tirion edit",
  commit: "the commit",
  verify: "the test run",
  sonar_check: "the SonarQube check",
  review: "the Gatekeeper review",
  decide: "the final decision"
};

function stepWords(step) {
  return STEP_WORDS[step] ?? step;
}

function cutOffStepWords(step) {
  return stepWords(step).replace(/^(?:a|the) /, "");
}

function durationHours(start, end) {
  return ((new Date(end) - new Date(start)) / 3_600_000).toFixed(1).replace(/\.0$/, "");
}

function timeLabel(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
}

function windowLabel(start, end) {
  const startDate = new Date(start);
  const endDate = new Date(end);
  const date = (value) =>
    value.toLocaleDateString(undefined, { month: "short", day: "numeric" }).replace(",", "");
  const hours = durationHours(start, end);
  return `${date(startDate)} ${timeLabel(start)} → ${date(endDate)} ${timeLabel(end)} (${hours} h, unattended)`;
}

function longestGap(log) {
  let largest = 0;
  for (let index = 1; index < log.length; index += 1) {
    largest = Math.max(largest, new Date(log[index].ts) - new Date(log[index - 1].ts));
  }
  return Math.round(largest / 60_000);
}

function idleTimeSentence(log, shift, config) {
  const start = shift.startedAt ?? log[0]?.ts;
  const end = shift.endedAt ?? log.at(-1)?.ts;
  const lastItemWork = log.findLast(
    (entry) =>
      ["tirion.start", "tirion.done", "item.error", "workflow.resume"].includes(entry.event) ||
      (entry.event === "step.start" && Boolean(entry.slug))
  );
  if (!start || !end || !lastItemWork?.ts) return "";

  const idleMinutes = (new Date(end) - new Date(lastItemWork.ts)) / 60_000;
  if (idleMinutes < 15) return "";

  return `Worked for ${durationHours(start, lastItemWork.ts)} h; idle for the last ${durationHours(lastItemWork.ts, end)} h: nothing left that the Scout judged safe to try unattended. The crew kept its heartbeat and rescanned every ${config.rescanMinutes} min.`;
}

function duplicateEffects(effects) {
  const done = effects.filter((entry) => entry.status === "done");
  const counts = new Map();
  for (const entry of done) counts.set(entry.key, (counts.get(entry.key) ?? 0) + 1);
  const duplicates = [...counts.entries()].filter(([, count]) => count > 1);
  return {
    count: duplicates.reduce((total, [, count]) => total + count - 1, 0),
    keys: duplicates.map(([key]) => key)
  };
}

function shortest(values) {
  return [...values]
    .map(String)
    .sort((left, right) => left.length - right.length || left.localeCompare(right))[0];
}

function trimTrailingPunctuation(value) {
  let end = value.length;
  while (end > 0) {
    let start = end - 1;
    if (start > 0 && /[\uD800-\uDBFF]/.test(value[start - 1]) && /[\uDC00-\uDFFF]/.test(value[start])) {
      start -= 1;
    }
    if (!/\p{P}/u.test(value.slice(start, end))) break;
    end = start;
  }
  return value.slice(0, end);
}

function skippedGroups(items) {
  const groups = new Map();
  for (const item of items) {
    const byRule = Boolean(item.ruleName);
    const key = byRule ? `rule:${item.rule}` : `reason:${item.reason ?? "No reason recorded."}`;
    const current = groups.get(key) ?? {
      count: 0,
      name: byRule ? item.ruleName : item.reason,
      rule: item.rule,
      reasons: []
    };
    current.count += 1;
    current.reasons.push(item.reason ?? "No reason recorded.");
    groups.set(key, current);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      example:
        shortest(
          group.reasons.filter(
            (reason) =>
              trimTrailingPunctuation(String(reason).trim()).toLowerCase() !==
              "scout did not return a valid verdict"
          )
        ) ?? "No other reason recorded."
    }))
    .sort((left, right) => String(left.name).localeCompare(String(right.name)));
}

function lineOf(issue) {
  return issue?.textRange?.startLine ?? issue?.line ?? "?";
}

function gatekeeperFirstSentence(item) {
  const rejected = (item.reasons ?? []).find((reason) => String(reason).startsWith("Gatekeeper rejected:"));
  return String(item.gatekeeper?.note ?? rejected?.replace(/^Gatekeeper rejected:\s*/, "") ?? "")
    .split(/(?<=[.!?])\s/)[0]
    .trim();
}

function rejectionKind(item) {
  const reasons = item.reasons ?? [];
  const introduced = Array.isArray(item.sonar?.introduced) ? item.sonar.introduced : [];
  if (reasons.includes("tests failed")) return "tests";
  if (introduced.length || item.sonar?.gateStatus === "ERROR" || item.sonar?.targetGone === false)
    return "sonar";
  if (reasons.includes("Diff exceeded the allowed files, lines, or paths.")) return "guard";
  if (reasons.includes("No change was committed.")) return "no-change";
  if (gatekeeperFirstSentence(item)) return "gatekeeper";
  return "other";
}

function rejectedReason(item) {
  const facts = [];
  const reasons = item.reasons ?? [];
  if (reasons.includes("tests failed")) facts.push("The test suite failed");
  if (reasons.includes("Diff exceeded the allowed files, lines, or paths."))
    facts.push(`the change was bigger than allowed or touched files outside ${item.file}`);
  if (reasons.includes("No change was committed."))
    facts.push("Tirion made no change, so there was nothing to check");
  if (item.sonar?.targetGone === false) facts.push("the Sonar issue was still there after the fix");
  const introduced = Array.isArray(item.sonar?.introduced) ? item.sonar.introduced : [];
  if (introduced.length) {
    const details = introduced
      .map((issue) => `${issue.rule ?? "unknown rule"}, line ${lineOf(issue)}`)
      .join("; ");
    facts.push(`Sonar found ${introduced.length} new ${plural(introduced.length, "issue")} (${details})`);
  }
  if (item.sonar?.gateStatus === "ERROR") facts.push("the quality gate failed");
  if (!facts.length && rejectionKind(item) === "gatekeeper")
    facts.push(
      "Every automatic check passed (tests, Sonar issue gone, gate OK), but the Gatekeeper agent refused it"
    );
  const note = gatekeeperFirstSentence(item) || "No Gatekeeper note recorded.";
  return `${facts.join("; ") || "The recorded checks did not accept the fix"}. Gatekeeper: "${note}"`;
}

function gatekeeperVetoCount(items) {
  return items.filter((item) => rejectionKind(item) === "gatekeeper").length;
}

function rejectionSummary(items) {
  const labels = {
    tests: "by the test suite",
    sonar: "with a new Sonar issue or failed gate",
    guard: "by the change guard",
    "no-change": "where Tirion made no change",
    gatekeeper: "by the Gatekeeper after every automatic check passed",
    other: "for another recorded reason"
  };
  const counts = new Map();
  for (const item of items) {
    const kind = rejectionKind(item);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const parts = [...counts].map(([kind, count]) => `${count} ${labels[kind]}`);
  return `${items.length} refused: ${parts.join(", ")}. Nothing refused was shipped.`;
}

function gatekeeperNote(item) {
  const rejected = (item.reasons ?? []).find((reason) => String(reason).startsWith("Gatekeeper rejected:"));
  return (
    item.gatekeeper?.note ??
    rejected?.replace(/^Gatekeeper rejected:\s*/, "") ??
    "No Gatekeeper note recorded."
  );
}

function restartRedoSentence(duplicateCount, duplicateKeys) {
  if (!duplicateCount) return "Completed steps redone: none (0 duplicate effects).";
  return `Completed steps redone: ${duplicateCount} (duplicate effects: ${duplicateKeys.join(", ")}).`;
}

function localTimestamp(value) {
  const match = String(value).match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return Number.NaN;
  const [, year, month, day, hour, minute, second = "0"] = match;
  return new Date(year, Number(month) - 1, day, hour, minute, second).getTime();
}

async function operatorNotes(runsDir) {
  try {
    return (await readFile(join(runsDir, "operator-notes.md"), "utf8"))
      .split(/\r?\n/)
      .map((line) => ({ line, at: localTimestamp(line) }))
      .filter(({ at }) => Number.isFinite(at));
  } catch {
    return [];
  }
}

async function combinedCheck(shiftDir) {
  try {
    return JSON.parse(await readFile(join(shiftDir, "combined-check.json"), "utf8"));
  } catch {
    return null;
  }
}

async function operatorReviews(shiftDir) {
  try {
    const reviews = JSON.parse(await readFile(join(shiftDir, "operator-review.json"), "utf8"));
    if (!reviews || Array.isArray(reviews) || typeof reviews !== "object") return {};
    return Object.fromEntries(
      Object.entries(reviews).filter(
        ([, review]) =>
          review &&
          !Array.isArray(review) &&
          typeof review === "object" &&
          typeof review.verdict === "string" &&
          typeof review.note === "string"
      )
    );
  } catch {
    return {};
  }
}

function operatorCheckLine(check) {
  const counts = [
    check?.patchesApplied,
    check?.patchesTotal,
    check?.tests?.tests,
    check?.tests?.assertions,
    check?.tests?.failed,
    check?.sonar?.removed,
    check?.sonar?.added
  ];
  if (
    typeof check?.by !== "string" ||
    typeof check?.checkedAt !== "string" ||
    !counts.every((count) => Number.isFinite(count) && count >= 0)
  ) {
    return "";
  }
  const format = (count) => Number(count).toLocaleString();
  const patches =
    check.patchesApplied === check.patchesTotal
      ? `all ${format(check.patchesTotal)} patches applied together`
      : `${format(check.patchesApplied)} of ${format(check.patchesTotal)} patches applied together`;
  const tests =
    check.tests.failed === 0
      ? `${format(check.tests.tests)} tests pass (${format(check.tests.assertions)} assertions)`
      : `${format(check.tests.tests)} tests, ${format(check.tests.assertions)} assertions, ${format(check.tests.failed)} failed`;
  return [
    `Operator check after the shift: ${patches} — ${tests};`,
    `${format(check.sonar.removed)} Sonar issues removed, ${format(check.sonar.added)} added.`
  ].join(" ");
}

function deliberateRestart(restart, notes) {
  const killedAt = new Date(restart.at).getTime();
  return notes.some(
    ({ line, at }) =>
      /chaos test|pull-the-plug|hard-killed/i.test(line) && at <= killedAt && killedAt - at <= 3 * 60_000
  );
}

function recoveredErrors(log, items) {
  const statuses = new Map(items.map((item) => [item.slug, item.status]));
  return log.flatMap((entry) => {
    if (entry.event !== "item.error") return [];
    const message = String(entry.message ?? "");
    const stepMarker = " failed at step ";
    const stepStart = message.indexOf(stepMarker);
    if (stepStart < 0) return [];
    const afterStepToken = message.slice(stepStart + stepMarker.length);
    const stepNameStart = afterStepToken.indexOf(" ");
    if (stepNameStart < 0) return [];
    const stepAndError = afterStepToken.slice(stepNameStart + 1);
    const errorStart = stepAndError.indexOf(": ");
    if (errorStart < 0) return [];
    const step = stepAndError.slice(0, errorStart);
    const error = stepAndError.slice(errorStart + 2);
    const slug = entry.slug;
    const status = statuses.get(slug);
    return status && status !== "failed" ? [{ slug, step, error, status }] : [];
  });
}

function restartFacts(log, shift, duplicateEffects, notes) {
  const resumes = log
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.event === "shift.resume");
  if (resumes.length) {
    return resumes.map(({ entry, index }) => {
      const previous = log[index - 1] ?? {};
      const gap = Math.max(0, Math.round((new Date(entry.ts) - new Date(previous.ts)) / 1000));
      const restart = {
        at: previous.ts ?? entry.ts,
        slug: entry.slug ?? "the active item",
        step: entry.step ?? "the current step",
        gap,
        duplicateCount: duplicateEffects.count,
        duplicateKeys: duplicateEffects.keys
      };
      return { ...restart, deliberate: deliberateRestart(restart, notes) };
    });
  }
  return (shift.restarts ?? []).map((restart) => {
    const facts = {
      at: restart.at ?? restart.resumedAt,
      slug: restart.slug ?? "the active item",
      step: restart.step ?? "the current step",
      gap:
        restart.at && restart.resumedAt
          ? Math.round((new Date(restart.resumedAt) - new Date(restart.at)) / 1000)
          : 0,
      duplicateCount: duplicateEffects.count,
      duplicateKeys: duplicateEffects.keys
    };
    return { ...facts, deliberate: deliberateRestart(facts, notes) };
  });
}

async function patchPreview(shiftDir, item) {
  try {
    const lines = (await readFile(await patchFile(shiftDir, item), "utf8")).split(/\r?\n/);
    const diffStart = lines.findIndex((line) => line.startsWith("diff --git"));
    if (diffStart === -1) return "Patch unavailable.";
    return lines.slice(diffStart, diffStart + 40).join("\n");
  } catch {
    return "Patch unavailable.";
  }
}

async function targetDetails(config) {
  const packageFile = join(config.targetRepo, "package.json");
  const targetPackage = await readJson(packageFile, {});
  return {
    name: targetPackage.name || basename(config.targetRepo),
    version: targetPackage.version ?? "",
    repo: targetPath(config)
  };
}

async function factsFor(config, shiftDir) {
  const [log, ledgerObject, shift, effects, target, notes, combined, reviews] = await Promise.all([
    readJsonl(join(shiftDir, "log.jsonl")),
    readJson(join(shiftDir, "ledger.json"), {}),
    readJson(join(shiftDir, "shift.json"), {}),
    readJsonl(join(shiftDir, "effects.jsonl")),
    targetDetails(config),
    operatorNotes(config.runsDir),
    combinedCheck(shiftDir),
    operatorReviews(shiftDir)
  ]);
  const items = Object.values(ledgerObject);
  const ready = items.filter((item) => item.status === "ready");
  const rejected = items.filter((item) => item.status === "rejected");
  const failed = items.filter((item) => item.status === "failed");
  const skipped = items.filter((item) => item.status === "skipped");
  const tirionRuns = log.filter((entry) => entry.event === "tirion.done");
  const tirionCost = tirionRuns.reduce((total, entry) => total + Number(entry.costUsd ?? 0), 0);
  const duplicates = duplicateEffects(effects);
  const restarts = restartFacts(log, shift, duplicates, notes);
  const sonarScanned = items.filter((item) => item.sonar?.gateStatus);
  return {
    log,
    shift,
    target,
    items,
    ready,
    rejected,
    failed,
    recoveredErrors: recoveredErrors(log, items),
    skippedGroups: skippedGroups(skipped),
    tirionRuns: tirionRuns.length,
    tirionCost,
    duplicateCount: duplicates.count,
    restarts,
    sonarScanned,
    longestGap: longestGap(log),
    idleTime: idleTimeSentence(log, shift, config),
    invalidScout: items.filter((item) =>
      /Scout (did not return|output was not valid)/.test(item.reason ?? "")
    ),
    operatorCheck: operatorCheckLine(combined),
    operatorReviews: reviews
  };
}

function reporterFacts(facts) {
  return {
    "fixes ready": facts.ready.length,
    "issues cleared": facts.ready.reduce((total, item) => total + (item.issues?.length ?? 0), 0),
    "refused by the gate": facts.rejected.length,
    restarts: facts.restarts.map(({ step, gap, duplicateCount, duplicateKeys, deliberate }) => {
      const description = stepWords(step);
      return `${deliberate ? "Operator's deliberate pull-the-plug test: killed" : "Crashed"} during ${description}, back ${gap} seconds later; the cut-off ${cutOffStepWords(step)} ran again from its start. ${restartRedoSentence(duplicateCount, duplicateKeys)}`;
    }),
    "refusal summary": rejectionSummary(facts.rejected),
    "Gatekeeper vetoes after automatic checks": gatekeeperVetoCount(facts.rejected) || undefined,
    "idle time": facts.idleTime || undefined,
    "first human action": facts.ready.some((item) => item.risk === "behaviour-sensitive")
      ? "Review the behaviour-sensitive fixes first."
      : undefined,
    failures: facts.failed.map((item) => item.error ?? "Unknown failure."),
    "transient errors recovered": facts.recoveredErrors.length,
    "Tirion cost": `$${facts.tirionCost.toFixed(2)}`,
    "Tirion runs": facts.tirionRuns
  };
}

async function narrative(model, facts) {
  const reporter = Reporter.spec(model);
  const workflow = defineWorkflow({
    id: "morning-report",
    name: "Morning report",
    steps: [
      inputStep(),
      agentStep("report", reporter, { input: "{{input}}" }),
      outputStep("final", { inputFrom: "nodes.report.content" })
    ]
  }).workflow;
  const { runtime } = createRuntime({ model, agents: [reporter], tools: [] });
  const { AgentWorkflowRunner } = await import("@future-agi/omega-core");
  const result = await new AgentWorkflowRunner({ runtime, agents: [reporter] }).run(workflow, {
    input: Reporter.buildInput(reporterFacts(facts))
  });
  const content = result.output?.content ?? result.output;
  return typeof content === "string" && content.trim() ? content.trim() : "";
}

function fallbackNarrative(facts) {
  const sensitive = facts.ready.filter((item) => item.risk === "behaviour-sensitive").length;
  const automaticPasses = gatekeeperVetoCount(facts.rejected);
  const restart = facts.restarts[0];
  const readySentence = sensitive
    ? `${facts.ready.length} fixes are ready; read the ${sensitive} marked ⚠ first.`
    : `${facts.ready.length} fixes are ready.`;
  const refusalSentence = facts.rejected.length
    ? `The gate refused ${facts.rejected.length}${automaticPasses ? `, including ${automaticPasses} Gatekeeper ${plural(automaticPasses, "veto", "vetoes")} after every automatic check passed` : ""}.`
    : "";
  const restartLabel = facts.restarts.length === 1 ? "one restart" : `${facts.restarts.length} restarts`;
  const restartEvent = restart?.deliberate
    ? facts.restarts.length === 1
      ? "was the deliberate pull-the-plug test"
      : "included deliberate pull-the-plug tests"
    : facts.restarts.length === 1
      ? "was a crash"
      : "were crashes";
  const restartSentence = restart
    ? `The ${restartLabel} ${restartEvent}: back in ${restart.gap} s, ${restart.duplicateCount ? `${restart.duplicateCount} finished ${plural(restart.duplicateCount, "step")} redone` : "no finished work redone"}.`
    : "";
  const failureSentence = facts.failed.length
    ? `${facts.failed.length} ${plural(facts.failed.length, "crash")} stopped work.`
    : "";
  return [readySentence, refusalSentence, restartSentence || failureSentence].filter(Boolean).join(" ");
}

export function narrativeSentences(text) {
  const trimmed = String(text).trim();
  const sentences = [];
  let start;

  let index = 0;
  while (index < trimmed.length) {
    const character = trimmed[index];
    if (character !== "." && character !== "!" && character !== "?") {
      start ??= index;
      index += 1;
      continue;
    }

    let end = index + 1;
    while (end < trimmed.length && ".!?".includes(trimmed[end])) end += 1;
    if (start !== undefined && (end === trimmed.length || /\s/u.test(trimmed[end]))) {
      sentences.push(trimmed.slice(start, end));
    }
    start = undefined;
    index = end;
  }

  if (start !== undefined) sentences.push(trimmed.slice(start));
  return sentences;
}

function wordCount(text) {
  return text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function validNarrative(text) {
  const sentences = narrativeSentences(text);
  return (
    wordCount(text) <= 70 &&
    sentences.length >= 2 &&
    sentences.length <= 3 &&
    sentences.every((sentence) => wordCount(sentence) <= 30) &&
    !/\b[a-z]+[A-Z]\w*\b/.test(text)
  );
}

function readyBranch(item) {
  return `ready/${item.slug}`;
}

function diffCommand(facts, item) {
  return `git -C ${facts.target.repo} diff ${facts.targetBase}...${readyBranch(item)}`;
}

function baseMovedLine(item, prefix = "") {
  return item.baseMoved ? `${prefix}base moved since this was verified: rebase and re-run tests` : "";
}

function readyLine(facts, item) {
  return [
    `- [ ] ${item.file}: ${item.ruleName ?? item.rule} ⚠`,
    `  \`${diffCommand(facts, item)}\``,
    `  Patch: ${item.reportPatchPath}`,
    baseMovedLine(item, "  ")
  ]
    .filter(Boolean)
    .join("\n");
}

function reviewCommands(facts) {
  return [
    `git -C ${facts.target.repo} branch --list "ready/*"`,
    `git -C ${facts.target.repo} diff --stat ${facts.targetBase}...ready/<slug>`
  ];
}

function testsPassed(item) {
  return item.tests?.passed === true || item.gatekeeper?.testsPassed === true;
}

function readyRuleLine(group) {
  const allVerified = group.items.every(
    (item) => item.sonar?.targetGone === true && item.sonar?.gateStatus === "OK"
  );
  const verified = group.items.filter(
    (item) => item.sonar?.targetGone === true && item.sonar?.gateStatus === "OK"
  ).length;
  const result = allVerified
    ? `tests passed, Sonar issue gone and gate OK for all ${group.items.length}`
    : `${verified} of ${group.items.length} have the Sonar issue gone and gate OK`;
  const baseMoved = group.items.some((item) => item.baseMoved);
  return `- ${group.name} (${group.key}): ${group.items.length} fixes; ${result}.${baseMoved ? " Base moved since this was verified: rebase and re-run tests." : ""}`;
}

function restartLine(restart) {
  const step = stepWords(restart.step);
  const detail = `Killed at ${timeLabel(restart.at)} during ${step} of ${restart.slug}. Back in ${restart.gap} s and resumed at that step; the cut-off ${cutOffStepWords(restart.step)} ran again from its start. ${restartRedoSentence(restart.duplicateCount, restart.duplicateKeys)}`;
  return `- ${restart.deliberate ? "Deliberate pull-the-plug test (see operator notes): " : ""}${detail}`;
}

function recoveredErrorLine(error) {
  const detail = `Recovered: ${error.slug} hit a transient error at ${stepWords(error.step)} ("${error.error}");`;
  return `- ${detail} the shift retried it (final status: ${error.status}).`;
}

function readyFixesMarkdown(facts) {
  const commands = reviewCommands(facts);
  return [
    "# Ready fixes",
    "",
    "Review ready branches:",
    `- \`${commands[0]}\``,
    `- \`${commands[1]}\``,
    "",
    ...facts.ready.map((item) =>
      [
        `## ${item.file}`,
        `- Rule: ${item.ruleName ?? item.rule} (${item.rule ?? "unknown rule"})`,
        `- Branch: ${readyBranch(item)}`,
        `- Diff: \`${diffCommand(facts, item)}\``,
        `- Patch: ${item.reportPatchPath}`,
        ...(item.baseMoved ? ["- base moved since this was verified: rebase and re-run tests"] : []),
        `- Gatekeeper note: ${gatekeeperNote(item)}`,
        ""
      ].join("\n")
    )
  ].join("\n");
}

function htmlText(line) {
  return escapeHtml(String(line).replace(/^- /, ""));
}

function htmlWithCodeSpans(value) {
  const text = String(value ?? "");
  let html = "";
  let end = 0;
  for (const match of text.matchAll(/`([^`]*)`/g)) {
    html += escapeHtml(text.slice(end, match.index));
    html += `<code>${escapeHtml(match[1])}</code>`;
    end = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(end));
}

function restartHtmlLine(restart) {
  const sentence = restartRedoSentence(restart.duplicateCount, restart.duplicateKeys);
  const line = restartLine(restart).replace(/^- /, "");
  if (!restart.duplicateCount) return `<p>${htmlText(line)}</p>`;
  return `<p>${htmlText(line.slice(0, -sentence.length))}<span class="bad">${escapeHtml(sentence)}</span></p>`;
}

function skippedLine(group) {
  return `- ${group.name} (${group.rule ?? "no rule"}): ${group.count} skipped. e.g. "${group.example}"`;
}

function operatorReview(facts, item) {
  return facts.operatorReviews[item.slug];
}

function operatorReviewLine(review) {
  return `Operator review after the shift: ${review.verdict} veto — ${review.note}`;
}

function overCautiousSummary(facts) {
  const vetoes = facts.rejected.filter((item) => rejectionKind(item) === "gatekeeper");
  const reviewed = vetoes.filter((item) => operatorReview(facts, item));
  if (!reviewed.length) return "";
  const overCautious = reviewed.filter(
    (item) => operatorReview(facts, item).verdict === "over-cautious"
  ).length;
  const count = vetoes.length;
  if (overCautious !== count) {
    return `${overCautious} of ${count} Gatekeeper-only vetoes were over-cautious after review.`;
  }
  if (count === 1) {
    return [
      "Checked after the shift: the Gatekeeper-only veto was over-cautious;",
      "the change was behaviour-identical. Cost: 1 good fix held back for a human."
    ].join(" ");
  }
  const quantity = count === 2 ? "both" : `all ${count}`;
  return [
    `Checked after the shift: ${quantity} Gatekeeper-only vetoes were over-cautious;`,
    `the changes were behaviour-identical. Cost: ${count} good fixes held back for a human.`
  ].join(" ");
}

function bestCatches(facts) {
  const items = facts.rejected.filter((item) => operatorReview(facts, item)?.verdict !== "over-cautious");
  const hard = items.filter(
    (item) =>
      item.sonar?.introduced?.length ||
      item.sonar?.gateStatus === "ERROR" ||
      item.reasons?.includes("tests failed")
  );
  const gatekeeper = items.filter((item) => rejectionKind(item) === "gatekeeper");
  const catchLine = (item, detail) => {
    const quote = gatekeeperFirstSentence(item) || shortest(item.reasons ?? []) || "No note recorded.";
    return `${item.file}: ${detail} “${quote}”`;
  };
  return [...hard, ...gatekeeper]
    .map((item) => {
      if (rejectionKind(item) === "gatekeeper") {
        return catchLine(item, "Gatekeeper veto after every automatic check passed —");
      }
      const introduced = item.sonar?.introduced ?? [];
      const details = introduced
        .map((issue) => `${issue.rule ?? "unknown rule"}, line ${lineOf(issue)}`)
        .join("; ");
      const finding = introduced.length
        ? `Sonar found ${introduced.length} new ${plural(introduced.length, "issue")} (${details})${item.sonar?.gateStatus === "ERROR" ? "; gate ERROR" : ""}.`
        : item.sonar?.gateStatus === "ERROR"
          ? "Sonar gate ERROR."
          : "The test suite failed.";
      return catchLine(item, finding);
    })
    .filter(Boolean)
    .slice(0, 2);
}

function markdownReport(facts, narrativeText) {
  const start = facts.shift.startedAt ?? facts.log[0]?.ts ?? new Date().toISOString();
  const end = facts.shift.endedAt ?? facts.log.at(-1)?.ts ?? start;
  const issuesCleared = facts.ready.reduce((total, item) => total + (item.issues?.length ?? 0), 0);
  const gateOk = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "OK").length;
  const gateError = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "ERROR").length;
  const title = `${facts.target.name}${facts.target.version ? ` ${facts.target.version}` : ""}`;
  const headline = [
    `${facts.ready.length} ${plural(facts.ready.length, "fix", "fixes")} ready`,
    `${issuesCleared} Sonar ${plural(issuesCleared, "issue")} cleared`,
    `${facts.rejected.length} ${plural(facts.rejected.length, "refusal")} by the gate`,
    `${facts.failed.length} ${plural(facts.failed.length, "failure")}`,
    ...(facts.recoveredErrors.length
      ? [
          `${facts.recoveredErrors.length} transient ${plural(facts.recoveredErrors.length, "error")} recovered`
        ]
      : []),
    `${facts.restarts.length} restart${facts.restarts.length === 1 ? "" : "s"}`,
    `$${facts.tirionCost.toFixed(2)} Tirion`,
    "nothing merged"
  ].join(" · ");
  const timing = [
    `$${facts.tirionCost.toFixed(2)} across ${facts.tirionRuns} Tirion ${plural(facts.tirionRuns, "run")}`,
    `runtime ${durationHours(start, end)} h`,
    `${facts.log.filter((entry) => entry.event === "heartbeat").length} heartbeats`,
    `longest log gap ${facts.longestGap} minutes`
  ].join("; ");
  return (
    [
      `# Night Shift: ${title}`,
      windowLabel(start, end),
      "",
      `Good morning. While you slept, the crew worked through ${facts.target.name} for ${durationHours(start, end)} h.`,
      "",
      `**${headline}**`,
      ...(facts.operatorCheck ? ["", facts.operatorCheck] : []),
      ...(bestCatches(facts).length
        ? ["", "## Best catch of the night", ...bestCatches(facts).map((line) => `- ${line}`)]
        : []),
      "",
      "## Needs you",
      facts.ready.length
        ? `Review ${facts.ready.length} ready fixes (${issuesCleared} Sonar issues). Nothing is merged; you decide.`
        : "Nothing needs your attention.",
      ...(facts.ready.some((item) => item.risk === "behaviour-sensitive")
        ? [
            `Read these first (${facts.ready.filter((item) => item.risk === "behaviour-sensitive").length} behaviour-sensitive, marked ⚠):`,
            ...facts.ready
              .filter((item) => item.risk === "behaviour-sensitive")
              .map((item) => readyLine(facts, item))
          ]
        : []),
      ...(facts.ready.some((item) => item.risk !== "behaviour-sensitive")
        ? [
            "The rest are mechanical:",
            ...readyGroups(facts.ready.filter((item) => item.risk !== "behaviour-sensitive")).map(
              readyRuleLine
            )
          ]
        : []),
      ...(facts.ready.length ? reviewCommands(facts).map((command) => `\`${command}\``) : []),
      facts.ready.length ? `[all ${facts.ready.length} fixes](ready-fixes.md)` : "",
      ...facts.invalidScout.map((item) => `- Scout returned no valid verdict for **${item.slug}**.`),
      "",
      "## Rejected by the gate",
      facts.rejected.length ? rejectionSummary(facts.rejected) : "- None.",
      ...(overCautiousSummary(facts) ? [overCautiousSummary(facts)] : []),
      ...(facts.rejected.length
        ? facts.rejected.map((item) => {
            const review = operatorReview(facts, item);
            return `- **${item.slug}**: ${rejectedReason(item)}${review ? ` ${operatorReviewLine(review)}` : ""}`;
          })
        : []),
      "",
      "## Failures and restarts",
      ...facts.failed.map((item) => `- **${item.slug}**: ${item.error ?? "Unknown failure."}`),
      ...facts.recoveredErrors.map(recoveredErrorLine),
      ...facts.restarts.map(restartLine),
      !facts.failed.length && !facts.recoveredErrors.length && !facts.restarts.length
        ? "No crashes, no restarts."
        : "",
      "",
      "## Skipped",
      facts.skippedGroups.length ? facts.skippedGroups.map(skippedLine).join("\n") : "- None.",
      "",
      "## Quality gate",
      `${facts.sonarScanned.length} ${plural(facts.sonarScanned.length, "fix", "fixes")} scanned by SonarQube: ${gateOk} gate OK, ${gateError} gate ERROR`,
      ...facts.sonarScanned
        .filter((item) => item.sonar.gateStatus === "ERROR")
        .map((item) => `- **${item.slug}**: gate ERROR`),
      "",
      "## Cost and time",
      `- ${timing}.`,
      ...(facts.idleTime ? [`- ${facts.idleTime}`] : []),
      "",
      "## Reporter's note",
      narrativeText
    ]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n") + "\n"
  );
}

function timeline(facts) {
  return facts.log
    .filter((entry) =>
      /sweep|item|shift\.(resume|start|end|stop)|supervisor\.|tirion\.done/.test(entry.event)
    )
    .map(
      (entry) =>
        `<li><time>${escapeHtml(entry.ts)}</time> ${escapeHtml(redactLogMessage(facts.config, entry.message))}</li>`
    )
    .join("");
}

function readyGroups(items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.rule ?? item.ruleName ?? "Unknown rule";
    const group = groups.get(key) ?? { key, name: item.ruleName ?? item.rule ?? "Unknown rule", items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}

async function readyChecklist(facts) {
  const sensitive = facts.ready.filter((item) => item.risk === "behaviour-sensitive");
  const mechanical = readyGroups(facts.ready.filter((item) => item.risk !== "behaviour-sensitive"));
  const row = async (item, open = false) => {
    const preview = await patchPreview(facts.shiftDir, item);
    const file = escapeHtml(item.file).replaceAll("/", "/<wbr>");
    const sensitive = item.risk === "behaviour-sensitive";
    const label = sensitive
      ? '<span class="risk">behaviour-sensitive</span>'
      : ` — ${escapeHtml(item.ruleName ?? item.rule)}`;
    const baseMoved = baseMovedLine(item);
    return `<details class="ready-row"${open ? " open" : ""}><summary><input type="checkbox" aria-label="Review ${escapeHtml(item.file)}"> <code class="ready-file">${file}</code>${label}</summary><div class="ready-detail">${sensitive ? `<p class="ready-rule">${escapeHtml(item.ruleName ?? item.rule)}</p>` : ""}<p><code>${escapeHtml(diffCommand(facts, item))}</code></p><p>Patch: ${escapeHtml(item.reportPatchPath)}</p>${baseMoved ? `<p>${escapeHtml(baseMoved)}</p>` : ""}<details class="patch-preview"><summary>Gatekeeper's note and patch</summary><p>Gatekeeper's note: ${escapeHtml(gatekeeperNote(item))}</p><pre>${escapeHtml(preview)}</pre></details></div></details>`;
  };
  const sensitiveRows = await Promise.all(sensitive.map((item, index) => row(item, index < 3)));
  const mechanicalGroups = await Promise.all(
    mechanical.map(async (group) => {
      const rows = await Promise.all(group.items.map((item) => row(item)));
      return `<details class="rule-group"><summary>${htmlText(readyRuleLine(group))}</summary>${rows.join("")}</details>`;
    })
  );
  return `${sensitiveRows.join("")}${mechanicalGroups.join("")}`;
}

function card(title, content, className = "") {
  return `<section class="card ${className}"><h2>${escapeHtml(title)}</h2>${content}</section>`;
}

async function htmlReport(facts, narrativeText) {
  const start = facts.shift.startedAt ?? facts.log[0]?.ts ?? new Date().toISOString();
  const end = facts.shift.endedAt ?? facts.log.at(-1)?.ts ?? start;
  const issuesCleared = facts.ready.reduce((total, item) => total + (item.issues?.length ?? 0), 0);
  const gateOk = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "OK").length;
  const gateError = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "ERROR").length;
  const checklist = await readyChecklist(facts);
  const commands = reviewCommands(facts);
  const catches = bestCatches(facts);
  const needs = [
    facts.ready.length
      ? `<p>Review ${facts.ready.length} ready fixes (${issuesCleared} Sonar issues). Nothing is merged; you decide.</p>`
      : "<p>Nothing needs your attention.</p>",
    checklist,
    facts.ready.length
      ? `<p><code>${escapeHtml(commands[0])}</code></p><p><code>${escapeHtml(commands[1])}</code></p><p><a href="ready-fixes.md">all ${facts.ready.length} fixes</a></p>`
      : "",
    ...facts.invalidScout.map(
      (item) => `<p>Scout returned no valid verdict for ${escapeHtml(item.slug)}.</p>`
    )
  ].join("");
  const rejectionReviewSummary = overCautiousSummary(facts);
  const rejected = facts.rejected.length
    ? `<p>${escapeHtml(rejectionSummary(facts.rejected))}</p>${rejectionReviewSummary ? `<p>${escapeHtml(rejectionReviewSummary)}</p>` : ""}${facts.rejected
        .map((item) => {
          const reason = rejectedReason(item).replace(/ Gatekeeper: ".*"$/, "");
          const note = gatekeeperNote(item);
          const review = operatorReview(facts, item);
          const reviewHtml = review ? `<p>${escapeHtml(operatorReviewLine(review))}</p>` : "";
          return `<details class="compact-line"><summary><code>${escapeHtml(item.file)}</code> — ${escapeHtml(reason)}</summary><p>Gatekeeper's quote: ${escapeHtml(note)}</p>${reviewHtml}</details>`;
        })
        .join("")}`
    : "<p>None.</p>";
  const restartLines = [...facts.restarts.map(restartLine)];
  const failureLines = facts.failed.map((item) => `${item.slug}: ${item.error ?? "Unknown failure."}`);
  const recoveredLines = facts.recoveredErrors.map(recoveredErrorLine);
  const restarts = [...failureLines, ...recoveredLines, ...restartLines];
  const skipped = facts.skippedGroups.map(skippedLine);
  const gateErrors = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "ERROR");
  const title = `${facts.target.name}${facts.target.version ? ` ${facts.target.version}` : ""}`;
  const css = [
    ":root{color-scheme:dark;--bg:#101525;--card:#1d2740;--ink:#e9edf7;--muted:#aab5d1;--green:#75d69b;--amber:#ffc857;--red:#ff7b7b}*{box-sizing:border-box}",
    "body{margin:0;background:var(--bg);color:var(--ink);font:15px system-ui,sans-serif;line-height:1.35}header{padding:1.2rem max(1rem,calc((100% - 900px)/2));background:#172244}main{max-width:900px;margin:auto;padding:.7rem 1rem}h1{margin:0;font-size:1.5rem}h2{font-size:1.1rem;margin:0 0 .45rem}h3{font-size:.9rem;margin:.5rem 0}p{margin:.35rem 0}.greeting{margin:.35rem 0 .7rem}.tiles{display:flex;gap:.45rem;flex-wrap:wrap}.tile,.card,.reporter-note{background:var(--card);border-radius:.45rem;padding:.65rem}.tile{min-width:92px;flex:1}.tile b{display:block;font-size:1.45rem}.badge,.risk{display:inline-block;border-radius:99px;padding:.08rem .38rem;font-size:.78rem}.badge{background:#33415f}.risk{margin-left:.45rem;background:#624d17;color:#fff0bf}.green{color:var(--green)}.amber{color:var(--amber)}.bad{color:var(--red)}code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}.ready-file{word-break:normal;overflow-wrap:anywhere}.ready-rule{color:var(--muted);font-size:.85rem}pre{overflow:auto;white-space:pre-wrap;background:var(--bg);padding:.55rem;border-radius:.3rem}.reporter-note{margin:.7rem 0;font-style:italic;border-left:.25rem solid var(--green)}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.7rem}.card{margin:.7rem 0}.refused{border-top:.25rem solid var(--red)}.restarts{border-top:.25rem solid var(--amber)}.compact-line,.ready-row{display:block;border-top:1px solid #53607c;padding:.35rem 0}.compact-line summary,.ready-row summary{cursor:pointer}.ready-row summary{display:flex;align-items:center;gap:.35rem}.ready-row input{margin:0}.ready-detail{padding:.2rem .2rem 0 1.45rem}.rule-group{margin:.45rem 0}.rule-group h3 small{color:var(--muted)}time{color:var(--muted)}@media(max-width:500px){header{padding:1rem}.pair{grid-template-columns:1fr}}@media print{body{background:#fff;color:#111}header,.tile,.card,.reporter-note,pre{background:#f4f5f7;color:#111}details>*{display:block!important}details>summary{display:list-item!important}}@media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f4f5f7;--card:#fff;--ink:#172033;--muted:#526079}}"
  ].join("");
  const gateSummary = `${facts.sonarScanned.length} ${plural(facts.sonarScanned.length, "fix", "fixes")} scanned by SonarQube: ${gateOk} gate OK, ${gateError} gate ERROR`;
  const failures = restarts.length
    ? [
        ...failureLines.map((line) => `<p>${escapeHtml(line)}</p>`),
        ...recoveredLines.map((line) => `<p>${htmlText(line)}</p>`),
        ...facts.restarts.map(restartHtmlLine)
      ].join("")
    : '<p class="calm">No crashes, no restarts.</p>';
  const skippedHtml = skipped.length
    ? skipped.map((line) => `<p>${htmlText(line)}</p>`).join("")
    : "<p>None.</p>";
  const quality = `<p>${escapeHtml(gateSummary)}</p>${gateErrors.map((item) => `<p class="bad">${escapeHtml(item.slug)}: gate ERROR</p>`).join("")}`;
  const cost = `$${facts.tirionCost.toFixed(2)} across ${facts.tirionRuns} Tirion ${plural(facts.tirionRuns, "run")}; ${facts.log.filter((entry) => entry.event === "heartbeat").length} heartbeats; longest log gap ${facts.longestGap} minutes.`;
  const restartTitle = `Failures and restarts (${restarts.length})`;
  return [
    '<!doctype html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)} — Night Shift report</title><style>${css}</style>`,
    `<header><h1>Night Shift: ${escapeHtml(title)}</h1><p>${escapeHtml(windowLabel(start, end))}</p><p class="greeting">Good morning. While you slept, the crew worked through ${escapeHtml(facts.target.name)} for ${escapeHtml(durationHours(start, end))} h.</p>`,
    `<div class="tiles"><div class="tile green"><b>${facts.ready.length}</b>${plural(facts.ready.length, "fix", "fixes")} ready</div><div class="tile"><b>${issuesCleared}</b>Sonar ${plural(issuesCleared, "issue")} cleared</div><div class="tile bad"><b>${facts.rejected.length}</b>${plural(facts.rejected.length, "refusal")} by the gate</div>${facts.recoveredErrors.length ? `<div class="tile amber"><b>${facts.recoveredErrors.length}</b>transient ${plural(facts.recoveredErrors.length, "error")} recovered</div>` : ""}<div class="tile amber"><b>${facts.restarts.length}</b>${plural(facts.restarts.length, "restart")}</div><div class="tile"><b>$${facts.tirionCost.toFixed(2)}</b>Tirion</div></div><span class="badge">nothing merged: you decide</span>${facts.operatorCheck ? `<p>${escapeHtml(facts.operatorCheck)}</p>` : ""}</header><main>`,
    ...(catches.length
      ? [
          card(
            "Best catch of the night",
            catches.map((line) => `<p>${htmlWithCodeSpans(line)}</p>`).join(""),
            "refused"
          )
        ]
      : []),
    `<blockquote class="reporter-note"><b>Reporter's note</b> — ${escapeHtml(narrativeText)}</blockquote>`,
    `<div class="pair">${card(`Refused by the gate (${facts.rejected.length})`, `${rejected}<p>Nothing rejected was shipped.</p>`, "refused")}${card(restartTitle, failures, "restarts")}</div>`,
    card(`Needs you (${facts.ready.length})`, needs),
    card("Skipped", skippedHtml),
    card("Quality gate", quality),
    card(
      "Cost and time",
      `<p>${escapeHtml(cost)}</p>${facts.idleTime ? `<p>${escapeHtml(facts.idleTime)}</p>` : ""}`
    ),
    `<details class="card"><summary>Timeline</summary><ol>${timeline(facts)}</ol></details></main></html>`
  ].join("");
}

export async function writeMorningReport({ config, shiftId, model }) {
  const shiftDir = join(config.runsDir, shiftId);
  const facts = await factsFor(config, shiftDir);
  facts.config = config;
  facts.shiftDir = shiftDir;
  facts.targetBase = config.targetBase;
  await Promise.all(
    facts.ready.map(async (item) => {
      item.reportPatchPath = await patchPath(config, shiftDir, item);
    })
  );
  let narrativeText;
  try {
    narrativeText = await narrative(model, facts);
  } catch {
    narrativeText = "";
  }
  if (!narrativeText || !validNarrative(narrativeText)) narrativeText = fallbackNarrative(facts);
  const markdown = markdownReport(facts, narrativeText);
  const html = await htmlReport(facts, narrativeText);
  const markdownFile = join(shiftDir, "morning-report.md");
  const htmlFile = join(shiftDir, "morning-report.html");
  await writeFile(markdownFile, markdown, "utf8");
  await writeFile(join(shiftDir, "ready-fixes.md"), readyFixesMarkdown(facts), "utf8");
  await writeFile(htmlFile, html, "utf8");
  const latestHtml = html.replace(
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta name="viewport" content="width=device-width, initial-scale=1"><base href="${escapeHtml(`${shiftId}/`)}">`
  );
  await writeFile(join(config.runsDir, "latest-report.html"), latestHtml, "utf8");
  return { markdownFile, htmlFile, facts };
}
