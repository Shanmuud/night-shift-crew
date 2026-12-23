import { appendFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig } from "../src/config.mjs";
import { createLogger } from "../src/log.mjs";
import { shiftIdFor } from "../src/shift.mjs";
import { readJson } from "../src/store.mjs";
import {
  currentShiftIsRunning,
  exitDescription,
  formatDuration,
  restartDecision,
  shiftHasEnded
} from "../src/supervisor.mjs";
import { sleep } from "./lib/process.mjs";

function waitForChild(child) {
  return new Promise((resolve) => {
    child.once("error", (error) => resolve({ code: null, signal: null, error }));
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
}

async function createSupervisorLog({ runsDir, shiftId, echo }) {
  const log = createLogger({ runsDir, shiftId, echo });
  const file = join(runsDir, shiftId, "supervisor.log");
  return async (event, message, data = {}) => {
    await mkdir(join(runsDir, shiftId), { recursive: true });
    await Promise.all([
      appendFile(file, `${new Date().toISOString()} [${event}] ${message}\n`, "utf8"),
      log("supervisor", event, message, data)
    ]);
  };
}

function startCrew(env) {
  return spawn(process.execPath, ["src/cli.mjs", "shift"], {
    env,
    stdio: "inherit",
    windowsHide: true
  });
}

export async function supervise({ env = process.env, now = () => new Date(), wait = sleep } = {}) {
  const config = loadConfig(env);
  const current = await readJson(join(config.runsDir, "current.json"), null);
  const shiftId = currentShiftIsRunning(current, now()) ? current.shiftId : shiftIdFor(now());
  const log = await createSupervisorLog({ runsDir: config.runsDir, shiftId, echo: config.echo ?? true });
  let child;
  let stopping = false;
  let resolveStopped;
  const stopped = new Promise((resolve) => {
    resolveStopped = resolve;
  });
  const requestStop = (signal) => {
    if (stopping) return;
    stopping = true;
    resolveStopped();
    if (child?.exitCode === null && !child.killed) child.kill(signal);
  };
  const onInterrupt = () => requestStop("SIGINT");
  const onTerminate = () => requestStop("SIGTERM");
  process.once("SIGINT", onInterrupt);
  process.once("SIGTERM", onTerminate);

  try {
    await log("supervisor.start", "Starting crew supervisor.");
    let restarts = 0;
    let backoffSeconds = config.supervisorBackoffSec;
    while (!stopping) {
      const startedAt = now().getTime();
      child = startCrew(env);
      const result = await waitForChild(child);
      const durationMs = now().getTime() - startedAt;
      const exit = exitDescription(result);
      const currentShift = await readJson(join(config.runsDir, "current.json"), null);

      if (stopping) {
        await log(
          "supervisor.child-exit",
          `Crew process exited with ${exit} after ${formatDuration(durationMs)}; supervisor is shutting down.`,
          { code: result.code, signal: result.signal, durationMs }
        );
        await log("supervisor.done", "Supervisor stopped after forwarding the shutdown signal.");
        return;
      }
      if (shiftHasEnded(currentShift)) {
        await log(
          "supervisor.child-exit",
          `Crew process exited with ${exit} after ${formatDuration(durationMs)}.`,
          { code: result.code, signal: result.signal, durationMs }
        );
        await log("supervisor.done", "Shift ended; supervisor exiting.");
        return;
      }

      const decision = restartDecision({
        restarts,
        maxRestarts: config.supervisorMaxRestarts,
        durationMs,
        backoffSeconds,
        baseBackoffSeconds: config.supervisorBackoffSec
      });
      if (!decision.restart) {
        await log(
          "supervisor.child-exit",
          `Crew process exited with ${exit} after ${formatDuration(durationMs)}; stopping after ${restarts} restarts.`,
          { code: result.code, signal: result.signal, durationMs }
        );
        await log("supervisor.done", "Supervisor stopped: maximum restarts reached.");
        process.exitCode = 1;
        return;
      }

      await log(
        "supervisor.child-exit",
        `Crew process exited with ${exit} after ${formatDuration(durationMs)}; restarting in ${decision.delaySeconds} s.`,
        { code: result.code, signal: result.signal, durationMs }
      );
      restarts += 1;
      await log("supervisor.restart", `Restarting crew process in ${decision.delaySeconds} s.`, {
        restart: restarts,
        delaySeconds: decision.delaySeconds
      });
      backoffSeconds = decision.nextBackoffSeconds;
      await Promise.race([wait(decision.delaySeconds * 1000), stopped]);
    }
  } finally {
    process.removeListener("SIGINT", onInterrupt);
    process.removeListener("SIGTERM", onTerminate);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  supervise().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
