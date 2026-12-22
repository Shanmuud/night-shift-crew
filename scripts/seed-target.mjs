import { access, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "./lib/process.mjs";

const DEFAULT_REPO = "https://github.com/moment/moment.git";
const DEFAULT_REF = "2.30.1";

function argument(args, name, fallback) {
  const index = args.indexOf(name);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function command(file, args, cwd) {
  const result = await run(file, args, { cwd });
  if (result.code !== 0) throw new Error(result.stderr || `${file} failed.`);
}

export async function main(args = process.argv.slice(2), env = process.env) {
  const destination = resolve(env.TARGET_REPO ?? "workspace/target");
  const repo = argument(args, "--repo", DEFAULT_REPO);
  const ref = argument(args, "--ref", DEFAULT_REF);
  if (!(await exists(destination))) {
    await mkdir(dirname(destination), { recursive: true });
    await command("git", ["clone", "--depth", "1", "--branch", ref, repo, destination]);
  } else {
    console.log(`Reusing existing target at ${destination}.`);
  }
  await command("git", ["checkout", "-B", "main", ref], destination);
  await command(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["install", "--ignore-scripts"],
    destination
  );
  await command(
    "git",
    ["config", "--local", "--add", "exclude.file", ".git/info/exclude"],
    destination
  ).catch(() => undefined);
  const exclude = resolve(destination, ".git", "info", "exclude");
  const result = await run("git", ["-C", destination, "check-ignore", ".scannerwork"]);
  if (result.code !== 0) {
    const { appendFile } = await import("node:fs/promises");
    await appendFile(exclude, "\n.scannerwork/\n", "utf8");
  }
  console.log(`Target ready: ${destination}`);
  console.log("Next: start SonarQube with node scripts/sonar-up.mjs, then run npm run shift.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
