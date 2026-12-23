import { copyFile, readFile, writeFile } from "node:fs/promises";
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

function patchPath(config, item) {
  const patch = item.patch ?? "";
  const fromCrewRoot = relativePath(CREW_ROOT, patch, "");
  if (fromCrewRoot) return fromCrewRoot;
  const fromRuns = relativePath(config.runsDir, patch, "");
  return fromRuns ? `<runs>/${fromRuns}` : `<runs>/ready/${item.slug}.patch`;
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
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

function rejectedReason(item) {
  const reasons = item.reasons ?? [];
  const facts = [];
  if (reasons.includes("tests failed")) facts.push("the test suite failed");
  if (reasons.includes("Diff exceeded the allowed files, lines, or paths.")) {
    facts.push(`the change was bigger than allowed or touched files outside ${item.file}`);
  }
  if (item.sonar?.targetGone === false) facts.push("the Sonar issue was still there after the fix");
  const introduced = Array.isArray(item.sonar?.introduced) ? item.sonar.introduced : [];
  if (introduced.length) {
    const first = introduced[0];
    facts.push(
      `Sonar found ${introduced.length} new ${plural(introduced.length, "issue")} (${first.rule ?? "unknown rule"}, line ${lineOf(first)})`
    );
  }
  if (item.sonar?.gateStatus === "ERROR") facts.push("the quality gate failed");
  if (!facts.length) facts.push("the recorded checks did not accept the fix");
  const gatekeeperReason = reasons.find((reason) => String(reason).startsWith("Gatekeeper rejected:"));
  const note = String(
    item.gatekeeper?.note ?? gatekeeperReason?.replace(/^Gatekeeper rejected:\s*/, "") ?? ""
  )
    .split(/(?<=[.!?])\s/)[0]
    .trim();
  return `${facts.join("; ")}.${note ? ` Gatekeeper: "${note}"` : ""}`;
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

function restartFacts(log, shift, duplicateEffects) {
  const resumes = log
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.event === "shift.resume");
  if (resumes.length) {
    return resumes.map(({ entry, index }) => {
      const previous = log[index - 1] ?? {};
      const gap = Math.max(0, Math.round((new Date(entry.ts) - new Date(previous.ts)) / 1000));
      return {
        at: previous.ts ?? entry.ts,
        slug: entry.slug ?? "the active item",
        step: entry.step ?? "the current step",
        gap,
        duplicateCount: duplicateEffects.count,
        duplicateKeys: duplicateEffects.keys
      };
    });
  }
  return (shift.restarts ?? []).map((restart) => ({
    at: restart.at ?? restart.resumedAt,
    slug: restart.slug ?? "the active item",
    step: restart.step ?? "the current step",
    gap:
      restart.at && restart.resumedAt
        ? Math.round((new Date(restart.resumedAt) - new Date(restart.at)) / 1000)
        : 0,
    duplicateCount: duplicateEffects.count,
    duplicateKeys: duplicateEffects.keys
  }));
}

async function patchPreview(item) {
  if (!item.patch) return "Patch unavailable.";
  try {
    return (await readFile(item.patch, "utf8")).split(/\r?\n/).slice(0, 60).join("\n");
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
  const [log, ledgerObject, shift, effects, target] = await Promise.all([
    readJsonl(join(shiftDir, "log.jsonl")),
    readJson(join(shiftDir, "ledger.json"), {}),
    readJson(join(shiftDir, "shift.json"), {}),
    readJsonl(join(shiftDir, "effects.jsonl")),
    targetDetails(config)
  ]);
  const items = Object.values(ledgerObject);
  const ready = items.filter((item) => item.status === "ready");
  const rejected = items.filter((item) => item.status === "rejected");
  const failed = items.filter((item) => item.status === "failed");
  const skipped = items.filter((item) => item.status === "skipped");
  const tirionRuns = log.filter((entry) => entry.event === "tirion.done");
  const tirionCost = tirionRuns.reduce((total, entry) => total + Number(entry.costUsd ?? 0), 0);
  const duplicates = duplicateEffects(effects);
  const restarts = restartFacts(log, shift, duplicates);
  const sonarScanned = items.filter((item) => item.sonar?.gateStatus);
  return {
    log,
    shift,
    target,
    items,
    ready,
    rejected,
    failed,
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
    )
  };
}

function reporterFacts(facts) {
  return {
    "fixes ready": facts.ready.length,
    "issues cleared": facts.ready.reduce((total, item) => total + (item.issues?.length ?? 0), 0),
    "refused by the gate": facts.rejected.length,
    restarts: facts.restarts.map(
      ({ step, gap, duplicateCount, duplicateKeys }) =>
        `Restarted during ${step} after ${gap} seconds; the cut-off ${step} ran again from its start. ${restartRedoSentence(duplicateCount, duplicateKeys)}`
    ),
    failures: facts.failed.map((item) => item.error ?? "Unknown failure."),
    "Tirion cost": `$${facts.tirionCost.toFixed(2)}`,
    "Tirion runs": facts.tirionRuns,
    "idle time": facts.idleTime || undefined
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
  const issuesCleared = facts.ready.reduce((total, item) => total + (item.issues?.length ?? 0), 0);
  const failures = facts.failed.map((item) => item.error ?? "Unknown failure.").join("; ");
  const restarts = facts.restarts.map(({ step, gap }) => `${step} after ${gap} seconds`).join("; ");
  return [
    `The crew left ${facts.ready.length} ${plural(facts.ready.length, "fix", "fixes")} ready and cleared ${issuesCleared} ${plural(issuesCleared, "issue")}`,
    facts.rejected.length
      ? `${facts.rejected.length} ${plural(facts.rejected.length, "fix", "fixes")} refused by the gate`
      : "",
    failures ? `the crew could not finish ${failures}` : "",
    restarts ? `it restarted during ${restarts}` : ""
  ]
    .filter(Boolean)
    .join(", ")
    .concat(".");
}

export function validNarrative(text) {
  let sentences = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== "." && text[index] !== "!" && text[index] !== "?") continue;
    while (text[index + 1] === "." || text[index + 1] === "!" || text[index + 1] === "?") {
      index += 1;
    }
    if (index + 1 === text.length || /\s/u.test(text[index + 1])) sentences += 1;
  }
  return (sentences || 1) <= 3 && !/\b[a-z]+[A-Z]\w*\b/.test(text);
}

