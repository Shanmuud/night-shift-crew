import assert from "node:assert/strict";
import test from "node:test";
import { evaluatePlugEvidence, stepStarts } from "../scripts/pull-the-plug.mjs";
import { scoreOmega, scoreWorkTogether } from "../scripts/judge-check.mjs";

test("pull-the-plug helpers identify resume evidence and repeated nodes", () => {
  const before = [{ event: "step.start", slug: "item", node: "sonar_check" }];
  const after = [{ event: "step.start", slug: "item", node: "sonar_check" }];
  const rows = evaluatePlugEvidence({
    before,
    after,
    resume: { slug: "item", step: "sonar_check" },
    slug: "item",
    node: "sonar_check",
    duplicates: [],
    status: "ready"
  });
  assert.equal(stepStarts(before, "item").length, 1);
  assert.ok(rows.every(([, result]) => result));
  const failing = evaluatePlugEvidence({
    before,
    after: [],
    resume: null,
    slug: "item",
    node: "sonar_check",
    duplicates: ["x"],
    status: "queued"
  });
  assert.equal(failing[0][1], false);
  assert.equal(failing[2][1], false);
});

test("Omega scoring covers passing and failing evidence", () => {
  const passing = scoreOmega({
    roles: { count: 3, workflowImports: true },
    histories: { supersteps: 8 },
    plug: { passed: true },
    duplicates: [],
    longest: { durationHours: 6, maxGapMinutes: 15 }
  });
  const failing = scoreOmega({
    roles: { count: 2, workflowImports: false },
    histories: { supersteps: 0 },
    plug: null,
    duplicates: ["repeated"],
    longest: { durationHours: 1, maxGapMinutes: 16 }
  });
  assert.ok(passing.every((item) => item.passed));
  assert.ok(failing.every((item) => !item.passed));
});

test("work-together scoring covers passing and failing evidence", () => {
  const passing = scoreWorkTogether({
    ready: { complete: true, evidence: "1 ready" },
    failed: 0,
    baseline: { issues: 20, items: 10 }
  });
  const failing = scoreWorkTogether({
    ready: { complete: false, evidence: "0 ready" },
    failed: 1,
    baseline: { issues: 0, items: 0 }
  });
  assert.ok(passing.every((item) => item.passed));
  assert.ok(failing.every((item) => !item.passed));
});
