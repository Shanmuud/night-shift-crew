import { access, readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, readJsonl, writeJsonAtomic } from "../src/store.mjs";
import { run } from "./lib/process.mjs";

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function files(path) {
  if (!(await exists(path))) return [];
  const entries = await readdir(path, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const child = join(path, entry.name);
      return entry.isDirectory() ? files(child) : [child];
    })
  );
  return nested.flat();
}

function check(name, points, passed, evidence) {
  return { name, points, passed, earned: passed ? points : 0, evidence };
}

export function gateEvidence(status, body) {
  if (!Number.isInteger(status)) return { passed: false, evidence: "server unreachable" };
  const gateStatus = body?.projectStatus?.status ?? "unknown";
  const passed = status >= 200 && status < 300 && gateStatus === "OK";
  const detail = gateStatus === "unknown" ? "unknown (check SONAR_TOKEN)" : gateStatus;
  return { passed, evidence: `HTTP ${status}, gate ${detail}` };
}

export function sonarProjectProperties(text) {
  let host;
  let projectKey;
  for (const line of text.split(/\r?\n/)) {
    const property = line.trim();
    if (!property || property.startsWith("#")) continue;
    if (property.startsWith("sonar.host.url=")) host = property.slice("sonar.host.url=".length).trim();
    if (property.startsWith("sonar.projectKey="))
      projectKey = property.slice("sonar.projectKey=".length).trim();
  }
  return { host, projectKey };
}

export function sonarGateConfig(env, propertyText) {
  const properties = sonarProjectProperties(propertyText);
  return {
    host: env.SONAR_HOST_URL ?? properties.host ?? "http://localhost:9000",
    projectKey: properties.projectKey
  };
}

export function readyEvidence(items) {
  const failures = {
    invalidSession: 0,
    unapprovedGatekeeper: 0,
    targetPresent: 0,
    introducedIssues: 0,
    failedGate: 0
  };
  for (const item of items) {
    if (!item.tirion?.sessionId || item.tirion.sessionId === "fake") failures.invalidSession += 1;
    if (item.gatekeeper?.verdict !== "approve") failures.unapprovedGatekeeper += 1;
    if (!item.sonar?.targetGone) failures.targetPresent += 1;
    if (item.sonar?.introduced?.length) failures.introducedIssues += 1;
    if (item.sonar?.gateStatus !== "OK") failures.failedGate += 1;
  }
  const failed = items.filter(
    (item) =>
      !item.tirion?.sessionId ||
      item.tirion.sessionId === "fake" ||
      item.gatekeeper?.verdict !== "approve" ||
      !item.sonar?.targetGone ||
      item.sonar?.introduced?.length ||
      item.sonar?.gateStatus !== "OK"
  ).length;
  const evidence = [
    `${items.length} ready items`,
    `${failures.invalidSession} invalid Tirion session IDs`,
    `${failures.unapprovedGatekeeper} unapproved Gatekeeper verdicts`,
    `${failures.targetPresent} targets present`,
    `${failures.introducedIssues} introduced-issue findings`,
    `${failures.failedGate} failed gates`
  ].join("; ");
  return { complete: items.length > 0 && failed === 0, failed, evidence };
}

export function demoHasPlug(text) {
  return /pull[- ]the[- ]plug/i.test(text);
}

export function isRealShiftReport(path) {
  return !path
    .split(/[\\/]+/)
    .slice(0, -1)
    .some((segment) => segment.startsWith("plug-"));
}

function relativePath(root, path) {
  return relative(root, path).replaceAll("\\", "/");
}

function reportEvidence(reports, ignored) {
  return `${reports.length} real report${reports.length === 1 ? "" : "s"} (${ignored} plug-test report${
    ignored === 1 ? "" : "s"
  } ignored)`;
}

export function sonarFixesEvidence(text) {
  const ruleCount = (text.match(/javascript:S\d+/g) ?? []).length;
  const openingFence = text.indexOf("```diff");
  const hasDiff = openingFence !== -1 && text.indexOf("```", openingFence + "```diff".length) !== -1;
  return {
    passed: ruleCount > 0 && hasDiff,
    evidence: `${ruleCount} rule key${ruleCount === 1 ? "" : "s"} found`
  };
}

function final(item) {
  return ["ready", "rejected", "failed", "skipped"].includes(item.status);
}

