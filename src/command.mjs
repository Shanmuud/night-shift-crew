import { spawn } from "node:child_process";
import { platform } from "node:os";
import { taskkillPath } from "./process.mjs";

function terminateProcess(child) {
  if (platform() === "win32") {
    const killer = spawn(taskkillPath(), ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
    killer.on("error", () => undefined);
    return;
  }
  child.kill("SIGKILL");
}

/**
 * Run a configured shell command and collect its output.
 * @param {{command: string, cwd: string, timeoutMs: number, env?: NodeJS.ProcessEnv}} options Command settings.
 * @returns {Promise<{exitCode: number | null, timedOut: boolean, stdout: string, stderr: string}>} Process result.
 */
export function runShellCommand({ command, cwd, timeoutMs, env = process.env }) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let child;
    const timeout = setTimeout(() => {
      timedOut = true;
      if (child) terminateProcess(child);
    }, timeoutMs);
    const settle = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve({ exitCode, timedOut, stdout, stderr });
    };

    try {
      child = spawn(command, [], { cwd, env, shell: true, windowsHide: true });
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
  });
}

/**
 * Keep only the final characters of process output for reports.
 * @param {string} output Process output.
 * @param {number} [limit=4000] Maximum output length.
 * @returns {string} Truncated output.
 */
export function tailOutput(output, limit = 4000) {
  const text = String(output ?? "");
  return text.length > limit ? text.slice(-limit) : text;
}