function readyBranch(item) {
  return `ready/${item.slug}`;
}

function diffCommand(facts, item) {
  return `git -C ${facts.target.repo} diff ${facts.targetBase}...${readyBranch(item)}`;
}

function readyLine(facts, item) {
  const risk = item.risk === "behaviour-sensitive" ? " ⚠ behaviour-sensitive" : "";
  return `- [ ] ${item.file}: ${item.ruleName ?? item.rule}${risk}\n  \`${diffCommand(facts, item)}\`\n  ${patchPath(facts.config, item)}`;
}

function restartLine(restart) {
  const stopped = `- Killed at ${timeLabel(restart.at)} during ${restart.step} of ${restart.slug}.`;
  return `${stopped} Back in ${restart.gap} s and resumed at that step; the cut-off ${restart.step} ran again from its start. ${restartRedoSentence(restart.duplicateCount, restart.duplicateKeys)}`;
}

function restartHtmlLine(restart) {
  const sentence = restartRedoSentence(restart.duplicateCount, restart.duplicateKeys);
  const line = restartLine(restart);
  if (!restart.duplicateCount) return `<p>${escapeHtml(line)}</p>`;
  return `<p>${escapeHtml(line.slice(0, -sentence.length))}<span class="bad">${escapeHtml(sentence)}</span></p>`;
}

