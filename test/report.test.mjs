import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import test from "node:test";
import { createModel } from "../src/model.mjs";
import { narrativeSentences, validNarrative, writeMorningReport } from "../src/report.mjs";

function localOperatorTimestamp(instant, offsetSeconds = 0) {
  const date = new Date(new Date(instant).getTime() + offsetSeconds * 1000);
  const pad = (value) => String(value).padStart(2, "0");
  return (
    [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-") +
    ` ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

async function fixture(effects = "", { lastWorkAt = "2025-12-23T01:00:00.000Z", idleTail = [] } = {}) {
  const root = await mkdtemp(join(tmpdir(), "nightshift-report-"));
  const targetRepo = join(root, "target");
  const runsDir = join(root, "runs");
  const shiftId = "coffee";
  const shiftDir = join(runsDir, shiftId);
  await mkdir(join(shiftDir, "ready"), { recursive: true });
  await mkdir(targetRepo);
  await writeFile(join(targetRepo, "package.json"), '{"name":"moment","version":"2.30.1"}\n');
  const patch = join(shiftDir, "ready", "sensitive.patch");
  await writeFile(
    patch,
    [
      "From 1234567890abcdef Mon Sep 17 00:00:00 2001",
      "From: Example Author <author@example.com>",
      "Date: Tue, 23 Dec 2025 00:00:00 +0000",
      "Subject: [PATCH] Fix a",
      "",
      "diff --git a/src/a.js b/src/a.js",
      ...Array.from({ length: 45 }, (_, index) => `+const fixed${index} = true;`)
    ].join("\n")
  );
  const ledger = {
    sensitive: {
      slug: "sensitive",
      status: "ready",
      rule: "javascript:S1",
      ruleName: "Avoid confusing names",
      file: "src/a.js",
      risk: "behaviour-sensitive",
      branch: "nightshift/sensitive",
      patch,
      issues: [{ key: "one" }],
      sonar: { gateStatus: "OK" }
    },
    ordinary: {
      slug: "ordinary",
      status: "ready",
      rule: "javascript:S2",
      ruleName: "Prefer const",
      file: "src/b.js",
      branch: "nightshift/ordinary",
      patch,
      issues: [{ key: "two" }, { key: "three" }],
      sonar: { gateStatus: "OK" }
    },
    rejected: {
      slug: "javascript-s7773-src-lib-moment-get-set.js",
      status: "rejected",
      rule: "javascript:S7773",
      file: "src/lib/moment/get-set.js",
      reasons: [
        "tests failed",
        "Gatekeeper rejected: The diff matches src/lib/moment/get-set.js. No extra files were touched."
      ],
      sonar: {
        targetGone: false,
        introduced: [{ rule: "javascript:S3500", line: 50 }],
        gateStatus: "ERROR"
      }
    },
    failed: { slug: "failed", status: "failed", error: "Timed out while editing." },
    skippedOne: {
      slug: "skipped-one",
      status: "skipped",
      rule: "javascript:S4",
      ruleName: "No eval",
      reason: "Public API needs review."
    },
    skippedTwo: {
      slug: "skipped-two",
      status: "skipped",
      rule: "javascript:S4",
      ruleName: "No eval",
      reason: "Scout did not return a valid verdict."
    },
    skippedThree: {
      slug: "skipped-three",
      status: "skipped",
      rule: "javascript:S5",
      reason: "BLOCKER severity is never unattended."
    }
  };
  await writeFile(join(shiftDir, "ledger.json"), JSON.stringify(ledger));
  await writeFile(
    join(shiftDir, "shift.json"),
    JSON.stringify({ startedAt: "2025-12-22T21:14:00.000Z", endedAt: "2025-12-23T03:44:00.000Z" })
  );
  const log = [
    {
      ts: "2025-12-22T21:14:00.000Z",
      event: "shift.start",
      message: `Starting shift for ${targetRepo.replaceAll("\\", "/")}; home ${homedir().replaceAll("\\", "/")}.`
    },
    { ts: "2025-12-22T22:00:00.000Z", event: "tirion.done", costUsd: 0.2, message: "First run." },
    { ts: "2025-12-22T23:59:45.000Z", event: "supervisor.restart", message: "Restarting.", delaySeconds: 15 },
    {
      ts: "2025-12-23T00:00:00.000Z",
      event: "shift.resume",
      message: "Resuming.",
      slug: "sensitive",
      step: "sonar_check"
    },
    { ts: lastWorkAt, event: "tirion.done", costUsd: 0.22, message: "Second run." },
    ...idleTail,
    { ts: "2025-12-23T03:44:00.000Z", event: "shift.end", message: "Ended." }
  ];
  await writeFile(join(shiftDir, "log.jsonl"), `${log.map(JSON.stringify).join("\n")}\n`);
  await writeFile(join(shiftDir, "effects.jsonl"), effects);
  return { root, runsDir, shiftId, targetRepo };
}

test("narrativeSentences splits prose at terminal punctuation followed by whitespace or the end", () => {
  assert.deepEqual(narrativeSentences("One. Two! Three?"), ["One.", " Two!", " Three?"]);
  assert.deepEqual(narrativeSentences("No end"), ["No end"]);
  assert.deepEqual(narrativeSentences("3.5 is fine. Next."), ["5 is fine.", " Next."]);
  assert.deepEqual(narrativeSentences("Wait... what?"), ["Wait...", " what?"]);
  assert.deepEqual(narrativeSentences(""), []);
  assert.deepEqual(narrativeSentences("a.b. c"), ["b.", " c"]);
});

test("validNarrative requires concise, plain two- or three-sentence prose", () => {
  assert.equal(validNarrative("The crew finished safely. Review the ready fixes first."), true);
  assert.equal(validNarrative("One sentence only."), false);
  assert.equal(validNarrative("The camelCase summary is wrong. Review the ready fixes first."), false);
  assert.equal(validNarrative(`${"Word ".repeat(71)}. Review the ready fixes first.`), false);
  assert.equal(
    validNarrative(
      "The crew left 42 fixes ready and cleared 57 issues, review the behaviour-sensitive fixes first, the one restart was the operator's deliberate pull-the-plug test, 8 fixes refused by the gate, it was killed during tirion_fix and back 17 seconds later."
    ),
    false
  );
});

test("morning report presents audited facts and survives a Reporter failure", async () => {
  const { root, runsDir, shiftId, targetRepo } = await fixture();
  const elsewhere = await mkdtemp(join(tmpdir(), "nightshift-elsewhere-"));
  const originalCwd = process.cwd();
  process.chdir(elsewhere);
  const model = createModel(
    { model: "scripted" },
    {
      scriptedResponder: () => {
        throw new Error("offline");
      }
    }
  );
  let markdownFile;
  let htmlFile;
  try {
    ({ markdownFile, htmlFile } = await writeMorningReport({
      config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
      shiftId,
      model
    }));
  } finally {
    process.chdir(originalCwd);
  }
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  const latest = await readFile(join(runsDir, "latest-report.html"), "utf8");

  assert.match(report, /# Night Shift: moment 2\.30\.1/);
  assert.match(latest, /<base href="coffee\/">/);
  assert.match(latest, /href="ready-fixes\.md">all 2 fixes/);
  assert.doesNotMatch(html, /<base href=/);
  assert.match(report, /Good morning\. While you slept, the crew worked through moment for 6\.5 h\./);
  const headline = [
    "2 fixes ready · 3 Sonar issues cleared · 1 refusal by the gate",
    "· 1 failure · 1 restart · \\$0\\.42 Tirion · nothing merged"
  ].join(" ");
  assert.match(report, new RegExp(headline));
  assert.match(html, /Good morning\. 2 fixes are waiting for you\./);
  assert.match(html, /<div class="tile"><b>2<\/b>fixes ready<\/div>/);
  assert.match(html, /<div class="tile"><b>1<\/b>refused<\/div>/);
  assert.match(html, /<div class="tile"><b>0<\/b>new Sonar issues from ready fixes<\/div>/);
  assert.match(html, /<div class="tile"><b>\$0\.42<\/b>Tirion cost<\/div>/);
  assert.match(html, /<svg class="night-timeline"/);
  assert.equal((html.match(/class="timeline-dot /g) ?? []).length, 4);
  assert.match(html, /class="timeline-dot [^"]+"[^>]*cy="56" r="4\.5"/);
  assert.match(html, /class="timeline-dot [^"]+"[^>]*cy="74" r="4\.5"/);
  assert.match(
    html,
    /<g class="restart"><line x1="\d+" y1="30" x2="\d+" y2="82"\/><text [^>]*>crash .* · back in 15 s<\/text><\/g>/
  );
  const restartFontSize = Number.parseFloat(
    html.match(/\.night-timeline \.restart text\{font-size:([0-9]{1,4}(?:\.[0-9]{1,4})?)px;/)?.[1] ?? "NaN"
  );
  assert.ok(restartFontSize >= 12);
  assert.match(html, /class="outcome-bar"/);
  assert.ok(html.indexOf("What went wrong") < html.indexOf("Needs you"));
  assert.match(html, /href="morning-report\.md"/);
  assert.match(html, /href="\.\.\/operator-notes\.md"/);
  assert.match(report, /- \[ \] src\/a\.js: Avoid confusing names ⚠/);
  assert.match(report, /git -C <target> diff main\.\.\.ready\/sensitive/);
  const readyFixes = await readFile(join(runsDir, shiftId, "ready-fixes.md"), "utf8");
  assert.match(readyFixes, /<runs>\/coffee\/ready\/sensitive\.patch/);
  assert.doesNotMatch(report, /(?:^|\s)\.\.\//m);
  assert.ok(!report.split(/\s+/).some(isAbsolute));
  assert.doesNotMatch(report, new RegExp(root.replaceAll("\\", "\\\\")));
  assert.ok(!html.includes(targetRepo));
  assert.ok(!html.includes(homedir()));
  assert.match(
    report,
    /Killed at .* during the SonarQube check of sensitive\. Back in 15 s and resumed at that step; the cut-off SonarQube check ran again from its start\. Completed steps redone: none \(0 duplicate effects\)\./
  );
  assert.match(
    html,
    /Killed at .* during the SonarQube check of sensitive\. Back in 15 s and resumed at that step; the cut-off SonarQube check ran again from its start\. Completed steps redone: none \(0 duplicate effects\)\./
  );
  assert.match(report, /- No eval \(javascript:S4\): 2 skipped\. e\.g\. "Public API needs review\."/);
  assert.match(
    report,
    /- BLOCKER severity is never unattended\. \(javascript:S5\): 1 skipped\. e\.g\. "BLOCKER severity is never unattended\."/
  );
  assert.match(report, /3 fixes scanned by SonarQube: 2 gate OK, 1 gate ERROR/);
  assert.match(report, /## Best catch of the night/);
  assert.match(report, /Sonar found 1 new issue \(javascript:S3500, line 50\); gate ERROR\./);
  assert.match(report, /## Rejected by the gate/);
  assert.match(
    report,
    /\*\*javascript-s7773-src-lib-moment-get-set\.js\*\*: The test suite failed; the Sonar issue was still there after the fix; Sonar found 1 new issue \(javascript:S3500, line 50\); the quality gate failed\. Gatekeeper: "The diff matches src\/lib\/moment\/get-set\.js\."/
  );
  assert.match(report, /Read these first \(1 behaviour-sensitive, marked ⚠\):/);
  assert.match(report, /The rest are mechanical:/);
  assert.doesNotMatch(report, /the diff touched files outside src\/lib\/moment\/get-set\.js/);
  assert.match(report, /## Failures and restarts/);
  const needsYou = report.split("## Rejected by the gate")[0];
  assert.equal((needsYou.match(/src\/a\.js/g) ?? []).length, 1);
  assert.match(needsYou, /Prefer const \(javascript:S2\): 1 fixes;/);
  assert.match(report, /2 fixes are ready; read the 1 marked ⚠ first\./);
  assert.match(report, /The gate refused 1\./);
  assert.match(report, /The one restart was a crash: back in 15 s, no finished work redone\./);
  assert.ok(html.indexOf("What went wrong") < html.indexOf("Needs you"));
  assert.equal((html.match(/class="rule-group"/g) ?? []).length, 1);
  assert.match(
    html,
    /<div class="ready-row"><input type="checkbox" aria-label="Review src\/a\.js"> <code class="ready-file">src\/<wbr>a\.js<\/code><span class="plain-rule">Avoid confusing names<\/span><span class="risk">⚠ behaviour-sensitive<\/span><details><summary>details<\/summary><div class="ready-detail"><p><code>git -C &lt;target&gt; diff main\.\.\.ready\/sensitive<\/code><\/p><p>Patch: <a href="ready\/sensitive\.patch">ready\/sensitive\.patch<\/a><\/p>/
  );
  assert.doesNotMatch(html, /<runs>|Patch: [A-Z]:|Patch: ~\\/);
  assert.match(
    html,
    /<details class="patch-preview"><summary>Gatekeeper's note and patch<\/summary><p>Gatekeeper's note: No Gatekeeper note recorded\.<\/p><pre>diff --git a\/src\/a\.js b\/src\/a\.js/
  );
  assert.doesNotMatch(html, /<details class="patch-preview" open/);
  assert.doesNotMatch(html, /From: /);
  assert.doesNotMatch(html, /From 1234567890abcdef/);
  assert.doesNotMatch(html, />\s*- /);
  const preview = html.match(
    /<details class="patch-preview"><summary>Gatekeeper's note and patch<\/summary><p>Gatekeeper's note: No Gatekeeper note recorded\.<\/p><pre>([\s\S]*?)<\/pre>/
  )?.[1];
  assert.equal(preview?.split("\n").length, 40);
  assert.match(
    html,
    /<details class="rule-group"><summary>Prefer const \(javascript:S2\): 1 fixes; 0 of 1 have the Sonar issue gone and gate OK\./
  );
});

test("morning report flags ready fixes whose base moved after verification", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const ledgerFile = join(shiftDir, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  ledger.sensitive.baseMoved = true;
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first. Check the verified fixes." }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  const readyFixes = await readFile(join(shiftDir, "ready-fixes.md"), "utf8");
  const warning = "base moved since this was verified: rebase and re-run tests";

  assert.match(report, new RegExp(warning));
  assert.match(html, new RegExp(warning));
  assert.match(readyFixes, new RegExp(warning));
});

test("morning report exposes recovered errors and uses fallback patch paths", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const ledgerFile = join(shiftDir, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  ledger.sensitive.patch = "~\\.t3\\projects\\ready\\sensitive.patch";
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const logFile = join(shiftDir, "log.jsonl");
  const log = (await readFile(logFile, "utf8")).trim().split("\n").map(JSON.parse);
  log.splice(-1, 0, {
    ts: "2025-12-23T01:30:00.000Z",
    event: "item.error",
    slug: "javascript-s7773-src-lib-moment-get-set.js",
    message: "Issue javascript-s7773-src-lib-moment-get-set.js failed at step 7/8 sonar_check: fetch failed"
  });
  log.splice(-1, 0, {
    ts: "2025-12-23T01:30:01.000Z",
    event: "item.error",
    slug: "javascript-s7773-src-lib-moment-get-set.js",
    message: "Issue javascript-s7773-src-lib-moment-get-set.js failed at step 7/8 sonar_check"
  });
  await writeFile(logFile, `${log.map(JSON.stringify).join("\n")}\n`);
  let request;
  const model = createModel(
    { model: "scripted" },
    {
      scriptedResponder: (received) => {
        request = received;
        return "The crew retried a transient error. Review the ready fixes first.";
      }
    }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  const readyFixes = await readFile(join(shiftDir, "ready-fixes.md"), "utf8");
  const recovered =
    /Recovered: javascript-s7773-src-lib-moment-get-set\.js hit a transient error at the SonarQube check \("fetch failed"\); the shift retried it \(final status: rejected\)\./;

  assert.match(report, /1 transient error recovered/);
  assert.match(report, recovered);
  assert.match(
    html,
    /Recovered: javascript-s7773-src-lib-moment-get-set\.js hit a transient error at the SonarQube check \(&quot;fetch failed&quot;\); the shift retried it \(final status: rejected\)\./
  );
  const reporterInput = JSON.parse(request.messages.at(-1).content);
  assert.equal(reporterInput["transient errors recovered"], 1);
  assert.match(reporterInput.restarts[0], /during the SonarQube check/);
  assert.doesNotMatch(reporterInput.restarts[0], /sonar_check/);
  assert.match(report, /git -C <target> branch --list "ready\/\*"/);
  assert.match(report, /git -C <target> diff --stat main\.\.\.ready\/<slug>/);
  assert.doesNotMatch(report, /xargs|for-each-ref/);
  assert.match(html, /git -C &lt;target&gt; branch --list &quot;ready\/\*&quot;/);
  assert.match(readyFixes, /git -C <target> diff --stat main\.\.\.ready\/<slug>/);
  assert.match(readyFixes, /Patch: <runs>\/coffee\/ready\/sensitive\.patch/);
  assert.match(html, /Patch: <a href="ready\/sensitive\.patch">ready\/sensitive\.patch<\/a>/);
  assert.doesNotMatch(html, /Patch: &lt;runs&gt;|Patch: ~\\/);
  assert.match(html, /diff --git a\/src\/a\.js b\/src\/a\.js/);
  assert.doesNotMatch(report, /\n{3,}/);
  assert.match(report, /\n\n## Needs you/);
});

test("morning report makes ready work concise and distinguishes refusal and restart facts", async () => {
  const { root, runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const ledgerFile = join(shiftDir, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  for (const item of Object.values(ledger)) {
    if (item.status === "ready") {
      item.sonar.targetGone = true;
      item.tests = { passed: true };
    }
  }
  ledger.sensitiveTwo = {
    ...ledger.sensitive,
    slug: "sensitive-two",
    file: "src/c.js",
    patch: join(shiftDir, "ready", "sensitive-two.patch")
  };
  ledger.mechanicalTwo = {
    ...ledger.ordinary,
    slug: "mechanical-two",
    file: "src/d.js",
    issues: [{ key: "four" }],
    tests: { passed: true },
    sonar: { targetGone: true, gateStatus: "OK" }
  };
  ledger.mechanicalThree = {
    ...ledger.ordinary,
    slug: "mechanical-three",
    rule: "javascript:S3",
    ruleName: "Use strict equality",
    file: "src/e.js",
    issues: [{ key: "five" }],
    tests: { passed: true },
    sonar: { targetGone: true, gateStatus: "OK" }
  };
  ledger.noChange = {
    slug: "no-change",
    status: "rejected",
    file: "src/no-change.js",
    reasons: ["No change was committed."]
  };
  ledger.gatekeeperOnly = {
    slug: "gatekeeper-only",
    status: "rejected",
    file: "src/gatekeeper.js",
    reasons: ["Gatekeeper rejected: This changes the public result for empty input. Keep the old result."],
    sonar: { targetGone: true, introduced: [], gateStatus: "OK" },
    tests: { passed: true }
  };
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const logFile = join(shiftDir, "log.jsonl");
  const log = (await readFile(logFile, "utf8")).trim().split("\n").map(JSON.parse);
  log.pop();
  log.push(
    { ts: "2025-12-23T01:00:00.000Z", event: "supervisor.restart", message: "Restarting." },
    { ts: "2025-12-23T01:00:15.000Z", event: "shift.resume", slug: "ordinary", step: "verify" },
    { ts: "2025-12-23T03:44:00.000Z", event: "shift.end", message: "Ended." }
  );
  await writeFile(logFile, `${log.map(JSON.stringify).join("\n")}\n`);
  const restartInstant = "2025-12-22T23:59:45.000Z";
  await writeFile(
    join(runsDir, "operator-notes.md"),
    `- ${localOperatorTimestamp(restartInstant, -600)} operator: hard-killed a chaos test too early.\n` +
      `- ${localOperatorTimestamp(restartInstant, -60)} operator: ran the chaos test and hard-killed the crew process.\n`
  );
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the sensitive fixes first." }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  const readyFixes = await readFile(join(shiftDir, "ready-fixes.md"), "utf8");

  assert.match(html, /⚠ 1 failed the tests · 1 where Tirion made no change · 1 Gatekeeper veto\./);
  assert.match(report, /Review 5 ready fixes \(6 Sonar issues\)\. Nothing is merged; you decide\./);
  assert.match(
    report,
    /- Prefer const \(javascript:S2\): 2 fixes; tests passed, Sonar issue gone and gate OK for all 2\./
  );
  assert.match(
    report,
    /- Use strict equality \(javascript:S3\): 1 fixes; tests passed, Sonar issue gone and gate OK for all 1\./
  );
  assert.match(report, /\[all 5 fixes\]\(ready-fixes\.md\)/);
  assert.match(html, /href="ready-fixes\.md">all 5 fixes/);
  assert.equal((html.match(/class="ready-row" open/g) ?? []).length, 0);
  assert.equal((html.match(/<div class="ready-row">/g) ?? []).length, 2);
  assert.equal((html.match(/<span class="risk">⚠ behaviour-sensitive<\/span>/g) ?? []).length, 2);
  const needsYou = report.split("## Rejected by the gate")[0];
  const sensitiveFiles = ["src/a.js", "src/c.js"];
  const sensitiveCount = sensitiveFiles.reduce(
    (count, file) => count + (needsYou.match(new RegExp(file, "g")) ?? []).length,
    0
  );
  const mechanicalCount = [...needsYou.matchAll(/\): (\d+) fixes;/g)].reduce(
    (count, match) => count + Number(match[1]),
    0
  );
  assert.equal(sensitiveCount + mechanicalCount, 5);
  assert.match(readyFixes, /Branch: ready\/sensitive/);
  assert.match(readyFixes, /Gatekeeper note:/);
  assert.match(
    report,
    /3 refused: 1 by the test suite, 1 where Tirion made no change, 1 by the Gatekeeper after every automatic check passed\. Nothing refused was shipped\./
  );
  assert.match(report, /Tirion made no change, so there was nothing to check\./);
  assert.match(
    report,
    /Every automatic check passed \(tests, Sonar issue gone, gate OK\), but the Gatekeeper agent refused it\./
  );
  assert.match(report, /Deliberate pull-the-plug test \(see operator notes\):/);
  assert.equal((report.match(/Deliberate pull-the-plug test/g) ?? []).length, 1);
});

test("HTML report uses natural singular and plural refusal labels", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const ledgerFile = join(runsDir, shiftId, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  for (let index = 2; index <= 3; index += 1) {
    ledger[`tests-${index}`] = {
      slug: `tests-${index}`,
      status: "rejected",
      file: `src/tests-${index}.js`,
      reasons: ["tests failed"]
    };
  }
  for (let index = 1; index <= 3; index += 1) {
    ledger[`no-change-${index}`] = {
      slug: `no-change-${index}`,
      status: "rejected",
      file: `src/no-change-${index}.js`,
      reasons: ["No change was committed."]
    };
  }
  for (let index = 1; index <= 2; index += 1) {
    ledger[`gatekeeper-${index}`] = {
      slug: `gatekeeper-${index}`,
      status: "rejected",
      file: `src/gatekeeper-${index}.js`,
      reasons: ["Gatekeeper rejected: Behaviour needs review."]
    };
  }
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first." }
  );
  const { htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const html = await readFile(htmlFile, "utf8");

  assert.match(html, /⚠ 3 failed the tests · 3 where Tirion made no change · 2 Gatekeeper vetoes\./);
  assert.doesNotMatch(html, /faileds|vetos/);
});

test("morning report reports an idle tail after item work ends", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture("", { lastWorkAt: "2025-12-23T01:44:00.000Z" });
  let request;
  const model = createModel(
    { model: "scripted" },
    {
      scriptedResponder: (received) => {
        request = received;
        return "The shift ended safely.";
      }
    }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  const sentence =
    "Worked for 4.5 h; idle for the last 2 h: nothing left that the Scout judged safe to try unattended. The crew kept its heartbeat and rescanned every 10 min.";

  assert.match(report, new RegExp(sentence.replaceAll(/[.]/g, "\\$&")));
  assert.match(html, new RegExp(sentence.replaceAll(/[.]/g, "\\$&")));
  assert.equal(JSON.parse(request.messages.at(-1).content)["idle time"], sentence);
});

test("morning report keeps an idle tail through Scout sweeps and heartbeats", async () => {
  const idleTail = [
    { ts: "2025-12-23T02:29:00.000Z", event: "heartbeat", message: "Still watching." },
    {
      ts: "2025-12-23T02:30:00.000Z",
      event: "step.start",
      message: "step 1/5 fetch_issues",
      node: "fetch_issues"
    },
    { ts: "2025-12-23T02:31:00.000Z", event: "step.start", message: "step 2/5 prefilter", node: "prefilter" },
    { ts: "2025-12-23T02:32:00.000Z", event: "step.start", message: "step 3/5 facts", node: "facts" },
    { ts: "2025-12-23T02:33:00.000Z", event: "step.start", message: "step 4/5 scout", node: "scout" },
    { ts: "2025-12-23T02:34:00.000Z", event: "step.start", message: "step 5/5 enqueue", node: "enqueue" },
    { ts: "2025-12-23T02:35:00.000Z", event: "item.skipped", slug: "skipped-one", message: "Skipped." },
    { ts: "2025-12-23T03:29:00.000Z", event: "heartbeat", message: "Still watching." }
  ];
  const { runsDir, shiftId, targetRepo } = await fixture("", {
    lastWorkAt: "2025-12-23T01:44:00.000Z",
    idleTail
  });
  const model = createModel({ model: "scripted" }, { scriptedResponder: () => "The shift ended safely." });
  const { markdownFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 45 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const sentence =
    "Worked for 4.5 h; idle for the last 2 h: nothing left that the Scout judged safe to try unattended. The crew kept its heartbeat and rescanned every 45 min.";

  assert.match(report, new RegExp(sentence.replaceAll(/[.]/g, "\\$&")));
});

test("morning report omits idle time when item work reaches the shift end", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture("", { lastWorkAt: "2025-12-23T03:44:00.000Z" });
  const model = createModel({ model: "scripted" }, { scriptedResponder: () => "The shift ended safely." });
  const { markdownFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");

  assert.doesNotMatch(report, /idle for the last/);
});

test("morning report identifies duplicate effects by key in restart facts", async () => {
  const effects = [
    { key: "sensitive:commit:1", status: "done" },
    { key: "sensitive:commit:1", status: "done" },
    { key: "ordinary:commit:1", status: "done" },
    { key: "ordinary:commit:1", status: "done" }
  ]
    .map(JSON.stringify)
    .join("\n");
  const { runsDir, shiftId, targetRepo } = await fixture(`${effects}\n`);
  let request;
  const model = createModel(
    { model: "scripted" },
    {
      scriptedResponder: (received) => {
        request = received;
        return "The shift resumed safely.";
      }
    }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main" },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  const sentence = "Completed steps redone: 2 (duplicate effects: sensitive:commit:1, ordinary:commit:1).";

  assert.match(report, new RegExp(sentence.replaceAll(/[().]/g, "\\$&")));
  assert.doesNotMatch(sentence, /none/);
  assert.match(request.messages.at(-1).content, new RegExp(sentence.replaceAll(/[().]/g, "\\$&")));
  assert.match(
    html,
    /Completed steps redone: 2 \(duplicate effects: sensitive:commit:1, ordinary:commit:1\)\./
  );
});

test("morning report includes valid operator checks and ignores malformed ones", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first. Check refusals." }
  );
  await writeFile(
    join(shiftDir, "combined-check.json"),
    JSON.stringify({
      by: "operator",
      checkedAt: "2025-12-23T04:00:00.000Z",
      patchesApplied: 42,
      patchesTotal: 42,
      tests: { tests: 3871, assertions: 162849, failed: 0 },
      sonar: { removed: 57, added: 0 }
    })
  );
  let result = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  let report = await readFile(result.markdownFile, "utf8");
  let html = await readFile(result.htmlFile, "utf8");
  assert.match(
    report,
    /Operator check after the shift: all 42 patches applied together — 3,871 tests pass \(162,849 assertions\); 57 Sonar issues removed, 0 added\./
  );
  assert.match(html, /Operator check after the shift: all 42 patches applied together/);

  await writeFile(join(shiftDir, "combined-check.json"), "not json");
  result = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  report = await readFile(result.markdownFile, "utf8");
  assert.doesNotMatch(report, /Operator check after the shift/);
});

test("morning report renders operator reviews and prioritizes hard catches", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const ledgerFile = join(shiftDir, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  ledger.gatekeeperOne = {
    slug: "gatekeeper-one",
    status: "rejected",
    file: "src/gatekeeper-one.js",
    reasons: ["Gatekeeper rejected: This only changes formatting."],
    sonar: { targetGone: true, introduced: [], gateStatus: "OK" },
    tests: { passed: true }
  };
  ledger.gatekeeperTwo = {
    slug: "gatekeeper-two",
    status: "rejected",
    file: "src/gatekeeper-two.js",
    reasons: ["Gatekeeper rejected: This preserves the result."],
    sonar: { targetGone: true, introduced: [], gateStatus: "OK" },
    tests: { passed: true }
  };
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first. Check the hard finding." }
  );
  let result = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  let report = await readFile(result.markdownFile, "utf8");
  assert.match(report, /Sonar found 1 new issue[\s\S]*Gatekeeper veto after every automatic check passed/);
  assert.doesNotMatch(report, /Operator review after the shift|Checked after the shift/);

  await writeFile(
    join(shiftDir, "operator-review.json"),
    JSON.stringify({
      "gatekeeper-one": { verdict: "over-cautious", note: "Same <output> & safe." },
      "gatekeeper-two": { verdict: "over-cautious", note: "No behaviour changed." }
    })
  );
  result = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  report = await readFile(result.markdownFile, "utf8");
  const html = await readFile(result.htmlFile, "utf8");
  assert.doesNotMatch(report, /gatekeeper-one\.js: Gatekeeper veto/);
  assert.match(
    report,
    /Checked after the shift: both Gatekeeper-only vetoes were over-cautious; the changes were behaviour-identical\. Cost: 2 good fixes held back for a human\./
  );
  assert.match(report, /Operator review after the shift: over-cautious veto — Same <output> & safe\./);
  assert.match(
    html,
    /Operator review after the shift: over-cautious veto — Same &lt;output&gt; &amp; safe\./
  );

  await writeFile(join(shiftDir, "operator-review.json"), JSON.stringify([]));
  result = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  report = await readFile(result.markdownFile, "utf8");
  assert.match(report, /Sonar found 1 new issue[\s\S]*Gatekeeper veto after every automatic check passed/);
  assert.doesNotMatch(report, /Operator review after the shift|Checked after the shift/);

  await writeFile(
    join(shiftDir, "operator-review.json"),
    JSON.stringify({ "gatekeeper-one": { verdict: "over-cautious", note: "Safe." } })
  );
  result = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  report = await readFile(result.markdownFile, "utf8");
  assert.match(report, /1 of 2 Gatekeeper-only vetoes were over-cautious after review\./);
});

test("morning report summarizes one over-cautious Gatekeeper-only veto", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const ledgerFile = join(shiftDir, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  ledger.rejected.reasons = ["Gatekeeper rejected: This is behaviour-identical."];
  ledger.rejected.sonar = { targetGone: true, introduced: [], gateStatus: "OK" };
  ledger.rejected.tests = { passed: true };
  await writeFile(ledgerFile, JSON.stringify(ledger));
  await writeFile(
    join(shiftDir, "operator-review.json"),
    JSON.stringify({
      "javascript-s7773-src-lib-moment-get-set.js": { verdict: "over-cautious", note: "Same result." }
    })
  );
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first. Check the refusal." }
  );
  const { markdownFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  assert.match(
    report,
    /Checked after the shift: the Gatekeeper-only veto was over-cautious; the change was behaviour-identical\. Cost: 1 good fix held back for a human\./
  );
});

test("morning report renders backticked Gatekeeper quote text as escaped code in HTML", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const ledgerFile = join(runsDir, shiftId, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  ledger.rejected.file = "src/<script>alert(1)</script>.js";
  ledger.failed.slug = "<script>alert(2)</script>";
  ledger.rejected.reasons = [
    "Gatekeeper rejected: Guard `isNaN(m[key])` and `<img src=x onerror=alert(1)>` before indexing."
  ];
  ledger.rejected.sonar = { targetGone: true, introduced: [], gateStatus: "OK" };
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first. Check the Gatekeeper finding." }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");

  assert.match(report, /`isNaN\(m\[key\]\)`/);
  assert.match(html, /<code>isNaN\(m\[key\]\)<\/code>/);
  assert.match(html, /<code>&lt;img src=x onerror=alert\(1\)&gt;<\/code>/);
  assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/);
  assert.match(html, /src\/&lt;script&gt;alert\(1\)&lt;\/script&gt;\.js/);
  assert.match(html, /&lt;script&gt;alert\(2\)&lt;\/script&gt;: Timed out while editing\./);
  assert.doesNotMatch(html, /(?:src|href)="https?:/);
});

test("morning report omits best catches when nothing was rejected", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const ledgerFile = join(runsDir, shiftId, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  delete ledger.rejected;
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "Review the ready fixes first. No refusals remain." }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");
  assert.doesNotMatch(report, /Best catch of the night/);
  assert.doesNotMatch(html, /Best catch of the night/);
  assert.doesNotMatch(report, /Operator check after the shift/);
});

test("morning report falls back to concise facts for a run-on Reporter note", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const shiftDir = join(runsDir, shiftId);
  const ledgerFile = join(shiftDir, "ledger.json");
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  ledger.ordinary.risk = "behaviour-sensitive";
  for (const item of Object.values(ledger)) {
    if (item.status === "ready") {
      item.tests = { passed: true };
      item.sonar = { targetGone: true, gateStatus: "OK" };
    }
  }
  for (let index = 3; index <= 42; index += 1) {
    ledger[`ready-${index}`] = {
      ...ledger.ordinary,
      slug: `ready-${index}`,
      file: `src/${index}.js`,
      risk: index <= 13 ? "behaviour-sensitive" : undefined,
      tests: { passed: true },
      sonar: { targetGone: true, gateStatus: "OK" }
    };
  }
  for (let index = 2; index <= 8; index += 1) {
    ledger[`rejected-${index}`] = {
      slug: `rejected-${index}`,
      status: "rejected",
      file: `src/rejected-${index}.js`,
      reasons: index <= 3 ? ["Gatekeeper rejected: This changes behaviour."] : ["No change was committed."],
      tests: index <= 3 ? { passed: true } : undefined,
      sonar: index <= 3 ? { targetGone: true, gateStatus: "OK" } : undefined
    };
  }
  await writeFile(ledgerFile, JSON.stringify(ledger));
  const restartInstant = "2025-12-22T23:59:45.000Z";
  await writeFile(
    join(runsDir, "operator-notes.md"),
    `- ${localOperatorTimestamp(restartInstant, -45)} operator: deliberate pull-the-plug test.\n`
  );
  const logFile = join(shiftDir, "log.jsonl");
  const log = (await readFile(logFile, "utf8")).trim().split("\n").map(JSON.parse);
  log.find((entry) => entry.event === "shift.resume").ts = "2025-12-23T00:00:02.000Z";
  await writeFile(logFile, `${log.map(JSON.stringify).join("\n")}\n`);
  const model = createModel(
    { model: "scripted" },
    {
      scriptedResponder: () =>
        "The crew left 42 fixes ready and cleared 57 issues, review the behaviour-sensitive fixes first, the one restart was the operator's deliberate pull-the-plug test, 8 fixes refused by the gate, it was killed during tirion_fix and back 17 seconds later."
    }
  );
  const { markdownFile, htmlFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main", rescanMinutes: 10 },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");
  const html = await readFile(htmlFile, "utf8");

  assert.match(
    report,
    /42 fixes are ready; read the 13 marked ⚠ first\. The gate refused 8, including 2 Gatekeeper vetoes after every automatic check passed\. The one restart was the deliberate pull-the-plug test: back in 17 s, no finished work redone\./
  );
  assert.equal((html.match(/class="ready-row" open/g) ?? []).length, 0);
  assert.equal((html.match(/<div class="ready-row">/g) ?? []).length, 13);
  assert.equal((html.match(/<span class="risk">⚠ behaviour-sensitive<\/span>/g) ?? []).length, 13);
  assert.ok(report.indexOf("Sonar found 1 new issue") < report.indexOf("Gatekeeper veto after"));
});

test("morning report replaces invalid Reporter prose with the deterministic handover", async () => {
  const { runsDir, shiftId, targetRepo } = await fixture();
  const model = createModel(
    { model: "scripted" },
    { scriptedResponder: () => "The camelCase summary is wrong. One. Two. Three." }
  );
  const { markdownFile } = await writeMorningReport({
    config: { runsDir, targetRepo, targetBase: "main" },
    shiftId,
    model
  });
  const report = await readFile(markdownFile, "utf8");

  assert.match(report, /2 fixes are ready; read the 1 marked ⚠ first\./);
  assert.match(report, /The gate refused 1\./);
  assert.match(report, /The one restart was a crash: back in 15 s, no finished work redone\./);
  assert.doesNotMatch(report, /camelCase/);
});
