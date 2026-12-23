import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { cmdPath } from "../src/process.mjs";

const execFileAsync = promisify(execFile);

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function homeSpellings(home, shortHome) {
  return [...new Set([home, shortHome].filter(Boolean).flatMap(pathSpellings))];
}

function pathSpellings(home) {
  const backslash = home.replace(/\//g, "\\");
  const forward = backslash.replace(/\\/g, "/");
  const gitBash = forward.replace(/^([a-z]):\//i, (_match, drive) => `/${drive.toLowerCase()}/`);
  return [backslash, forward, gitBash];
}

export function isValidShortHomeSpelling(home, candidate) {
  const homeDrive = home.match(/^([a-z]):/i)?.[1];
  const candidateDrive = candidate.match(/^([a-z]):/i)?.[1];
  return !candidate.includes('"') && homeDrive?.toLowerCase() === candidateDrive?.toLowerCase();
}

function shortHomeSpelling(home) {
  if (process.platform !== "win32") return undefined;
  try {
    const command = `for %I in ("${home}") do @echo %~sI`;
    const shortHome = execFileSync(cmdPath(), ["/d", "/s", "/c", command], {
      encoding: "utf8",
      windowsVerbatimArguments: true
    }).trim();
    return isValidShortHomeSpelling(home, shortHome) && shortHome.toLowerCase() !== home.toLowerCase()
      ? shortHome
      : undefined;
  } catch {
    return undefined;
  }
}

function homePattern(spelling) {
  const separator = spelling.includes("/") ? "/" : "\\";
  const gitBashDrive = spelling.match(/^\/([a-z])\//i)?.[1];
  if (gitBashDrive) {
    const pattern = spelling
      .slice(3)
      .split(separator)
      .map(escapeRegex)
      .join(`${escapeRegex(separator)}+`);
    return `/[${gitBashDrive.toLowerCase()}${gitBashDrive.toUpperCase()}]/+${pattern}(?![A-Za-z0-9_-])`;
  }

  let pattern = spelling
    .split(separator)
    .map(escapeRegex)
    .join(`${escapeRegex(separator)}+`);
  const windowsDrive = spelling.match(/^([a-z]):/i)?.[1];
  if (windowsDrive)
    pattern = `[${windowsDrive.toLowerCase()}${windowsDrive.toUpperCase()}]${pattern.slice(1)}`;
  return `${pattern}(?![A-Za-z0-9_-])`;
}

function redactTextWithCount(text, home, shortHome) {
  let count = 0;
  const redacted = homeSpellings(home, shortHome).reduce((result, spelling) => {
    const expression = new RegExp(homePattern(spelling), "gi");
    const matches = result.match(expression) ?? [];
    count += matches.length;
    return result.replace(expression, "~");
  }, text);
  return { redacted, count };
}

export function redactText(text, home, shortHome) {
  return redactTextWithCount(text, home, shortHome).redacted;
}

function includes(args) {
  const directories = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--include") {
      if (!args[index + 1]) throw new Error("--include requires a directory.");
      directories.push(args[index + 1]);
      index += 1;
    }
  }
  return directories;
}

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? filesUnder(path) : entry.isFile() ? [path] : [];
    })
  );
  return files.flat();
}

async function trackedFiles(root) {
  const { stdout } = await execFileAsync("git", ["ls-files", "-z"], { cwd: root, encoding: "buffer" });
  return stdout
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((file) => resolve(root, file));
}

async function writeAtomic(file, text) {
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  const mode = (await stat(file)).mode;
  try {
    await writeFile(temporary, text, { encoding: "utf8", mode });
    await rename(temporary, file);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

export async function main(args = process.argv.slice(2), root = resolve("."), home = homedir()) {
  const write = args.includes("--write");
  const included = await Promise.all(includes(args).map((directory) => filesUnder(resolve(root, directory))));
  const candidates = new Set([...(await trackedFiles(root)), ...included.flat()]);
  const shortHome = shortHomeSpelling(home);
  let changedFiles = 0;
  let replacements = 0;

  for (const file of candidates) {
    const contents = await readFile(file);
    if (contents.subarray(0, 8_192).includes(0)) continue;
    const original = contents.toString("utf8");
    const { redacted, count } = redactTextWithCount(original, home, shortHome);
    if (redacted === original) continue;
    changedFiles += 1;
    replacements += count;
    console.log(`${relative(root, file).split(sep).join("/")}: ${count} replacements`);
    if (write) await writeAtomic(file, redacted);
  }
  console.log(
    `Total: ${changedFiles} files, ${replacements} replacements${write ? " written" : " (dry run)"}`
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