function skippedLine(group) {
  return `- ${group.name} (${group.rule ?? "no rule"}): ${group.count} skipped. e.g. "${group.example}"`;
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
    `${facts.rejected.length} refused by the gate`,
    `${facts.failed.length} failed`,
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
      "",
      "## Needs you",
      facts.ready.length
        ? facts.ready
            .sort(
              (a, b) => Number(b.risk === "behaviour-sensitive") - Number(a.risk === "behaviour-sensitive")
            )
            .map((item) => readyLine(facts, item))
            .join("\n")
        : facts.failed.length || facts.invalidScout.length
          ? ""
          : "Nothing needs your attention.",
      ...facts.failed.map(
        (item) => `- The crew could not finish **${item.slug}**: ${item.error ?? "Unknown failure."}`
      ),
      ...facts.invalidScout.map((item) => `- Scout returned no valid verdict for **${item.slug}**.`),
      "",
      "## Rejected by the gate",
      facts.rejected.length
        ? facts.rejected.map((item) => `- **${item.slug}**: ${rejectedReason(item)}`).join("\n")
        : "- None.",
      "Nothing rejected was shipped.",
      "",
      "## Failures and restarts",
      ...facts.failed.map((item) => `- **${item.slug}**: ${item.error ?? "Unknown failure."}`),
      ...facts.restarts.map(restartLine),
      !facts.failed.length && !facts.restarts.length ? "No crashes, no restarts." : "",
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
      .filter(Boolean)
      .join("\n") + "\n"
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
  const groups = readyGroups(facts.ready);
  return (
    await Promise.all(
      groups.map(async (group) => {
        const rows = await Promise.all(
          group.items.map(async (item) => {
            const preview = await patchPreview(item);
            const risk =
              item.risk === "behaviour-sensitive" ? '<span class="risk">behaviour-sensitive</span>' : "";
            return `<details class="ready-row"><summary><input type="checkbox" aria-label="Review ${escapeHtml(item.file)}"> <code>${escapeHtml(item.file)}</code>${risk}</summary><div class="ready-detail"><p><code>${escapeHtml(diffCommand(facts, item))}</code></p><p>Patch: <code>${escapeHtml(patchPath(facts.config, item))}</code></p><p>Gatekeeper's note: ${escapeHtml(item.gatekeeper?.note ?? "No note recorded.")}</p><pre>${escapeHtml(preview)}</pre></div></details>`;
          })
        );
        return `<section class="rule-group"><h3>${escapeHtml(group.name)} <code>${escapeHtml(group.key)}</code> <small>(${group.items.length})</small></h3>${rows.join("")}</section>`;
      })
    )
  ).join("");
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
  const needs =
    [
      checklist,
      ...facts.invalidScout.map(
        (item) => `<p>Scout returned no valid verdict for ${escapeHtml(item.slug)}.</p>`
      )
    ].join("") || "<p>Nothing needs your attention.</p>";
  const rejected = facts.rejected.length
    ? facts.rejected
        .map((item) => {
          const reason = rejectedReason(item).replace(/ Gatekeeper: ".*"$/, "");
          const note = gatekeeperNote(item);
          return `<details class="compact-line"><summary><code>${escapeHtml(item.file)}</code> — ${escapeHtml(reason)}</summary><p>Gatekeeper's quote: ${escapeHtml(note)}</p></details>`;
        })
        .join("")
    : "<p>None.</p>";
  const restartLines = [...facts.restarts.map(restartLine)];
  const failureLines = facts.failed.map((item) => `${item.slug}: ${item.error ?? "Unknown failure."}`);
  const restarts = [...failureLines, ...restartLines];
  const skipped = facts.skippedGroups.map(skippedLine);
  const gateErrors = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "ERROR");
  const title = `${facts.target.name}${facts.target.version ? ` ${facts.target.version}` : ""}`;
  const css = [
    ":root{color-scheme:dark;--bg:#101525;--card:#1d2740;--ink:#e9edf7;--muted:#aab5d1;--green:#75d69b;--amber:#ffc857;--red:#ff7b7b}*{box-sizing:border-box}",
    "body{margin:0;background:var(--bg);color:var(--ink);font:15px system-ui,sans-serif;line-height:1.35}header{padding:1.2rem max(1rem,calc((100% - 900px)/2));background:#172244}main{max-width:900px;margin:auto;padding:.7rem 1rem}h1{margin:0;font-size:1.5rem}h2{font-size:1.1rem;margin:0 0 .45rem}h3{font-size:.9rem;margin:.5rem 0}p{margin:.35rem 0}.greeting{margin:.35rem 0 .7rem}.tiles{display:flex;gap:.45rem;flex-wrap:wrap}.tile,.card,.reporter-note{background:var(--card);border-radius:.45rem;padding:.65rem}.tile{min-width:92px;flex:1}.tile b{display:block;font-size:1.45rem}.badge,.risk{display:inline-block;border-radius:99px;padding:.08rem .38rem;font-size:.78rem}.badge{background:#33415f}.risk{margin-left:.45rem;background:#624d17;color:#fff0bf}.green{color:var(--green)}.amber{color:var(--amber)}.bad{color:var(--red)}code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}pre{overflow:auto;white-space:pre-wrap;background:var(--bg);padding:.55rem;border-radius:.3rem}.reporter-note{margin:.7rem 0;font-style:italic;border-left:.25rem solid var(--green)}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.7rem}.card{margin:.7rem 0}.refused{border-top:.25rem solid var(--red)}.restarts{border-top:.25rem solid var(--amber)}.compact-line,.ready-row{display:block;border-top:1px solid #53607c;padding:.35rem 0}.compact-line summary,.ready-row summary{cursor:pointer}.ready-row summary{display:flex;align-items:center;gap:.35rem}.ready-row input{margin:0}.ready-detail{padding:.2rem .2rem 0 1.45rem}.rule-group{margin:.45rem 0}.rule-group h3 small{color:var(--muted)}time{color:var(--muted)}@media(max-width:500px){header{padding:1rem}.pair{grid-template-columns:1fr}}@media print{body{background:#fff;color:#111}header,.tile,.card,.reporter-note,pre{background:#f4f5f7;color:#111}details>*{display:block!important}details>summary{display:list-item!important}}@media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f4f5f7;--card:#fff;--ink:#172033;--muted:#526079}}"
  ].join("");
  const gateSummary = `${facts.sonarScanned.length} ${plural(facts.sonarScanned.length, "fix", "fixes")} scanned by SonarQube: ${gateOk} gate OK, ${gateError} gate ERROR`;
  const failures = restarts.length
    ? [
        ...failureLines.map((line) => `<p>${escapeHtml(line)}</p>`),
        ...facts.restarts.map(restartHtmlLine)
      ].join("")
    : '<p class="calm">No crashes, no restarts.</p>';
  const skippedHtml = skipped.length
    ? skipped.map((line) => `<p>${escapeHtml(line)}</p>`).join("")
    : "<p>None.</p>";
  const quality = `<p>${escapeHtml(gateSummary)}</p>${gateErrors.map((item) => `<p class="bad">${escapeHtml(item.slug)}: gate ERROR</p>`).join("")}`;
  const cost = `$${facts.tirionCost.toFixed(2)} across ${facts.tirionRuns} Tirion ${plural(facts.tirionRuns, "run")}; ${facts.log.filter((entry) => entry.event === "heartbeat").length} heartbeats; longest log gap ${facts.longestGap} minutes.`;
  const restartTitle = facts.failed.length
    ? `Failures and restarts (${restarts.length})`
    : `Restarts (${facts.restarts.length})`;
  return [
    '<!doctype html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)} — Night Shift report</title><style>${css}</style>`,
    `<header><h1>Night Shift: ${escapeHtml(title)}</h1><p>${escapeHtml(windowLabel(start, end))}</p><p class="greeting">Good morning. While you slept, the crew worked through ${escapeHtml(facts.target.name)} for ${escapeHtml(durationHours(start, end))} h.</p>`,
    `<div class="tiles"><div class="tile green"><b>${facts.ready.length}</b>ready</div><div class="tile"><b>${issuesCleared}</b>issues cleared</div><div class="tile bad"><b>${facts.rejected.length}</b>refused</div><div class="tile amber"><b>${facts.restarts.length}</b>restarts</div><div class="tile"><b>$${facts.tirionCost.toFixed(2)}</b>Tirion</div></div><span class="badge">nothing merged: you decide</span></header><main>`,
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
  facts.targetBase = config.targetBase;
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
  await writeFile(htmlFile, html, "utf8");
  await copyFile(htmlFile, join(config.runsDir, "latest-report.html"));
  return { markdownFile, htmlFile, facts };
}