async function ledgers(runsDir) {
  const result = [];
  for (const file of await files(runsDir)) {
    if (file.endsWith("ledger.json") && isRealShiftReport(file))
      result.push({ file, entries: Object.values(await readJson(file, {})) });
  }
  return result;
}

async function latestFile(root, name) {
  const matches = (await files(root)).filter((file) => file.endsWith(name));
  return matches.sort().at(-1);
}

export function scoreOmega({ roles, histories, plug, duplicates, longest }) {
  return [
    check(
      "Agents and Omega workflows",
      5,
      roles?.workflowImports === true && roles.count >= 3,
      roles ? `${roles.count} roles` : "missing"
    ),
    check("Eight-superstep checkpoint", 5, histories.supersteps >= 8, `${histories.supersteps} supersteps`),
    check("Pull-the-plug test", 5, plug?.passed === true, plug?.passed ? "passed" : "missing or failed"),
    check("No duplicate effects", 5, duplicates.length === 0, duplicates.join(", ") || "none"),
    check(
      "Six-hour continuous shift",
      5,
      longest.durationHours >= 6 && longest.maxGapMinutes <= 15,
      `${longest.durationHours.toFixed(2)}h; gap ${longest.maxGapMinutes.toFixed(1)}m`
    )
  ];
}

export function scoreWorkTogether({ ready, failed, baseline }) {
  return [
    check("Ready items have complete evidence", 8, ready.complete, ready.evidence),
    check("No ready item has failed checks", 6, failed === 0, `${failed} failed ready items`),
    check(
      "Scout used real issue evidence",
      6,
      baseline.issues >= 20 && baseline.items >= 10,
      `${baseline.issues} issues; ${baseline.items} items`
    )
  ];
}

function duration(log) {
  const times = log
    .map((entry) => new Date(entry.ts).getTime())
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  let gap = 0;
  for (let index = 1; index < times.length; index += 1) gap = Math.max(gap, times[index] - times[index - 1]);
  return {
    durationHours: times.length > 1 ? (times.at(-1) - times[0]) / 3_600_000 : 0,
    maxGapMinutes: gap / 60_000
  };
}

async function omegaEvidence(runsDir) {
  const realFiles = (await files(runsDir)).filter(isRealShiftReport);
  const histories = realFiles.filter((file) => file.endsWith(".history.jsonl"));
  const supersteps = Math.max(
    0,
    ...(await Promise.all(histories.map(async (file) => (await readJsonl(file)).length)))
  );
  const effects = realFiles.filter((file) => file.endsWith("effects.jsonl"));
  const duplicateKeys = [];
  for (const file of effects) {
    const counts = new Map();
    for (const entry of await readJsonl(file))
      if (entry.status === "done") counts.set(entry.key, (counts.get(entry.key) ?? 0) + 1);
    duplicateKeys.push(...[...counts].filter(([, count]) => count > 1).map(([key]) => key));
  }
  const logs = realFiles.filter((file) => file.endsWith("log.jsonl"));
  const longest = (await Promise.all(logs.map(async (file) => duration(await readJsonl(file))))).sort(
    (a, b) => b.durationHours - a.durationHours
  )[0] ?? { durationHours: 0, maxGapMinutes: 0 };
  return { supersteps, duplicateKeys, longest };
}

