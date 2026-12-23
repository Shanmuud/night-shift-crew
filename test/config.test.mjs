import assert from "node:assert/strict";
import test from "node:test";
import { isAbsolute } from "node:path";
import { loadConfig, requireSecret } from "../src/config.mjs";

test("loadConfig applies defaults, types values, and resolves paths", () => {
  const config = loadConfig({
    TARGET_BASE: "main",
    SHIFT_HOURS: "7.5",
    GITHUB_ENABLED: "true",
    FAKE_TIRION: "0",
    FAKE_SONAR: "1"
  });

  assert.equal(config.shiftHours, 7.5);
  assert.equal(config.githubEnabled, true);
  assert.equal(config.fakeTirion, false);
  assert.equal(config.fakeSonar, true);
  assert.equal(config.fakeStepDelayMs, 1500);
  assert.equal(config.targetTestCmd, "npx grunt test:node");
  assert.equal(config.gitBin, "git");
  assert.equal(config.sonarSources, "src");
  assert.equal(config.maxIssuesPerItem, 10);
  assert.equal(config.supervisorBackoffSec, 15);
  assert.equal(config.supervisorMaxRestarts, 20);
  assert.equal(isAbsolute(config.runsDir), true);
  assert.equal(Object.isFrozen(config), true);
});

test("loadConfig passes GIT_BIN to target branch detection", () => {
  const config = loadConfig({ TARGET_REPO: process.cwd(), TARGET_BASE: "main", GIT_BIN: "custom-git" });
  assert.equal(config.gitBin, "custom-git");
});

test("loadConfig names invalid variables and defers secret validation", () => {
  const env = { TARGET_BASE: "main" };
  assert.throws(() => loadConfig({ ...env, MAX_ISSUES: "many" }), /MAX_ISSUES/);
  assert.throws(() => loadConfig({ ...env, GITHUB_ENABLED: "yes" }), /GITHUB_ENABLED/);
  assert.throws(() => loadConfig({ ...env, SONAR_MODE: "remote" }), /SONAR_MODE/);
  assert.throws(() => requireSecret(loadConfig(env), "OPENAI_API_KEY"), /OPENAI_API_KEY/);
  assert.equal(requireSecret({ sonarToken: "token" }, "SONAR_TOKEN"), "token");
});
