import { join } from "node:path";
import { ensureBaseline } from "./baseline.mjs";
import { createEffects } from "./effects.mjs";
import { createLedger } from "./ledger.mjs";
import { createLessons } from "./lessons.mjs";
import { createLogger } from "./log.mjs";
import { createModel } from "./model.mjs";
import { createSonar } from "./sonar.mjs";
import { readJson, readJsonl, writeJsonAtomic } from "./store.mjs";
import { outputSecrets, redact } from "./redact.mjs";
import { runFixIssue } from "./workflows/fix-issue.mjs";
import { runScoutSweep } from "./workflows/scout-sweep.mjs";
import { removeOrphanBaseBranches } from "./git.mjs";
import { writeMorningReport } from "./report.mjs";

const MINUTE = 60_000;

export function shiftIdFor(date) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function isTransient(error) {
  return /timeout|scanner|network|fetch|econn|tirion/i.test(error.message);
}

function sleepUntil(now, target, sleep) {
  return sleep(Math.max(0, target - now().getTime()));
}

export async function loadShift(config, now) {
  const currentFile = join(config.runsDir, "current.json");
  const current = await readJson(currentFile, null);
  if (current?.status === "running") {
    return { ...current, resumed: true, afterEnd: new Date(current.endsAt) <= now() };
  }
  const startedAt = now().toISOString();
  return {
    shiftId: shiftIdFor(new Date(startedAt)),
    startedAt,
    endsAt: new Date(new Date(startedAt).getTime() + config.shiftHours * 60 * MINUTE).toISOString(),
    status: "running",
    resumed: false
  };
}

function buildContext(config, shiftId, log) {
  const shiftDir = join(config.runsDir, shiftId);
  return {
    config,
    shiftDir,
    log,
    effects: createEffects({ file: join(shiftDir, "effects.jsonl"), log }),
    ledger: createLedger({ file: join(shiftDir, "ledger.json") }),
    sonar: createSonar(config),
    model: createModel(config),
    lessons: createLessons({ file: join(config.runsDir, "crew-memory.json"), log }),
    hooks: config.hooks
  };
}

async function persistShift(ctx, state) {
  await writeJsonAtomic(join(ctx.shiftDir, "shift.json"), state);
}

async function resumeLog(ctx, state) {
  const item = await ctx.ledger.inProgress();
  const log = await readJsonl(join(ctx.shiftDir, "log.jsonl"));
  const stopped = log.findLast((entry) => entry.event === "shift.stop");
  const reason = stopped
    ? `after a stop at ${new Date(stopped.ts).toLocaleTimeString()}`
    : "after a stop with no stop line, the process was killed";
  const step = item ? ` at ${item.slug} at step ${item.stepIndex ?? "?"}/8 (${item.step ?? "unknown"})` : "";
  const restart = {
    at: stopped?.ts ?? null,
    resumedAt: new Date().toISOString(),
    slug: item?.slug,
    step: item?.step
  };
  state.restarts = [...(state.restarts ?? []), restart];
  await ctx.log("shift", "shift.resume", `Picked up again ${reason}. Resuming${step}.`, {
    slug: item?.slug,
    step: item?.step
  });
}

async function heartbeat(ctx, state, now) {
  const counts = await ctx.ledger.counts();
  await ctx.log("shift", "heartbeat", "Shift heartbeat.", {
    counts,
    attempted: state.attempted,
    timeLeftMinutes: Math.max(0, Math.round((new Date(state.endsAt) - now()) / MINUTE))
  });
  state.lastHeartbeatAt = now().toISOString();
}

function sweepDue(state, config, now) {
  return !state.lastSweepAt || now() - new Date(state.lastSweepAt) >= config.rescanMinutes * MINUTE;
}

const WORKFLOW_STEPS = [
  "prepare_worktree",
  "brief",
  "tirion_fix",
  "commit",
  "verify",
  "sonar_check",
  "review",
  "decide"
];

export function workflowFailure(result, config, stepTotal = 8) {
  const failed = result.steps?.find((step) => step.error) ?? {};
  const node = failed.nodeId ?? failed.id ?? "unknown";
  const recordedIndex = result.steps?.findIndex((step) => step === failed) ?? -1;
  const stepIndex = WORKFLOW_STEPS.indexOf(node) + 1 || recordedIndex + 1 || 1;
  const error = redact(
    String(failed.error?.message ?? failed.error ?? result.error?.message ?? "Issue workflow failed."),
    outputSecrets(config)
  ).slice(0, 300);
  return { error, failedStep: { node, stepIndex, stepTotal } };
}

async function runItem(ctx, state, item, now) {
  const started = now().getTime();
  try {
    const result = await runFixIssue(ctx, item);
    if (result.status !== "succeeded") {
      const failure = workflowFailure(result, ctx.config);
      throw Object.assign(
        new Error(
          `Issue ${item.slug} failed at step ${failure.failedStep.stepIndex}/8 ${failure.failedStep.node}: ${failure.error}`
        ),
        failure
      );
    }
  } catch (error) {
    const failure = error.failedStep ? error : { error: error.message, failedStep: null };
    await ctx.log("shift", "item.error", error.message, { slug: item.slug });
    const current = await ctx.ledger.get(item.slug);
    const retry = isTransient(error) && current.attempt < ctx.config.maxAttempts;
    await ctx.ledger.setStatus(item.slug, retry ? "queued" : "failed", {
      error: failure.error,
      failedStep: failure.failedStep
    });
  }
  state.attempts = (state.attempts ?? 0) + 1;
  state.attemptedSlugs ??= [];
  if (!state.attemptedSlugs.includes(item.slug)) state.attemptedSlugs.push(item.slug);
  state.attempted = state.attemptedSlugs.length;
  if (ctx.hooks?.afterItem) await ctx.hooks.afterItem({ item, state });
  const floor = ctx.config.minMinutesPerIssue * MINUTE;
  await sleepUntil(now, started + floor, ctx.sleep);
}

