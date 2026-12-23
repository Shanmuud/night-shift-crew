import assert from "node:assert/strict";
import { writeFile, mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createSonar } from "../src/sonar.mjs";

const issue = (overrides = {}) => ({
  key: "issue-1",
  rule: "javascript:S1",
  severity: "MAJOR",
  component: "project:src/lib/example.js",
  line: 4,
  message: "Use a clearer name.",
  effort: "10min",
  type: "CODE_SMELL",
  ...overrides
});

test("Sonar client pages issues, queries gates, and caches rules", async () => {
  const requests = [];
  const fetchImpl = async (url) => {
    requests.push(url);
    if (url.pathname.endsWith("issues/search")) {
      const page = url.searchParams.get("p");
      return {
        json: async () =>
          page === "1" ? { total: 2, issues: [issue()] } : { total: 2, issues: [issue({ key: "issue-2" })] }
      };
    }
    if (url.pathname.endsWith("project_status"))
      return { json: async () => ({ projectStatus: { status: "OK", conditions: [] } }) };
    return { json: async () => ({ rule: { name: "Rule name", htmlDesc: "Description" } }) };
  };
  const sonar = createSonar(
    { sonarHostUrl: "http://sonar.test", sonarToken: "token", sonarMode: "cloud" },
    { fetchImpl }
  );

  assert.equal((await sonar.searchIssues("project", { branch: "feature" })).length, 2);
  assert.equal((await sonar.newCodeIssues("project", { branch: "feature" })).length, 2);
  assert.deepEqual(await sonar.qualityGate("project", "feature"), { status: "OK", conditions: [] });
  assert.equal((await sonar.ruleInfo("javascript:S1")).name, "Rule name");
  await sonar.ruleInfo("javascript:S1");

  assert.equal(requests.filter((url) => url.pathname.endsWith("rules/show")).length, 1);
  const issueRequest = requests.find((url) => url.pathname.endsWith("issues/search"));
  assert.equal(issueRequest.searchParams.get("types"), "CODE_SMELL,BUG,VULNERABILITY");
  assert.ok(
    requests
      .filter((url) => url.pathname.endsWith("issues/search"))
      .every((url) => url.searchParams.get("branch") === "feature")
  );
  assert.equal(
    requests
      .find((url) => url.pathname.endsWith("issues/search") && url.searchParams.has("inNewCodePeriod"))
      .searchParams.get("inNewCodePeriod"),
    "true"
  );
  assert.equal(
    requests
      .find((url) => url.pathname.endsWith("issues/search") && url.searchParams.has("inNewCodePeriod"))
      .searchParams.has("types"),
    false
  );
  assert.match(requests.find((url) => url.pathname.endsWith("project_status")).toString(), /branch=feature/);
});

test("Sonar client omits branch queries in local mode", async () => {
  const requests = [];
  const sonar = createSonar(
    { sonarHostUrl: "http://sonar.test", sonarToken: "token", sonarMode: "local" },
    {
      fetchImpl: async (url) => {
        requests.push(url);
        return { json: async () => ({ total: 0, issues: [] }) };
      }
    }
  );

  await sonar.searchIssues("project", { branch: "feature" });
  await sonar.newCodeIssues("project", { branch: "feature" });

  assert.ok(requests.every((url) => !url.searchParams.has("branch")));
});

test("Sonar effort parsing preserves supported duration formats", () => {
  const sonar = createSonar({ fakeSonar: true });
  const cases = [
    ["1h 30min", 90],
    ["45min", 45],
    ["2 h", 120],
    ["1H", 60],
    ["2MIN", 2],
    ["1h2h", 180],
    ["no effort", 0],
    ["", 0]
  ];
  for (const [effort, expected] of cases) {
    assert.equal(sonar.groupIntoItems([issue({ effort })], 1)[0].effortMin, expected);
  }
});

test("Sonar item slugs preserve edge-case trimming behavior", () => {
  const sonar = createSonar({ fakeSonar: true });
  const cases = [
    ["rule", "src/a.js", "rule-src-a.js"],
    ["--a--", "--b--", "a-----b"],
    ["---", "---", "sonar-item"],
    ["-a", "b-", "a-b"],
    ["a", "b", "a-b"],
    ["a b", "c d", "a-b-c-d"],
    ["a___b", "c", "a___b-c"],
    ["a", "b/c.js", "a-b-c.js"]
  ];
  for (const [rule, file, expected] of cases) {
    assert.equal(sonar.groupIntoItems([issue({ rule, component: `project:${file}` })], 1)[0].slug, expected);
  }
});