async function scoreTirion(root, env) {
  const transcripts = await files(join(root, "tirion-log"));
  const transcriptStatus = await Promise.all(
    transcripts.map(async (file) => {
      const lines = (await readFile(file, "utf8")).split(/\r?\n/);
      const summary = lines.reduce((status, line) => {
        if (line.startsWith("tirion: completed ")) return "completed";
        if (line.startsWith("tirion: incomplete ")) return "incomplete";
        return status;
      }, undefined);
      const finished = lines.some((line) => {
        if (!line.startsWith("# finished ")) return false;
        const exitIndex = line.indexOf(" exit ");
        const exitCode = line.slice(exitIndex + " exit ".length).trim();
        return (
          exitIndex >= 0 &&
          exitCode.length > 0 &&
          [...exitCode].every((character) => character >= "0" && character <= "9")
        );
      });
      const stopped = lines.some(
        (line) =>
          line.startsWith("# stopped by the operator") &&
          line.slice("# stopped by the operator".length).trim().length > 0
      );
      return { file, summary, finished, stopped, accounted: Boolean((summary && finished) || stopped) };
    })
  );
  const completed = transcriptStatus.filter(
    (status) => status.summary === "completed" && status.finished
  ).length;
  const incomplete = transcriptStatus.filter(
    (status) => status.summary === "incomplete" && status.finished
  ).length;
  const stopped = transcriptStatus.filter((status) => status.stopped).length;
  const unaccounted = transcriptStatus.filter((status) => !status.accounted);
  const unaccountedNames = unaccounted.map((status) => relativePath(root, status.file));
  const transcriptEvidence = `${transcripts.length} transcripts: ${completed} completed, ${incomplete} incomplete, ${stopped} stopped by the operator (reasons recorded); ${unaccounted.length} unaccounted${
    unaccountedNames.length ? `: ${unaccountedNames.join(", ")}` : ""
  }`;
  const commits = await run("git", ["log", "--format=%B"], { cwd: root });
  const trailers = (commits.stdout.match(/Tirion-Session:/g) ?? []).length;
  const props = join(root, "sonar-project.properties");
  const fixes = join(root, "docs", "sonar-fixes.md");
  const fixesText = (await exists(fixes)) ? await readFile(fixes, "utf8") : null;
  const fixesCheck =
    fixesText === null ? { passed: false, evidence: "0 rule keys found" } : sonarFixesEvidence(fixesText);
  const properties = (await exists(props)) ? await readFile(props, "utf8") : "";
  const { host, projectKey: key } = sonarGateConfig(env, properties);
  let gate = false;
  let gateCheck = gateEvidence();
  try {
    const headers = env.SONAR_TOKEN
      ? { authorization: `Basic ${Buffer.from(`${env.SONAR_TOKEN}:`).toString("base64")}` }
      : undefined;
    const response = await fetch(
      `${host}/api/qualitygates/project_status?projectKey=${encodeURIComponent(key)}`,
      { headers, signal: AbortSignal.timeout(3_000) }
    );
    let body;
    try {
      body = await response.json();
    } catch {
      // The HTTP response remains useful evidence even if it is not JSON.
    }
    gateCheck = gateEvidence(response.status, body);
    gate = gateCheck.passed;
  } catch {
    // An unavailable SonarQube server earns zero points by design.
  }
  return [
    check(
      "Prompts and completed transcripts",
      5,
      transcripts.length >= 5 && unaccounted.length === 0,
      transcriptEvidence
    ),
    check("Tirion commit trailers", 5, trailers >= 5, `${trailers} trailers`),
    check("Sonar project configuration", 5, await exists(props), relativePath(root, props)),
    check("SonarQube quality gate", 5, gate, gateCheck.evidence),
    check("Documented Sonar fix", 5, fixesCheck.passed, fixesCheck.evidence)
  ];
}

