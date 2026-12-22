import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, readJsonl, writeJsonAtomic } from "../src/store.mjs";
import { createEffects } from "../src/effects.mjs";
import { killTree, prefixedOutput, run, sleep } from "./lib/process.mjs";

const FINAL = new Set(["ready", "rejected", "failed", "skipped"]);

function argument(args, name, fallback) {
  const index = args.indexOf(name);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
}

export function stepStarts(entries, slug) {
  return entries.filter((entry) => entry.event === "step.start" && entry.slug === slug);
}

export function evaluatePlugEvidence({ before, after, resume, slug, node, duplicates, status }) {
  const startsBefore = stepStarts(before, slug);
  const startsAfter = stepStarts(after, slug);
  const resumed = resume?.slug === slug && resume?.step === node;
  const firstAfter = startsAfter[0]?.node === node;
  return [
    [
      "resume identifies the same item and node",
      resumed,
      resume ? `${resume.slug} ${resume.step}` : "missing"
    ],
    ["no completed node was repeated", firstAfter, startsAfter[0]?.node ?? "missing"],
    ["no duplicate completed effects", duplicates.length === 0, duplicates.join(", ") || "none"],
    ["item reached a final status", FINAL.has(status), status ?? "missing"],
    ["kill target was reached", startsBefore.at(-1)?.node === node, startsBefore.at(-1)?.node ?? "missing"]
  ];
}

function printTable(rows) {
  console.log("\nPull-the-plug results");
  for (const [label, passed, evidence] of rows) {
    console.log(`${passed ? "PASS" : "FAIL"} | ${label} | ${evidence}`);
  }
}

async function git(cwd, args) {
  const result = await run("git", args, { cwd });
  if (result.code !== 0) throw new Error(result.stderr || "git failed");
}

async function fakeFixture() {
  const root = await mkdtemp(join(tmpdir(), "nightshift-plug-"));
  const target = join(root, "target");
  await mkdir(join(target, "src"), { recursive: true });
  await git(root, ["init", target]);
  await git(target, ["config", "user.name", "Night Shift Test"]);
  await git(target, ["config", "user.email", "test@example.invalid"]);
  await writeFile(join(target, "src", "target.js"), "const target = 1;\n", "utf8");
  await git(target, ["add", "."]);
  await git(target, ["commit", "-m", "base"]);
  const issues = [
    {
      key: "plug-1",
      rule: "js:R1",
      component: "project:src/target.js",
      line: 1,
      message: "fix",
      type: "CODE_SMELL",
      severity: "MAJOR"
    }
  ];
  const issueFile = join(root, "issues.json");
  await writeFile(issueFile, JSON.stringify(issues), "utf8");
  return { root, target, issueFile, runsDir: join(root, "runs") };
}

function shiftEnvironment(base, fixture, runsDir) {
  return {
    ...base,
    NIGHTSHIFT_MODEL: "scripted",
    FAKE_TIRION: "1",
    FAKE_SONAR: "1",
    FAKE_SONAR_DELAY_MS: "1000",
    TARGET_REPO: fixture.target,
    TARGET_BASE: "master",
    TARGET_TEST_CMD: `${JSON.stringify(process.execPath)} -e "process.exit(0)"`,
    FAKE_SONAR_ISSUES: fixture.issueFile,
    RUNS_DIR: runsDir,
    WORKTREES_DIR: join(resolve(runsDir), "..", "worktrees"),
    MIN_MINUTES_PER_ISSUE: "0",
    SHIFT_HOURS: "0.01",
    HEARTBEAT_MINUTES: "0.01",
    RESCAN_MINUTES: "100",
    MAX_ISSUES: "1"
  };
}

function startShift(env) {
  const child = spawn(process.execPath, ["src/cli.mjs", "shift"], {
    cwd: resolve("."),
    env,
    detached: true,
    windowsHide: true
  });
  const output = [];
  for (const stream of [child.stdout, child.stderr]) {
    stream?.setEncoding("utf8");
    stream?.on("data", (chunk) => {
      output.push(...chunk.split(/\r?\n/).filter(Boolean));
      if (output.length > 20) output.splice(0, output.length - 20);
    });
  }
  child.nightshiftOutput = output;
  prefixedOutput(child, "[crew]");
  return child;
}

