import { mkdir, readFile, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { platform } from "node:os";
import { spawn } from "node:child_process";
import { outputSecrets, redact } from "./redact.mjs";
import { taskkillPath } from "./process.mjs";
import { toolCallsFromSummary, toolFileFromLine } from "./text.mjs";

function emptySummary() {
  return {
    sessionId: null,
    costUsd: null,
    toolCalls: null,
    filesTouched: [],
    durationSec: null,
    outcome: "unknown",
    answer: ""
  };
}

function summaryLine(output) {
  return output.split(/\r?\n/).findLast((line) => /^tirion:\s+(completed|incomplete)\b/i.test(line));
}

function numberAfter(expression, text) {
  const match = text.match(expression);
  return match ? Number(match[1].replace(/,/g, "")) : null;
}

function filesFromOutput(output) {
  const files = new Set();
  for (const line of output.split(/\r?\n/)) {
    const file = toolFileFromLine(line);
    if (file) files.add(file);
  }
  return [...files];
}

function answerFromOutput(output) {
  const lines = output.split(/\r?\n/);
  const end = lines.findIndex((line) => /^(tool:|tirion:)/i.test(line));
  return lines
    .slice(0, end === -1 ? lines.length : end)
    .join("\n")
    .trim();
}

function shellDisplay(value) {
  return /[\s"]/u.test(value) ? JSON.stringify(value) : value;
}

function commandDisplay(binary, args) {
  return [binary, ...args].map(shellDisplay).join(" ");
}

function isInside(directory, file) {
  const relativePath = relative(directory, file);
  return relativePath && !relativePath.startsWith("..") && !relativePath.includes(":");
}

async function writeTranscript(file, brief, command, output, secrets) {
  await mkdir(resolve(file, ".."), { recursive: true });
  const contents = `Brief:\n${brief}\n\nCommand:\n${command}\n\n${output}`;
  await writeFile(file, redact(contents, secrets), "utf8");
}

async function logEvent(log, event, message, data) {
  if (typeof log === "function") await log("tirion", event, message, data);
}

function terminateProcess(child) {
  if (platform() === "win32") {
    const killer = spawn(taskkillPath(), ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
    killer.on("error", () => undefined);
    return;
  }
  child.kill("SIGKILL");
}

function runProcess(binary, args, options, timeoutMs) {
  return new Promise((resolveRun) => {
    let child;
    let timedOut = false;
    let stdout = "";
    let stderr = "";
    let settled = false;
    const settle = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolveRun({ exitCode, timedOut, stdout, stderr });
    };
    let timeout;

    try {
      child = spawn(binary, args, options);
    } catch (error) {
      stderr = error.message;
      settle(null);
      return;
    }

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      stderr += `${stderr ? "\n" : ""}${error.message}`;
      settle(null);
    });
    child.on("close", (code) => settle(code));
    timeout = setTimeout(() => {
      timedOut = true;
      terminateProcess(child);
    }, timeoutMs);
  });
}

async function fakeTirion({ dir, briefFile, transcriptFile, command, secrets }) {
  const [brief, fixture] = await Promise.all([
    readFile(briefFile, "utf8"),
    readFile(`${briefFile}.json`, "utf8").then(JSON.parse)
  ]);
  const target = resolve(dir, fixture.file);
  if (!isInside(resolve(dir), target)) throw new Error("Fake Tirion file must be inside its worktree.");
  const source = (await readFile(target, "utf8")).split(/\r?\n/);
  let changed = false;
  for (const lineNumber of fixture.lines ?? []) {
    const index = Number(lineNumber) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= source.length) continue;
    if (!source[index].includes("nightshift-fixed")) {
      source[index] += " // nightshift-fixed";
      changed = true;
    }
  }
  if (changed) await writeFile(target, source.join("\n"), "utf8");
  const answer = `Fake Tirion fixed ${fixture.file}.`;
  await writeTranscript(transcriptFile, brief, command, `fake Tirion: ${answer}\n`, secrets);
  return {
    exitCode: 0,
    timedOut: false,
    sessionId: "fake",
    costUsd: 0,
    toolCalls: (fixture.lines ?? []).length,
    filesTouched: [fixture.file],
    durationSec: 0,
    outcome: "completed",
    answer
  };
}