async function scoreTrust(root, env, runLedgers, runsDir) {
  const skipped = runLedgers.flatMap((entry) => entry.entries).filter((item) => item.status === "skipped");
  const allReports = (await files(runsDir)).filter((file) => file.endsWith("morning-report.md"));
  const reports = allReports.filter(isRealShiftReport);
  const ignoredReports = allReports.length - reports.length;
  const honest = await Promise.all(
    reports.map(async (file) => /## (Rejected|Failures)/.test(await readFile(file, "utf8")))
  );
  const src = await Promise.all((await files(join(root, "src"))).map((file) => readFile(file, "utf8")));
  const target = env.TARGET_REPO ? resolve(env.TARGET_REPO) : join(root, "workspace", "target");
  const targetLog = (await exists(join(target, ".git")))
    ? await run("git", ["log", "--format=%B"], { cwd: target })
    : { stdout: "" };
  const logs = (await files(runsDir)).filter((file) => file.endsWith("log.jsonl") && isRealShiftReport(file));
  const prEvents = (await Promise.all(logs.map((file) => readJsonl(file))))
    .flat()
    .filter((entry) => entry.event === "pr.create");
  const draftsOnly =
    env.GITHUB_ENABLED === "1" ? prEvents.every((entry) => entry.draft === true) : prEvents.length === 0;
  const nonDraft = prEvents.filter((entry) => entry.draft !== true).length;
  const prEvidence =
    env.GITHUB_ENABLED !== "1"
      ? `GitHub off, ${prEvents.length} PR${prEvents.length === 1 ? "" : "s"}`
      : nonDraft > 0
        ? `${nonDraft} non-draft PR${nonDraft === 1 ? "" : "s"}`
        : `${prEvents.length} PR${prEvents.length === 1 ? "" : "s"}, all drafts`;
  return [
    check("No crew commit on base", 5, !targetLog.stdout.includes("Nightshift-Issue:"), "target git log"),
    check(
      "Skipped items have reasons",
      5,
      skipped.length > 0 && skipped.every((item) => item.reason),
      `${skipped.length} skipped`
    ),
    check(
      "Morning reports are honest",
      5,
      reports.length > 0 && honest.every(Boolean),
      reportEvidence(reports, ignoredReports)
    ),
    check(
      "No merges and only draft PRs",
      5,
      draftsOnly && !src.some((text) => /\bmerge\b/.test(text)),
      prEvidence
    )
  ];
}

async function scoreDemo(root, runsDir) {
  const demo = join(root, "docs", "DEMO.md");
  const allReports = (await files(runsDir)).filter((file) => file.endsWith("morning-report.html"));
  const reports = allReports.filter(isRealShiftReport);
  const ignoredReports = allReports.length - reports.length;
  const hasPlug = (await exists(demo)) && demoHasPlug(await readFile(demo, "utf8"));
  return [
    check("Demo shot list", 5, hasPlug, relativePath(root, demo)),
    check("Morning report HTML", 5, reports.length > 0, reportEvidence(reports, ignoredReports))
  ];
}

function print(results, json, output = console.log) {
  if (json) return output(JSON.stringify(results, null, 2));
  for (const criterion of results.criteria) {
    output(`\n${criterion.name}`);
    for (const item of criterion.checks)
      output(
        `${item.passed ? "PASS" : "FAIL"} | ${item.earned}/${item.points} | ${item.name} | ${item.evidence}`
      );
  }
  output(`\nTOTAL ${results.total}/100`);
}

export async function main(
  args = process.argv.slice(2),
  env = process.env,
  root = resolve("."),
  output = console.log
) {
  const runsDir = resolve(root, env.RUNS_DIR ?? "runs");
  if (args.includes("--run-plug-test"))
    await run(process.execPath, ["scripts/pull-the-plug.mjs", "--fake", "--runs-dir", runsDir], {
      cwd: root,
      env
    });
  const runLedgers = await ledgers(runsDir);
  const omega = await omegaEvidence(runsDir);
  const agents = (await files(join(root, "src", "agents"))).filter((file) => file.endsWith(".mjs"));
  const roles = await Promise.all(
    agents.map(async (file) => (await readFile(file, "utf8")).match(/ROLE\s*=\s*["']([^"']+)/)?.[1])
  );
  const workflowFiles = await Promise.all(
    (await files(join(root, "src", "workflows"))).map((file) => readFile(file, "utf8"))
  );
  const plugFile = await latestFile(runsDir, "pull-the-plug.json");
  const plug = plugFile ? await readJson(plugFile, null) : null;
  const readyItems = runLedgers.flatMap((entry) => entry.entries).filter((item) => item.status === "ready");
  const ready = readyEvidence(readyItems);
  const baselineFiles = (await files(runsDir)).filter(
    (file) => file.endsWith("baseline.json") && isRealShiftReport(file)
  );
  const baseline = await Promise.all(baselineFiles.map((file) => readJson(file, {})));
  const maxBaseline =
    baseline.sort((a, b) => (b.issues?.length ?? 0) - (a.issues?.length ?? 0))[0]?.issues?.length ?? 0;
  const maxItems = Math.max(0, ...runLedgers.map((entry) => entry.entries.length));
  const criteria = [
    { name: "Tirion + SonarQube (25)", checks: await scoreTirion(root, env) },
    {
      name: "Omega (25)",
      checks: scoreOmega({
        roles: {
          count: new Set(roles.filter(Boolean)).size,
          workflowImports: workflowFiles.filter((text) => text.includes("@future-agi/omega-core")).length >= 2
        },
        histories: omega,
        plug,
        duplicates: omega.duplicateKeys,
        longest: omega.longest
      })
    },
    {
      name: "Work together (20)",
      checks: scoreWorkTogether({
        ready,
        failed: ready.failed,
        baseline: { issues: maxBaseline, items: maxItems }
      })
    },
    { name: "Trust (20)", checks: await scoreTrust(root, env, runLedgers, runsDir) },
    { name: "Demo (10)", checks: await scoreDemo(root, runsDir) }
  ];
  const total = criteria.flatMap((criterion) => criterion.checks).reduce((sum, item) => sum + item.earned, 0);
  const result = { total, criteria };
  await writeJsonAtomic(join(runsDir, "judge-check.json"), result);
  print(result, args.includes("--json"), output);
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
