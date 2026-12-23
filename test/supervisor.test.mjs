import assert from "node:assert/strict";
import test from "node:test";
import {
  currentShiftIsRunning,
  exitDescription,
  formatDuration,
  restartDecision,
  shiftHasEnded
} from "../src/supervisor.mjs";

test("restart decisions back off fast failures and reset after a stable run", () => {
  const initial = restartDecision({
    restarts: 0,
    maxRestarts: 20,
    durationMs: 5_000,
    backoffSeconds: 15,
    baseBackoffSeconds: 15
  });
  assert.deepEqual(initial, { restart: true, delaySeconds: 15, nextBackoffSeconds: 30 });
  assert.deepEqual(
    restartDecision({
      restarts: 2,
      maxRestarts: 20,
      durationMs: 5_000,
      backoffSeconds: 300,
      baseBackoffSeconds: 15
    }),
    { restart: true, delaySeconds: 300, nextBackoffSeconds: 300 }
  );

  const stable = restartDecision({
    restarts: 1,
    maxRestarts: 20,
    durationMs: 10 * 60_000 + 1,
    backoffSeconds: 60,
    baseBackoffSeconds: 15
  });
  assert.deepEqual(stable, { restart: true, delaySeconds: 15, nextBackoffSeconds: 15 });
});

test("restart decisions stop at the configured maximum", () => {
  assert.deepEqual(
    restartDecision({
      restarts: 20,
      maxRestarts: 20,
      durationMs: 0,
      backoffSeconds: 15,
      baseBackoffSeconds: 15
    }),
    { restart: false, reason: "maximum restarts reached" }
  );
});

test("supervisor helpers describe exits and ended shifts", () => {
  assert.equal(formatDuration(7_980_000), "2h 13m");
  assert.equal(exitDescription({ code: 1, signal: null }), "code 1");
  assert.equal(exitDescription({ code: null, signal: "SIGTERM" }), "signal SIGTERM");
  assert.equal(shiftHasEnded({ status: "ended" }), true);
  assert.equal(shiftHasEnded({ status: "running" }), false);
  const now = new Date("2026-01-01T12:00:00Z");
  assert.equal(currentShiftIsRunning({ status: "running", endsAt: "2026-01-01T11:59:59Z" }, now), false);
  assert.equal(currentShiftIsRunning({ status: "ended", endsAt: "2026-01-01T13:00:00Z" }, now), false);
  assert.equal(currentShiftIsRunning({ status: "running", endsAt: "2026-01-01T13:00:00Z" }, now), true);
});
