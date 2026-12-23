import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const DEFAULTS = {
  NIGHTSHIFT_MODEL: "openai:gpt-5.4-mini",
  TARGET_REPO: "workspace/target",
  TARGET_BASE: "",
  TARGET_TEST_CMD: "npx grunt test:node",
  GIT_BIN: "git",
  SONAR_SOURCES: "src",
  MAX_ISSUES_PER_ITEM: "10",
  WORKTREES_DIR: process.platform === "win32" ? "C:\\nsw" : "workspace/worktrees",
  RUNS_DIR: "runs",
  SONAR_MODE: "local",
  SONAR_HOST_URL: "http://localhost:9000",
  SONAR_TOKEN: "",
  SONAR_PROJECT_KEY: "nightshift-target",
  SONAR_ORGANIZATION: "",
  TIRION_BIN: "tirion",
  TIRION_MODEL: "",
  TIRION_TIMEOUT_MIN: "15",
  SHIFT_HOURS: "6.5",
  MAX_ISSUES: "60",
  MIN_MINUTES_PER_ISSUE: "5",
  RESCAN_MINUTES: "60",
  HEARTBEAT_MINUTES: "10",
  MAX_ATTEMPTS: "2",
  MAX_EFFORT_MIN: "30",
  MAX_DIFF_LINES: "80",
  MAX_DIFF_FILES: "3",
  GITHUB_ENABLED: "0",
  FAKE_TIRION: "0",
  FAKE_SONAR: "0",
  SUPERVISOR_BACKOFF_SEC: "15",
  SUPERVISOR_MAX_RESTARTS: "20"
};

function valueFor(env, name) {
  return env[name] ?? DEFAULTS[name];
}

function numberFor(env, name) {
  const value = Number(valueFor(env, name));
  if (!Number.isFinite(value)) throw new Error(`Invalid ${name}: expected a number.`);
  return value;
}

function booleanFor(env, name) {
  const value = valueFor(env, name);
  if (["1", "true"].includes(value)) return true;
  if (["0", "false"].includes(value)) return false;
  throw new Error(`Invalid ${name}: expected 1, 0, true, or false.`);
}

function pathFor(env, name) {
  return resolve(REPOSITORY_ROOT, valueFor(env, name));
}

function targetBaseFor(targetRepo, configuredBase, gitBin) {
  if (configuredBase) return configuredBase;
  try {
    const branch = execFileSync(gitBin, ["-C", targetRepo, "branch", "--show-current"], {
      encoding: "utf8"
    }).trim();
    if (branch) return branch;
  } catch {
    throw new Error(
      `Unable to determine TARGET_BASE from target repository: ${targetRepo}. Set TARGET_BASE explicitly.`
    );
  }
  throw new Error(
    "TARGET_BASE is unset and the target repository HEAD is detached. Set TARGET_BASE explicitly."
  );
}

/**
 * Read and validate Night Shift configuration from an environment-like object.
 * @param {NodeJS.ProcessEnv} [env=process.env] Environment values.
 * @returns {Readonly<Record<string, string | number | boolean>>} Frozen typed configuration.
 */
export function loadConfig(env = process.env) {
  const sonarMode = valueFor(env, "SONAR_MODE");
  if (!["local", "cloud"].includes(sonarMode)) {
    throw new Error("Invalid SONAR_MODE: expected local or cloud.");
  }

  const targetRepo = pathFor(env, "TARGET_REPO");
  const gitBin = valueFor(env, "GIT_BIN");
  return Object.freeze({
    openaiApiKey: env.OPENAI_API_KEY ?? "",
    model: valueFor(env, "NIGHTSHIFT_MODEL"),
    targetRepo,
    targetBase: targetBaseFor(targetRepo, valueFor(env, "TARGET_BASE"), gitBin),
    targetTestCmd: valueFor(env, "TARGET_TEST_CMD"),
    gitBin,
    sonarSources: valueFor(env, "SONAR_SOURCES"),
    maxIssuesPerItem: numberFor(env, "MAX_ISSUES_PER_ITEM"),
    worktreesDir: pathFor(env, "WORKTREES_DIR"),
    runsDir: pathFor(env, "RUNS_DIR"),
    sonarMode,
    sonarHostUrl: valueFor(env, "SONAR_HOST_URL"),
    sonarToken: valueFor(env, "SONAR_TOKEN"),
    sonarProjectKey: valueFor(env, "SONAR_PROJECT_KEY"),
    sonarOrganization: valueFor(env, "SONAR_ORGANIZATION"),
    tirionBin: valueFor(env, "TIRION_BIN"),
    tirionModel: valueFor(env, "TIRION_MODEL"),
    tirionTimeoutMin: numberFor(env, "TIRION_TIMEOUT_MIN"),
    shiftHours: numberFor(env, "SHIFT_HOURS"),
    maxIssues: numberFor(env, "MAX_ISSUES"),
    minMinutesPerIssue: numberFor(env, "MIN_MINUTES_PER_ISSUE"),
    rescanMinutes: numberFor(env, "RESCAN_MINUTES"),
    heartbeatMinutes: numberFor(env, "HEARTBEAT_MINUTES"),
    maxAttempts: numberFor(env, "MAX_ATTEMPTS"),
    maxEffortMin: numberFor(env, "MAX_EFFORT_MIN"),
    maxDiffLines: numberFor(env, "MAX_DIFF_LINES"),
    maxDiffFiles: numberFor(env, "MAX_DIFF_FILES"),
    githubEnabled: booleanFor(env, "GITHUB_ENABLED"),
    fakeTirion: booleanFor(env, "FAKE_TIRION"),
    fakeSonar: booleanFor(env, "FAKE_SONAR"),
    supervisorBackoffSec: numberFor(env, "SUPERVISOR_BACKOFF_SEC"),
    supervisorMaxRestarts: numberFor(env, "SUPERVISOR_MAX_RESTARTS"),
    fakeStepDelayMs:
      env.FAKE_STEP_DELAY_MS === undefined
        ? booleanFor(env, "FAKE_TIRION") || booleanFor(env, "FAKE_SONAR")
          ? 1500
          : 0
        : numberFor(env, "FAKE_STEP_DELAY_MS")
  });
}

/**
 * Return a configured secret or throw only at the point it is required.
 * @param {Record<string, unknown>} config Loaded configuration.
 * @param {string} name Configuration property or environment variable name.
 * @returns {string} Secret value.
 */
export function requireSecret(config, name) {
  const camelName = name.toLowerCase().replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  const value = config[name] ?? config[camelName];
  if (typeof value !== "string" || !value) throw new Error(`Missing required secret: ${name}.`);
  return value;
}