async function chooseWork(ctx, state, now) {
  const inProgress = await ctx.ledger.inProgress();
  if (inProgress) return { type: "item", item: inProgress };
  const queued = await ctx.ledger.nextQueued();
  if (!state.lastSweepAt || sweepDue(state, ctx.config, now) || (!queued && state.lastSweepNew)) {
    return { type: "sweep" };
  }
  if (queued && state.attempted < ctx.config.maxIssues) return { type: "item", item: queued };
  return { type: "idle" };
}

export async function finishPastEndWork(ctx, state, now, stop, execute = runItem) {
  const items = (await ctx.ledger.all()).filter((item) => item.status === "in_progress");
  for (const item of items) {
    let current = item;
    while (!stop.requested && ["in_progress", "queued"].includes(current.status)) {
      if (current.status === "queued") {
        current = await ctx.ledger.setStatus(current.slug, "in_progress", {
          attempt: Number(current.attempt ?? 0) + 1
        });
      }
      await execute(ctx, state, current, now);
      await persistShift(ctx, state);
      current = await ctx.ledger.get(current.slug);
    }
  }
}

async function executeTurn(ctx, state, now) {
  const work = await chooseWork(ctx, state, now);
  if (work.type === "sweep") {
    await runScoutSweep(ctx, (state.sweeps ?? 0) + 1);
    state.sweeps = (state.sweeps ?? 0) + 1;
    state.lastSweepAt = now().toISOString();
    state.lastSweepNew = Boolean(await ctx.ledger.nextQueued());
    state.idleLogged = false;
    return;
  }
  if (work.type === "item") {
    const item = work.item;
    if (item.status === "queued")
      await ctx.ledger.setStatus(item.slug, "in_progress", { attempt: Number(item.attempt ?? 0) + 1 });
    await runItem(ctx, state, await ctx.ledger.get(item.slug), now);
    state.idleLogged = false;
    return;
  }
  if (!state.idleLogged) await ctx.log("shift", "idle", "No work is currently queued.");
  state.idleLogged = true;
  const next = Math.min(
    new Date(state.endsAt).getTime(),
    new Date(state.lastHeartbeatAt ?? 0).getTime() + ctx.config.heartbeatMinutes * MINUTE,
    new Date(state.lastSweepAt ?? 0).getTime() + ctx.config.rescanMinutes * MINUTE
  );
  await sleepUntil(now, next, ctx.sleep);
}

export async function runShift({
  config,
  now = () => new Date(),
  sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
}) {
  const current = await loadShift(config, now);
  const log = createLogger({ runsDir: config.runsDir, shiftId: current.shiftId, echo: config.echo ?? true });
  const ctx = buildContext(config, current.shiftId, log);
  ctx.sleep = sleep;
  const active = (await ctx.ledger.all()).some((item) => item.status === "in_progress");
  await removeOrphanBaseBranches(config.targetRepo, active);
  const state = {
    ...(await readJson(join(ctx.shiftDir, "shift.json"), {})),
    ...current,
    attempted: (await readJson(join(ctx.shiftDir, "shift.json"), {})).attempted ?? 0,
    restarts: (await readJson(join(ctx.shiftDir, "shift.json"), {})).restarts ?? []
  };
  await writeJsonAtomic(join(config.runsDir, "current.json"), current);
  if (current.resumed) {
    await resumeLog(ctx, state);
    if (current.afterEnd) {
      const item = await ctx.ledger.inProgress();
      const message = item
        ? `Restarted after the shift's end time: finishing ${item.slug} before wrapping up.`
        : "Restarted after the shift's end time: no in-progress work remains; wrapping up.";
      await log("shift", "shift.after_end", message, { slug: item?.slug });
    }
  } else
    await log(
      "shift",
      "shift.start",
      `Starting shift for ${config.targetRepo}; model ${config.model}; Sonar ${config.sonarHostUrl}; ${config.shiftHours} hours.`
    );
  const stop = { requested: false };
  const requestStop = () => {
    stop.requested = true;
  };
  process.once("SIGINT", requestStop);
  process.once("SIGTERM", requestStop);
  ctx.baseline = await ensureBaseline(ctx);
  if (current.afterEnd) await finishPastEndWork(ctx, state, now, stop);
  while (!current.afterEnd && !stop.requested && now() < new Date(state.endsAt)) {
    try {
      if (
        !state.lastHeartbeatAt ||
        now() - new Date(state.lastHeartbeatAt) >= config.heartbeatMinutes * MINUTE
      ) {
        await heartbeat(ctx, state, now);
      }
      await executeTurn(ctx, state, now);
      await persistShift(ctx, state);
    } catch (error) {
      await log("shift", "loop.error", error.message);
      await sleep(MINUTE);
    }
  }
  process.removeListener("SIGINT", requestStop);
  process.removeListener("SIGTERM", requestStop);
  if (stop.requested) {
    await log("shift", "shift.stop", "Shift stopped; it will resume on the next start.");
    await persistShift(ctx, state);
    process.exitCode = 130;
    return state;
  }
  state.endedAt = now().toISOString();
  state.status = "ended";
  await log("shift", "shift.end", "Shift complete.");
  await persistShift(ctx, state);
  await writeMorningReport({ config, shiftId: state.shiftId, model: ctx.model });
  await writeJsonAtomic(join(config.runsDir, "current.json"), { ...current, status: "ended" });
  return state;
}