test("groupIntoItems caps groups and compares issue multisets without line numbers", () => {
  const sonar = createSonar({ fakeSonar: true });
  const first = issue();
  const moved = issue({ key: "issue-2", line: 20, textRange: { startLine: 20 } });
  const other = issue({
    key: "issue-3",
    rule: "javascript:S2",
    component: "project:src/other.js",
    effort: "1h"
  });
  const [group] = sonar.groupIntoItems([first, moved, other], 2);

  assert.equal(group.file, "src/lib/example.js");
  assert.equal(group.issues.length, 2);
  assert.deepEqual(Object.keys(group.issues[0]), [
    "key",
    "rule",
    "severity",
    "line",
    "message",
    "effort",
    "type"
  ]);
  assert.deepEqual(group.issues[0], {
    key: "issue-1",
    rule: "javascript:S1",
    severity: "MAJOR",
    line: 4,
    message: "Use a clearer name.",
    effort: "10min",
    type: "CODE_SMELL"
  });
  assert.equal(group.effortMin, 20);
  assert.match(group.slug, /^[a-z0-9._-]+$/);
  const unchanged = sonar.compareIssues([first], [moved], { issues: [first] });
  assert.equal(unchanged.targetGone, false);
  assert.equal(unchanged.introduced.length, 0);
  const fixed = sonar.compareIssues([first], [issue({ key: "issue-4", message: "A new problem." })], {
    issues: [first]
  });
  assert.equal(fixed.targetGone, true);
  assert.equal(fixed.introduced.length, 1);
  assert.equal(sonar.groupIntoItems([issue({ component: "project:src/test/example.js" })], 2).length, 0);
  const testOnly = sonar.compareIssues([], [issue({ component: "project:src/example.test.js" })], {
    issues: [first]
  });
  assert.equal(testOnly.introduced.length, 0);
});

test("scanner errors redact the Sonar token", async () => {
  const sonar = createSonar(
    { sonarHostUrl: "http://sonar.test", sonarToken: "squ_secret", sonarMode: "local" },
    {
      run: (_file, _args, _options, callback) =>
        callback(new Error("failed squ_secret"), "squ_secret", "squ_secret")
    }
  );
  await assert.rejects(
    () => sonar.scan({ dir: process.cwd(), projectKey: "candidate" }),
    (error) => !error.message.includes("squ_secret") && error.message.includes("***")
  );
});

test("scan runs the scanner and waits for its compute task", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-sonar-scan-"));
  await mkdir(join(directory, ".scannerwork"));
  await writeFile(join(directory, ".scannerwork", "report-task.txt"), "ceTaskId=task-123\n", "utf8");
  const commands = [];
  const sonar = createSonar(
    {
      sonarHostUrl: "http://sonar.test",
      sonarToken: "token",
      sonarMode: "cloud",
      sonarSources: "lib"
    },
    {
      fetchImpl: async () => ({ json: async () => ({ task: { status: "SUCCESS" } }) }),
      run: (file, args, options, callback) => {
        commands.push({ file, args, options });
        callback(null, "", "");
      }
    }
  );

  assert.deepEqual(
    await sonar.scan({
      dir: directory,
      projectKey: "candidate",
      branch: "work",
      projectVersion: "fix-item-1"
    }),
    {
      taskId: "task-123",
      status: "SUCCESS"
    }
  );
  assert.equal(commands[0].file, process.execPath);
  assert.match(commands[0].args[0], /@sonar[\\/]scan[\\/]bin[\\/]sonar-scanner\.js$/);
  assert.ok(commands[0].args.includes("-Dsonar.sources=lib"));
  assert.ok(commands[0].args.includes("-Dsonar.branch.name=work"));
  assert.ok(commands[0].args.includes("-Dsonar.projectVersion=fix-item-1"));
  assert.ok(!commands[0].args.some((arg) => arg.includes("sonar.token")));
  assert.equal(commands[0].options.cwd, directory);
  assert.equal(commands[0].options.env.SONAR_TOKEN, "token");
  assert.equal(commands[0].options.timeout, 10 * 60 * 1000);
});

test("fake Sonar removes issues whose source line is marked fixed", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nightshift-sonar-"));
  const issuesFile = join(directory, "issues.json");
  const sourceFile = join(directory, "src", "lib", "example.js");
  await mkdir(join(directory, "src", "lib"), { recursive: true });
  await writeFile(sourceFile, "one\ntwo\nthree\nconst value = 1; // nightshift-fixed\n", "utf8");
  await writeFile(issuesFile, JSON.stringify([issue()]), "utf8");
  const sonar = createSonar({ fakeSonar: true, fakeSonarIssues: issuesFile });

  assert.equal((await sonar.searchIssues("project")).length, 1);
  assert.deepEqual(await sonar.scan({ dir: directory, projectKey: "project-candidate" }), {
    taskId: "fake",
    status: "SUCCESS"
  });
  assert.deepEqual(await sonar.searchIssues("project-candidate"), []);
  assert.deepEqual(await sonar.qualityGate("project-candidate"), { status: "OK", conditions: [] });
});
