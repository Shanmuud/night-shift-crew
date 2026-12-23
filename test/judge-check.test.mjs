import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import {
  demoHasPlug,
  gateEvidence,
  isRealShiftReport,
  main,
  readyEvidence,
  sonarFixesEvidence,
  sonarGateConfig,
  sonarProjectProperties
} from "../scripts/judge-check.mjs";

const execFile = promisify(execFileCallback);

test("gate evidence reports gate and HTTP status without exposing credentials", () => {
  assert.deepEqual(gateEvidence(200, { projectStatus: { status: "OK" } }), {
    passed: true,
    evidence: "HTTP 200, gate OK"
  });
  assert.deepEqual(gateEvidence(200, { projectStatus: { status: "ERROR" } }), {
    passed: false,
    evidence: "HTTP 200, gate ERROR"
  });
  assert.deepEqual(gateEvidence(401), {
    passed: false,
    evidence: "HTTP 401, gate unknown (check SONAR_TOKEN)"
  });
  assert.deepEqual(gateEvidence(), { passed: false, evidence: "server unreachable" });
});

test("Sonar properties use the last uncommented values", () => {
  const properties = sonarProjectProperties(`
# sonar.projectKey=commented-cloud-key
sonar.projectKey=local-key
  # sonar.host.url=https://commented.example
sonar.host.url=https://first.example
sonar.projectKey=cloud-key
sonar.host.url=https://sonarcloud.io
`);
  assert.deepEqual(properties, { host: "https://sonarcloud.io", projectKey: "cloud-key" });
  assert.deepEqual(sonarGateConfig({}, "sonar.host.url=https://sonarcloud.io\nsonar.projectKey=cloud-key"), {
    host: "https://sonarcloud.io",
    projectKey: "cloud-key"
  });
  assert.deepEqual(sonarGateConfig({ SONAR_HOST_URL: "http://override" }, ""), {
    host: "http://override",
    projectKey: undefined
  });
});

test("ready evidence requires an approved gatekeeper verdict and real Tirion session", () => {
  const evidence = readyEvidence([
    {
      tirion: { sessionId: "fake" },
      gatekeeper: { verdict: "reject" },
      sonar: { targetGone: false, introduced: ["new"], gateStatus: "ERROR" }
    },
    {
      tirion: { sessionId: "session-1" },
      gatekeeper: { verdict: "approve" },
      sonar: { targetGone: true, introduced: [], gateStatus: "OK" }
    }
  ]);
  assert.deepEqual(evidence, {
    complete: false,
    failed: 1,
    evidence:
      "2 ready items; 1 invalid Tirion session IDs; 1 unapproved Gatekeeper verdicts; 1 targets present; 1 introduced-issue findings; 1 failed gates"
  });
});

test("demo shot list accepts spaced and hyphenated plug instructions only", () => {
  assert.equal(demoHasPlug("Pull the plug"), true);
  assert.equal(demoHasPlug("pull-the-plug"), true);
  assert.equal(demoHasPlug("unplug"), false);
});

test("real shift reports exclude only plug-test directory segments", () => {
  assert.equal(isRealShiftReport("runs/plug-fake-123/morning-report.md"), false);
  assert.equal(isRealShiftReport("runs\\plug-fake-123\\morning-report.html"), false);
  assert.equal(isRealShiftReport("runs/shift-123/morning-report.md"), true);
  assert.equal(isRealShiftReport("runs/shift-123/plug-x.md"), true);
});

test("documented Sonar fixes need a rule key and a fenced diff", () => {
  assert.deepEqual(sonarFixesEvidence("javascript:S123\n```diff\n-old\n+new\n```"), {
    passed: true,
    evidence: "1 rule key found"
  });
  assert.deepEqual(sonarFixesEvidence("javascript:S123"), {
    passed: false,
    evidence: "1 rule key found"
  });
  assert.deepEqual(sonarFixesEvidence("javascript:S123\n```diff\n-old\n+new"), {
    passed: false,
    evidence: "1 rule key found"
  });
  assert.deepEqual(sonarFixesEvidence("```diff\n-old\n+new\n```"), {
    passed: false,
    evidence: "0 rule keys found"
  });
});