/**
 * Extract the useful fields from Tirion's text output without requiring every field to be present.
 * @param {string} output Tirion standard output.
 * @param {string} [stderr=""] Tirion standard error, which contains its summary.
 * @returns {{sessionId: string | null, costUsd: number | null, toolCalls: number | null, filesTouched: string[], durationSec: number | null, outcome: "completed" | "incomplete" | "unknown", answer: string}} Parsed output.
 */
export function parseTirionOutput(output, stderr = "") {
  const result = emptySummary();
  const metadata = `${output}\n${stderr}`;
  const summary = summaryLine(metadata);
  result.filesTouched = filesFromOutput(metadata);
  result.answer = answerFromOutput(output);
  if (!summary) return result;

  result.outcome = /^tirion:\s+completed\b/i.test(summary) ? "completed" : "incomplete";
  result.durationSec = numberAfter(/completed in\s+([\d.]+)s/i, summary);
  result.toolCalls = toolCallsFromSummary(summary);
  result.costUsd = numberAfter(/\$([\d,.]+)/, summary);
  const session = summary.match(/\bsession\s+(\S+)/i);
  result.sessionId = session?.[1] ?? null;
  return result;
}

/**
 * Run a headless Tirion turn, retaining its prompt, command, and output in a transcript.
 * @param {{config: {tirionBin: string, tirionModel?: string, tirionTimeoutMin?: number, fakeTirion?: boolean}, dir: string, briefFile: string, transcriptFile: string, log?: Function}} options Tirion invocation settings.
 * @returns {Promise<{exitCode: number | null, timedOut: boolean, sessionId: string | null, costUsd: number | null, toolCalls: number | null, filesTouched: string[], durationSec: number | null, answer: string}>} Tirion result summary.
 */
function fileCount(count) {
  return `${count} file${count === 1 ? "" : "s"}`;
}

export async function runTirion({ config, dir, briefFile, transcriptFile, log, slug }) {
  const args = ["-C", dir, "--prompt", `@${briefFile}`, "--access", "workspace"];
  const secrets = outputSecrets(config);
  if (config.tirionModel) args.push("--build-base-model", config.tirionModel);
  const command = commandDisplay(config.tirionBin, args);
  await logEvent(log, "tirion.start", "Starting Tirion.", { command });

  if (config.fakeTirion) {
    const result = await fakeTirion({ dir, briefFile, transcriptFile, command, secrets });
    await logEvent(
      log,
      "tirion.done",
      `Tirion finished ${slug ?? "unknown"}: completed, ${fileCount(result.filesTouched.length)}, $0.00, fake.`,
      result
    );
    return result;
  }

  const brief = await readFile(briefFile, "utf8");
  const timeoutMin = Number(config.tirionTimeoutMin ?? 15);
  const timeoutMs = Math.max(0, timeoutMin) * 60_000;
  const processResult = await runProcess(
    config.tirionBin,
    args,
    { cwd: dir, shell: false, windowsHide: true },
    timeoutMs
  );
  const output = redact(processResult.stdout, secrets);
  const stderr = redact(processResult.stderr, secrets);
  await writeTranscript(
    transcriptFile,
    brief,
    command,
    `stdout:\n${output}\n\nstderr:\n${stderr}\n`,
    secrets
  );
  const parsed = parseTirionOutput(output, stderr);
  const result = { ...parsed, exitCode: processResult.exitCode, timedOut: processResult.timedOut };
  const cost = result.costUsd === null ? "unknown" : `$${result.costUsd.toFixed(2)}`;
  await logEvent(
    log,
    "tirion.done",
    `Tirion finished ${slug ?? "unknown"}: ${result.outcome}, ${fileCount(result.filesTouched.length)}, ${cost}, ${result.sessionId ?? "unknown"}.`,
    result
  );
  return result;
}
