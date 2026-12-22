import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig } from "./config.mjs";
import { createEffects } from "./effects.mjs";
import { createLedger } from "./ledger.mjs";
import { createLessons } from "./lessons.mjs";
import { createLogger } from "./log.mjs";
import { createModel } from "./model.mjs";
import { createSonar } from "./sonar.mjs";
import { readJson } from "./store.mjs";
import { writeMorningReport } from "./report.mjs";
import { runShift } from "./shift.mjs";
import { runScoutSweep } from "./workflows/scout-sweep.mjs";

const HELP = `Usage: node src/cli.mjs <command>

Commands:
  shift             Run or resume the night shift
  scout             Run one Scout sweep
  report [shiftId]  Write the morning report
  status            Show current shift status
  help              Show this help`;

function printHelp() {
  console.log(HELP);
}

async function scout(config) {
  const current = await readJson(join(config.runsDir, "current.json"), null);
  const shiftId = current?.shiftId ?? `scout-${Date.now()}`;
  const shiftDir = join(config.runsDir, shiftId);
  const log = createLogger({ runsDir: config.runsDir, shiftId });
  const ctx = {
    config,
    shiftDir,
    log,
    model: createModel(config),
    sonar: createSonar(config),
    effects: createEffects({ file: join(shiftDir, "effects.jsonl"), log }),
    ledger: createLedger({ file: join(shiftDir, "ledger.json") }),
    lessons: createLessons({ file: join(config.runsDir, "crew-memory.json"), log })
  };
  await runScoutSweep(ctx, 1);
}

async function status(config) {
  const current = await readJson(join(config.runsDir, "current.json"), null);
  if (!current) return console.log("No shift has run yet.");
  const ledger = createLedger({ file: join(config.runsDir, current.shiftId, "ledger.json") });
  const [counts, item] = await Promise.all([ledger.counts(), ledger.inProgress()]);
  const minutes = Math.max(0, Math.round((new Date(current.endsAt) - new Date()) / 60000));
  console.log(`Shift: ${current.shiftId} (${current.status})`);
  console.log(`Counts: ${JSON.stringify(counts)}`);
  console.log(`In progress: ${item ? `${item.slug}, ${item.step ?? "starting"}` : "none"}`);
  console.log(`Time left: ${minutes} minutes`);
}

export async function main(args = process.argv.slice(2), env = process.env) {
  const command = args[0] ?? "help";
  if (command === "help") return printHelp();
  let config;
  try {
    config = loadConfig(env);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  if (command === "shift") return runShift({ config });
  if (command === "scout") return scout(config);
  if (command === "report") {
    const current = await readJson(join(config.runsDir, "current.json"), null);
    const shiftId = args[1] ?? current?.shiftId;
    if (!shiftId) throw new Error("No shift is available for a report.");
    return writeMorningReport({ config, shiftId, model: createModel(config) });
  }
  if (command === "status") return status(config);
  printHelp();
  process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
