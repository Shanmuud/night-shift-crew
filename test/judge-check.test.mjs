import assert from "node:assert/strict";
import test from "node:test";
import { demoHasPlug, gateEvidence, sonarFixesEvidence } from "../scripts/judge-check.mjs";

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

test("demo shot list accepts spaced and hyphenated plug instructions only", () => {
  assert.equal(demoHasPlug("Pull the plug"), true);
  assert.equal(demoHasPlug("pull-the-plug"), true);
  assert.equal(demoHasPlug("unplug"), false);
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
  assert.deepEqual(sonarFixesEvidence("```diff\n-old\n+new\n```"), {
    passed: false,
    evidence: "0 rule keys found"
  });
});