function childFailure(child) {
  return `Shift exited early with code ${child.exitCode}: ${(child.nightshiftOutput ?? []).join("\n") || "no output"}`;
}

function ensureRunning(child) {
  if (child.exitCode !== null) throw new Error(childFailure(child));
}

async function waitForStep(logFile, node, occurrence, child, deadline) {
  while (Date.now() < deadline) {
    ensureRunning(child);
    const entries = await readJsonl(logFile);
    if (entries.filter((entry) => entry.event === "step.start" && entry.node === node).length >= occurrence)
      return entries;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${node} to start.`);
}

async function waitForFinal(ledgerFile, child, deadline) {
  while (Date.now() < deadline) {
    ensureRunning(child);
    const entries = Object.values(await readJson(ledgerFile, {}));
    if (entries.some((item) => FINAL.has(item.status))) return entries.find((item) => FINAL.has(item.status));
    await sleep(100);
  }
  throw new Error("Timed out waiting for a final ledger status.");
}

async function waitForExit(child, deadline) {
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      if (child.exitCode !== 0) throw new Error(childFailure(child));
      return child.exitCode;
    }
    await sleep(100);
  }
  throw new Error("Resumed shift did not finish in time.");
}

export async function main(args = process.argv.slice(2), env = process.env) {
  const node = argument(args, "--at", "sonar_check");
  const after = Number(argument(args, "--after", "1"));
  const fake = args.includes("--fake");
  if (!fake) throw new Error("This operator test currently requires --fake to avoid changing a real target.");
  const deadline = Date.now() + (fake ? 120_000 : 30 * 60_000);
  const fixture = await fakeFixture();
  const runsDir = resolve(argument(args, "--runs-dir", fixture.runsDir));
  const childEnv = shiftEnvironment(env, fixture, runsDir);
  const children = [];
  try {
    const currentFile = join(runsDir, "current.json");
    const first = startShift(childEnv);
    children.push(first);
    let shiftId;
    const logFile = () => join(runsDir, shiftId, "log.jsonl");
    while (!shiftId && Date.now() < deadline) {
      ensureRunning(first);
      shiftId = (await readJson(currentFile, null))?.shiftId;
      if (!shiftId) await sleep(50);
    }
    if (!shiftId) throw new Error("Timed out waiting for the shift to start.");
    const before = await waitForStep(logFile(), node, after, first, deadline);
    const item = before.findLast((entry) => entry.event === "step.start" && entry.node === node);
    console.log(
      `PULLING THE PLUG at ${new Date().toISOString()}: ${item.slug} step ${item.stepIndex}/8 ${node}`
    );
    await killTree(first);
    await sleep(3_000);
    const resumed = startShift(childEnv);
    children.push(resumed);
    const ledgerFile = join(runsDir, shiftId, "ledger.json");
    const finalItem = await waitForFinal(ledgerFile, resumed, deadline);
    await waitForExit(resumed, deadline);
    const all = await readJsonl(logFile());
    const resume = all.findLast((entry) => entry.event === "shift.resume");
    const resumeIndex = all.lastIndexOf(resume);
    const afterResume = all.slice(resumeIndex + 1);
    const effects = createEffects({
      file: join(runsDir, shiftId, "effects.jsonl"),
      log: async () => undefined
    });
    const rows = evaluatePlugEvidence({
      before,
      after: afterResume,
      resume,
      slug: item.slug,
      node,
      duplicates: await effects.duplicates(),
      status: finalItem.status
    });
    const passed = rows.every(([, result]) => result);
    await writeJsonAtomic(join(runsDir, shiftId, "pull-the-plug.json"), {
      passed,
      killedAt: new Date().toISOString(),
      node,
      slug: item.slug,
      rows: rows.map(([check, result, evidence]) => ({ check, passed: result, evidence }))
    });
    printTable(rows);
    if (!passed) process.exitCode = 1;
    return { passed, rows, shiftId };
  } finally {
    await Promise.all(children.filter((child) => child.exitCode === null).map((child) => killTree(child)));
    await rm(fixture.root, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
