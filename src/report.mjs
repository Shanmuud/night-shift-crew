import { copyFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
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

function dateLabel(value) {
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function duration(start, end) {
  const milliseconds = Math.max(0, new Date(end).getTime() - new Date(start).getTime());
  const minutes = Math.round(milliseconds / 60000);
  return `${minutes} minutes`;
}

function countBy(entries, field) {
  return entries.reduce((counts, entry) => {
    const key = entry[field] ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function longestGap(log) {
  let largest = 0;
  for (let index = 1; index < log.length; index += 1) {
    largest = Math.max(largest, new Date(log[index].ts) - new Date(log[index - 1].ts));
  }
  return Math.round(largest / 60000);
}

async function patchPreview(item) {
  if (!item.patch) return "";
  try {
    return (await readFile(item.patch, "utf8")).split(/\r?\n/).slice(0, 60).join("\n");
  } catch {
    return "Patch unavailable.";
  }
}

function issueReasons(item) {
  if (item.reasons?.length) return item.reasons;
  if (item.error) return [item.error];
  return ["No reason was recorded."];
}

async function factsFor(shiftDir) {
  const [log, ledgerObject, shift, effects] = await Promise.all([
    readJsonl(join(shiftDir, "log.jsonl")),
    readJson(join(shiftDir, "ledger.json"), {}),
    readJson(join(shiftDir, "shift.json"), {}),
    readJsonl(join(shiftDir, "effects.jsonl"))
  ]);
  const items = Object.values(ledgerObject);
  const ready = items.filter((item) => item.status === "ready");
  const rejected = items.filter((item) => item.status === "rejected");
  const failed = items.filter((item) => item.status === "failed");
  const skipped = items.filter((item) => item.status === "skipped");
  const costs = ready.reduce((total, item) => total + Number(item.tirion?.cost ?? 0), 0);
  const duplicates = [
    ...new Set(effects.filter((entry) => entry.status === "done").map((entry) => entry.key))
  ].filter((key) => effects.filter((entry) => entry.key === key && entry.status === "done").length > 1);
  return {
    log,
    shift,
    items,
    ready,
    rejected,
    failed,
    skipped,
    skippedByReason: countBy(skipped, "reason"),
    costs,
    duplicates,
    longestGap: longestGap(log)
  };
}

function factSummary(facts) {
  return [
    `Items scanned: ${facts.items.length}.`,
    `Ready: ${facts.ready.length}; rejected: ${facts.rejected.length}; failed: ${facts.failed.length}.`,
    `Restarts: ${(facts.shift.restarts ?? []).length}.`,
    `Duplicate effects: ${facts.duplicates.length}.`,
    `Tirion cost: ${facts.costs}.`
  ].join("\n");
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
    input: Reporter.buildInput(factSummary(facts))
  });
  return result.output?.content ?? result.output ?? "Narrative unavailable: Reporter returned no text.";
}

function markdownItem(item) {
  const risk = item.risk === "behaviour-sensitive" ? "; behaviour-sensitive: review carefully" : "";
  return `- **${item.slug}** — ${item.rule} in ${item.file}; branch \`${item.branch ?? "n/a"}\`; gate: ${item.gatekeeper?.verdict ?? "n/a"}${risk}.`;
}

function behaviourSensitive(items) {
  return items.filter((item) => item.risk === "behaviour-sensitive");
}

function supervisorEvents(log) {
  return log.filter((entry) => ["supervisor.child-exit", "supervisor.restart"].includes(entry.event));
}

function markdownReport(facts, narrativeText) {
  const start = facts.shift.startedAt ?? facts.log[0]?.ts ?? new Date().toISOString();
  const end = facts.shift.endedAt ?? facts.log.at(-1)?.ts ?? start;
  const skipped = Object.entries(facts.skippedByReason);
  const lines = [
    `# Night Shift report: ${dateLabel(start)}`,
    "",
    "Good morning. Here is what happened while you were asleep:",
    "",
    `- ${facts.items.length} items scanned; ${facts.ready.length} ready; ${facts.rejected.length} rejected; ${facts.failed.length} failed.`,
    `- ${facts.shift.restarts?.length ?? 0} restart(s); duplicate effects: ${facts.duplicates.length ? facts.duplicates.join(", ") : "none"}.`,
    "",
    "## Needs you",
    facts.ready.length
      ? facts.ready.map((item) => `- Review \`${item.branch}\`.`).join("\n")
      : "- Nothing is ready for review.",
    "",
    "## Ready for review",
    facts.ready.length ? facts.ready.map(markdownItem).join("\n") : "- None.",
    "",
    "## Rejected by the gate",
    facts.rejected.length
      ? facts.rejected.map((item) => `- **${item.slug}**: ${issueReasons(item).join("; ")}`).join("\n")
      : "- None.",
    behaviourSensitive(facts.rejected).length
      ? "Behaviour-sensitive attempt rejections show the gate doing its job."
      : "",
    "",
    "## Failures and restarts",
    ...facts.failed.map((item) => `- **${item.slug}**: ${item.error ?? "Unknown error"}`),
    ...(facts.shift.restarts ?? []).map(
      (restart) =>
        `- Stopped ${restart.at ?? "without a stop line"}; resumed ${restart.resumedAt ?? "now"} at ${restart.slug ?? "no item"}, ${restart.step ?? "unknown step"}.`
    ),
    ...supervisorEvents(facts.log).map((entry) => `- [${entry.event}] ${entry.message}`),
    !facts.failed.length && !(facts.shift.restarts ?? []).length && !supervisorEvents(facts.log).length
      ? "- None."
      : "",
    "",
    "## Behaviour-sensitive: review carefully",
    behaviourSensitive(facts.ready).length
      ? behaviourSensitive(facts.ready).map(markdownItem).join("\n")
      : "- None.",
    "",
    "## Skipped by reason",
    skipped.length ? skipped.map(([reason, count]) => `- ${count}: ${reason}`).join("\n") : "- None.",
    "",
    "## Quality gate",
    ...facts.items.map((item) => `- ${item.slug}: ${item.sonar?.gateStatus ?? "not checked"}`),
    "",
    "## Cost and timing",
    `- Tirion cost: ${facts.costs}; runtime: ${duration(start, end)}; longest log gap: ${facts.longestGap} minutes.`,
    "",
    "## Narrative",
    narrativeText
  ];
  return lines.filter((line) => line !== "").join("\n") + "\n";
}

function timeline(facts) {
  return facts.log
    .filter((entry) => /sweep|item|shift\.(resume|start|end|stop)|error/.test(entry.event))
    .map(
      (entry) =>
        `<li class="${entry.event.includes("error") ? "bad" : entry.event.includes("resume") ? "amber" : ""}"><time>${escapeHtml(entry.ts)}</time> ${escapeHtml(entry.message)}</li>`
    )
    .join("");
}

async function readyCards(ready) {
  return Promise.all(
    ready.map(async (item) => {
      const preview = await patchPreview(item);
      return `<article><h3>${escapeHtml(item.slug)}</h3><p>${escapeHtml(item.rule)} · ${escapeHtml(item.file)} · ${escapeHtml(item.branch)}</p><p>Gatekeeper: ${escapeHtml(item.gatekeeper?.note)}</p><details><summary>Patch preview</summary><pre>${escapeHtml(preview)}</pre></details></article>`;
    })
  );
}

async function htmlReport(facts, narrativeText) {
  const cards = await readyCards(facts.ready);
  const sections = [
    [
      "Needs you",
      facts.ready.map((item) => escapeHtml(item.branch)).join("<br>") || "Nothing is ready for review."
    ],
    ["Ready for review", cards.join("") || "None."],
    [
      "Rejected by the gate",
      (facts.rejected
        .map((item) => escapeHtml(`${item.slug}: ${issueReasons(item).join("; ")}`))
        .join("<br>") || "None.") +
        (behaviourSensitive(facts.rejected).length
          ? "<br>Behaviour-sensitive attempt rejections show the gate doing its job."
          : "")
    ],
    [
      "Behaviour-sensitive: review carefully",
      behaviourSensitive(facts.ready)
        .map((item) => escapeHtml(item.slug))
        .join("<br>") || "None."
    ],
    [
      "Failures and restarts",
      [
        ...facts.failed.map((item) => `${item.slug}: ${item.error}`),
        ...supervisorEvents(facts.log).map((entry) => `[${entry.event}] ${entry.message}`)
      ]
        .map(escapeHtml)
        .join("<br>") || "None."
    ],
    [
      "Skipped by reason",
      Object.entries(facts.skippedByReason)
        .map(([reason, count]) => escapeHtml(`${count}: ${reason}`))
        .join("<br>") || "None."
    ],
    [
      "Quality gate",
      facts.items
        .map((item) => escapeHtml(`${item.slug}: ${item.sonar?.gateStatus ?? "not checked"}`))
        .join("<br>") || "Not checked."
    ],
    ["Cost and timing", `Tirion cost: ${facts.costs}; longest log gap: ${facts.longestGap} minutes.`],
    ["Narrative", escapeHtml(narrativeText)]
  ];
  const sectionHtml = sections
    .map(([title, content]) => `<section><h2>${escapeHtml(title)}</h2><p>${content}</p></section>`)
    .join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Night Shift report</title><style>body{margin:0;background:#101525;color:#e9edf7;font:16px system-ui}header{padding:2rem;background:#172244}main{padding:1rem;max-width:900px;margin:auto}.tiles{display:flex;gap:.7rem;flex-wrap:wrap}.tile,section,article{background:#1d2740;padding:1rem;border-radius:.6rem;margin:.8rem 0}.tile{min-width:100px}.amber{color:#ffc857}.bad{color:#ff7b7b}time{color:#aab5d1}pre{overflow:auto;white-space:pre-wrap}h1,h2{margin-top:0}@media(max-width:500px){header{padding:1rem}}</style><header><h1>Night Shift report</h1><p>Good morning. Here is what happened while you were asleep:</p><div class="tiles"><div class="tile">${facts.items.length} scanned</div><div class="tile">${facts.ready.length} ready</div><div class="tile">${facts.rejected.length} rejected</div><div class="tile">${facts.failed.length} failed</div></div></header><main><section><h2>Timeline</h2><ol>${timeline(facts)}</ol></section>${sectionHtml}</main></html>`;
}

export async function writeMorningReport({ config, shiftId, model }) {
  const shiftDir = join(config.runsDir, shiftId);
  const facts = await factsFor(shiftDir);
  let narrativeText;
  try {
    narrativeText = await narrative(model, facts);
  } catch (error) {
    narrativeText = `Narrative unavailable: ${error.message}`;
  }
  const markdown = markdownReport(facts, narrativeText);
  const html = await htmlReport(facts, narrativeText);
  const markdownFile = join(shiftDir, "morning-report.md");
  const htmlFile = join(shiftDir, "morning-report.html");
  await writeFile(markdownFile, markdown, "utf8");
  await writeFile(htmlFile, html, "utf8");
  await copyFile(htmlFile, join(config.runsDir, "latest-report.html"));
  return { markdownFile, htmlFile, facts };
}