test("main evaluates a local Sonar gate and ignores plug-test reports", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "judge-check-"));
  const expectedAuthorization = `Basic ${Buffer.from("tok:").toString("base64")}`;
  const server = createServer((request, response) => {
    if (
      request.url.startsWith("/api/qualitygates/project_status") &&
      request.headers.authorization === expectedAuthorization
    ) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ projectStatus: { status: "OK" } }));
      return;
    }
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ errors: [] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const host = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await rm(root, { recursive: true, force: true });
  });

  await Promise.all([
    writeFile(join(root, "sonar-project.properties"), "sonar.projectKey=demo\n", "utf8"),
    mkdir(join(root, "docs")),
    mkdir(join(root, "prompts")),
    mkdir(join(root, "tirion-log")),
    mkdir(join(root, "src", "agents"), { recursive: true }),
    mkdir(join(root, "runs", "shift-1"), { recursive: true }),
    mkdir(join(root, "runs", "plug-x"), { recursive: true })
  ]);
  await Promise.all([
    writeFile(join(root, "docs", "DEMO.md"), "Pull the plug\n", "utf8"),
    writeFile(join(root, "docs", "sonar-fixes.md"), "javascript:S123\n```diff\n-old\n+new\n```\n", "utf8"),
    writeFile(join(root, "src", "agents", "a.mjs"), 'export const ROLE = "a";\n', "utf8"),
    writeFile(
      join(root, "runs", "shift-1", "ledger.json"),
      JSON.stringify({
        item: {
          status: "ready",
          tirion: { sessionId: "session-1" },
          gatekeeper: { verdict: "approve" },
          sonar: { targetGone: true, introduced: [], gateStatus: "OK" }
        }
      }),
      "utf8"
    ),
    writeFile(join(root, "runs", "shift-1", "log.jsonl"), '{"ts":"2025-01-01T00:00:00Z"}\n', "utf8"),
    writeFile(join(root, "runs", "shift-1", "morning-report.md"), "## Rejected by the gate\n", "utf8"),
    writeFile(join(root, "runs", "shift-1", "morning-report.html"), "<p>report</p>\n", "utf8"),
    writeFile(
      join(root, "runs", "plug-x", "ledger.json"),
      JSON.stringify({ fake: { status: "ready" } }),
      "utf8"
    ),
    writeFile(join(root, "runs", "plug-x", "morning-report.md"), "ignored\n", "utf8")
  ]);
  await Promise.all(
    Array.from({ length: 5 }, (_, index) =>
      Promise.all([
        writeFile(join(root, "prompts", `prompt-${index}.md`), "prompt\n", "utf8"),
        writeFile(
          join(root, "tirion-log", `log-${index}.md`),
          index === 0
            ? "tirion: completed in 1s\n# finished run exit 0\n# note: test check failed inside its sandbox\n"
            : "tirion: completed in 1s\n# finished run exit 0\n",
          "utf8"
        )
      ])
    )
  );
  await execFile("git", ["init"], { cwd: root });
  await execFile("git", ["config", "user.name", "Judge Test"], { cwd: root });
  await execFile("git", ["config", "user.email", "judge@example.invalid"], { cwd: root });
  await execFile("git", ["add", "."], { cwd: root });
  await execFile("git", ["commit", "-m", "Fixture\n\nTirion-Session: session-1"], { cwd: root });

  const env = { SONAR_HOST_URL: host, SONAR_TOKEN: "tok", RUNS_DIR: "runs" };
  const output = [];
  const originalLog = console.log;
  console.log = (line) => output.push(line);
  let result;
  try {
    result = await main(["--json"], env, root);
  } finally {
    console.log = originalLog;
  }
  const gate = result.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "SonarQube quality gate");
  const reports = result.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "Morning reports are honest");
  assert.deepEqual(gate, {
    name: "SonarQube quality gate",
    points: 5,
    passed: true,
    earned: 5,
    evidence: "HTTP 200, gate OK"
  });
  assert.equal(reports.evidence, "1 real report (1 plug-test report ignored)");
  assert.deepEqual(JSON.parse(output.join("\n")), result);
  const savedResult = JSON.parse(await readFile(join(root, "runs", "judge-check.json"), "utf8"));
  assert.deepEqual(savedResult, result);
  assert.ok(!JSON.stringify(savedResult).includes(root));
  const ready = result.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "Ready items have complete evidence");
  assert.equal(
    ready.evidence,
    "1 ready items; 0 invalid Tirion session IDs; 0 unapproved Gatekeeper verdicts; 0 targets present; 0 introduced-issue findings; 0 failed gates"
  );
  const completedTranscripts = result.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "Prompts and completed transcripts");
  assert.equal(completedTranscripts.passed, true);
  assert.equal(
    completedTranscripts.evidence,
    "5 transcripts: 5 completed, 0 incomplete, 0 stopped by the operator (reasons recorded); 0 unaccounted"
  );

  console.log = () => {};
  let wrongToken;
  try {
    wrongToken = await main(["--json"], { ...env, SONAR_TOKEN: "wrong" }, root);
  } finally {
    console.log = originalLog;
  }
  const failedGate = wrongToken.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "SonarQube quality gate");
  assert.equal(failedGate.passed, false);
  assert.equal(failedGate.evidence, "HTTP 401, gate unknown (check SONAR_TOKEN)");

  await writeFile(
    join(root, "runs", "shift-1", "log.jsonl"),
    '{"event":"pr.create","draft":true}\n{"event":"pr.create","draft":false}\n',
    "utf8"
  );
  const githubResult = await main(["--json"], { ...env, GITHUB_ENABLED: "1" }, root);
  const prCheck = githubResult.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "No merges and only draft PRs");
  assert.equal(prCheck.passed, false);
  assert.equal(prCheck.evidence, "1 non-draft PR");

  await writeFile(
    join(root, "tirion-log", "log-0.md"),
    "# stopped by the operator: the local server was unavailable\n",
    "utf8"
  );
  const stoppedTranscriptResult = await main(["--json"], env, root);
  const stoppedTranscripts = stoppedTranscriptResult.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "Prompts and completed transcripts");
  assert.equal(stoppedTranscripts.passed, true);
  assert.equal(
    stoppedTranscripts.evidence,
    "5 transcripts: 4 completed, 0 incomplete, 1 stopped by the operator (reasons recorded); 0 unaccounted"
  );

  await writeFile(
    join(root, "tirion-log", "log-0.md"),
    "This prose says completed, but is not a Tirion summary.\n",
    "utf8"
  );
  const transcriptResult = await main(["--json"], env, root);
  const transcripts = transcriptResult.criteria
    .flatMap((criterion) => criterion.checks)
    .find((check) => check.name === "Prompts and completed transcripts");
  assert.equal(transcripts.passed, false);
  assert.equal(
    transcripts.evidence,
    "5 transcripts: 4 completed, 0 incomplete, 0 stopped by the operator (reasons recorded); 1 unaccounted: tirion-log/log-0.md"
  );
});
