import { lstat, mkdir, rmdir, symlink, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { execFile as execFileCallback } from "node:child_process";

const execFile = promisify(execFileCallback);
const PATCH_TEXT_LIMIT = 20_000;
const EXCLUDED_PATHS = ["node_modules", "build", ".scannerwork"];

function isExcludedPath(path) {
  return path.split(/[\\/]/).some((part) => EXCLUDED_PATHS.includes(part));
}

async function runGit(cwd, args) {
  return execFile(process.env.GIT_BIN ?? "git", args, { cwd, maxBuffer: 10 * 1024 * 1024 });
}

async function createDirectoryLink(target, destination) {
  try {
    await symlink(resolve(target), destination, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (process.platform !== "win32" || error.code !== "EPERM") throw error;
    await execFile("cmd", ["/c", "mklink", "/J", destination, resolve(target)]);
  }
}

async function pathExists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function branchSha(repo, name) {
  try {
    const { stdout } = await runGit(repo, ["rev-parse", "--verify", `refs/heads/${name}`]);
    return stdout.trim();
  } catch (error) {
    if (error.code === 128) return null;
    throw error;
  }
}

async function worktreeBranch(dir) {
  try {
    return await currentBranch(dir);
  } catch (error) {
    if (error.code === 128) return null;
    throw error;
  }
}

function escapedExpression(value) {
  const specialCharacters = new Set(["\\", "^", "$", ".", "*", "+", "?", "(", ")", "[", "]", "{", "}", "|"]);
  return [...value]
    .map((character) => (specialCharacters.has(character) ? `\\${character}` : character))
    .join("");
}

function numberFromNumstat(value) {
  return value === "-" ? 0 : Number(value);
}

/**
 * Return the SHA of HEAD in a Git working tree.
 * @param {string} dir Git working tree directory.
 * @returns {Promise<string>} HEAD SHA.
 */
export async function headSha(dir) {
  const { stdout } = await runGit(dir, ["rev-parse", "HEAD"]);
  return stdout.trim();
}

export async function revisionSha(dir, ref) {
  const { stdout } = await runGit(dir, ["rev-parse", ref]);
  return stdout.trim();
}

export async function resetWorktree(dir, baseSha) {
  await runGit(dir, ["reset", "--hard", baseSha]);
  await runGit(dir, ["clean", "-fd"]);
}

export async function worktreeIsDirty(dir) {
  const { stdout } = await runGit(dir, ["status", "--porcelain"]);
  return Boolean(stdout.trim());
}

export async function removeBranch(repo, name) {
  await runGit(repo, ["branch", "-D", name]);
}

export async function removeOrphanBaseBranches(repo, hasInProgressItems) {
  if (hasInProgressItems) return;
  const { stdout } = await runGit(repo, ["branch", "--list", "nightshift/base-*"]);
  const branches = stdout
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\*\s*/, ""))
    .filter(Boolean);
  const { stdout: worktreeText } = await runGit(repo, ["worktree", "list", "--porcelain"]);
  const worktrees = worktreeText.split(/\r?\n\r?\n/).map((block) => block.split(/\r?\n/));
  for (const branch of branches) {
    const worktree = worktrees.find((lines) => lines.includes(`branch refs/heads/${branch}`));
    const directory = worktree?.find((line) => line.startsWith("worktree "))?.slice("worktree ".length);
    if (directory) await removeWorktree(repo, directory);
    await runGit(repo, ["branch", "-D", branch]);
  }
}

/**
 * Return the checked-out branch name in a Git working tree.
 * @param {string} dir Git working tree directory.
 * @returns {Promise<string>} Branch name.
 */
export async function currentBranch(dir) {
  const { stdout } = await runGit(dir, ["branch", "--show-current"]);
  return stdout.trim();
}

/**
 * Create an issue worktree at a branch, or reuse the matching existing worktree.
 * @param {{ repo: string, base: string, branch: string, dir: string }} options Worktree details.
 * @returns {Promise<{ dir: string, baseSha: string, reused: boolean }>} Worktree state.
 */
export async function ensureWorktree({ repo, base, branch, dir }) {
  const baseSha = (await runGit(repo, ["rev-parse", base])).stdout.trim();
  if ((await pathExists(dir)) && (await worktreeBranch(dir)) === branch) {
    return { dir, baseSha, reused: true };
  }

  await runGit(repo, ["worktree", "prune"]);
  await mkdir(dirname(dir), { recursive: true });
  await runGit(repo, ["worktree", "add", "-B", branch, dir, base]);
  return { dir, baseSha, reused: false };
}

/**
 * Link the target repository's dependencies into a worktree when available.
 * @param {string} repo Target repository directory.
 * @param {string} dir Worktree directory.
 * @returns {Promise<void>}
 */
export async function linkNodeModules(repo, dir) {
  const target = join(repo, "node_modules");
  const destination = join(dir, "node_modules");
  if (!(await pathExists(target)) || (await pathExists(destination))) return;

  await createDirectoryLink(target, destination);
}

/**
 * Remove a node_modules link without traversing into its target.
 * @param {string} dir Worktree directory.
 * @returns {Promise<void>}
 */
export async function unlinkNodeModules(dir) {
  const destination = join(dir, "node_modules");
  let info;
  try {
    info = await lstat(destination);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if (!info.isSymbolicLink()) return;

  try {
    await unlink(destination);
  } catch (error) {
    if (error.code !== "EPERM" && error.code !== "EISDIR") throw error;
    await rmdir(destination);
  }
}

/**
 * Find the newest commit after a base ref with an exact trailer line.
 * @param {string} dir Git working tree directory.
 * @param {string} base Exclusive base revision.
 * @param {string} trailer Trailer name.
 * @param {string} value Trailer value.
 * @returns {Promise<string | null>} Matching commit SHA, if any.
 */
export async function findCommitWithTrailer(dir, base, trailer, value) {
  const { stdout } = await runGit(dir, ["log", "--format=%H%x00%B%x00", `${base}..HEAD`]);
  const records = stdout.split("\0");
  const trailerLine = new RegExp(
    `(?:^|\\r?\\n)${escapedExpression(trailer)}: ${escapedExpression(value)}(?:\\r?\\n|$)`
  );

  for (let index = 0; index + 1 < records.length; index += 2) {
    const sha = records[index].trim();
    if (sha && trailerLine.test(records[index + 1])) return sha;
  }
  return null;
}

/**
 * Stage permitted changes and create one commit, if there is anything to commit.
 * @param {string} dir Git working tree directory.
 * @param {string} message Commit message.
 * @returns {Promise<string | null>} New commit SHA, or null when unchanged.
 */
export async function commitAll(dir, message) {
  await runGit(dir, ["add", "--all"]);
  const { stdout } = await runGit(dir, ["diff", "--cached", "--name-only", "-z"]);
  const excluded = stdout.split("\0").filter(isExcludedPath);
  if (excluded.length) await runGit(dir, ["restore", "--staged", "--", ...excluded]);
  try {
    await runGit(dir, ["diff", "--cached", "--quiet"]);
    return null;
  } catch (error) {
    if (error.code !== 1) throw error;
  }
  await runGit(dir, ["commit", "-m", message]);
  return headSha(dir);
}

/**
 * Summarize all working-tree changes compared with a base revision.
 * @param {string} dir Git working tree directory.
 * @param {string} base Base revision.
 * @returns {Promise<{ files: Array<{ path: string, added: number, removed: number }>, added: number, removed: number, text: string }>} Diff summary.
 */
export async function diffSummary(dir, base) {
  const [{ stdout: numstat }, { stdout: text }] = await Promise.all([
    runGit(dir, ["diff", "--numstat", base, "--"]),
    runGit(dir, ["diff", base, "--"])
  ]);
  const files = numstat
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [added, removed, ...path] = line.split("\t");
      return { path: path.join("\t"), added: numberFromNumstat(added), removed: numberFromNumstat(removed) };
    });
  const added = files.reduce((total, file) => total + file.added, 0);
  const removed = files.reduce((total, file) => total + file.removed, 0);
  return { files, added, removed, text: text.slice(0, PATCH_TEXT_LIMIT) };
}

/**
 * Create or move a local branch to a revision, avoiding an unnecessary ref update.
 * @param {string} repo Git repository directory.
 * @param {string} name Branch name.
 * @param {string} sha Revision for the branch tip.
 * @returns {Promise<void>}
 */
export async function ensureBranch(repo, name, sha) {
  const targetSha = (await runGit(repo, ["rev-parse", sha])).stdout.trim();
  if ((await branchSha(repo, name)) === targetSha) return;
  await runGit(repo, ["branch", "-f", name, targetSha]);
}

/**
 * Write the commits from base through sha as an email-style Git patch.
 * @param {string} repo Git repository directory.
 * @param {string} base Exclusive base revision.
 * @param {string} sha Inclusive target revision.
 * @param {string} outFile Patch destination path.
 * @returns {Promise<void>}
 */
export async function writePatch(repo, base, sha, outFile) {
  const { stdout } = await runGit(repo, ["format-patch", "--stdout", `${base}..${sha}`]);
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, stdout, "utf8");
}

/**
 * Remove a linked worktree while retaining its local branch.
 * @param {string} repo Git repository directory.
 * @param {string} dir Worktree directory.
 * @returns {Promise<void>}
 */
export async function removeWorktree(repo, dir) {
  if (!(await pathExists(dir))) {
    await runGit(repo, ["worktree", "prune"]);
    return;
  }

  const targetNodeModules = join(repo, "node_modules");
  const hadTargetNodeModules = await pathExists(targetNodeModules);
  await unlinkNodeModules(dir);
  try {
    await runGit(repo, ["worktree", "remove", "--force", dir]);
  } finally {
    if (hadTargetNodeModules && !(await pathExists(targetNodeModules))) {
      throw new Error(`Target dependencies disappeared while removing worktree: ${targetNodeModules}`);
    }
  }
  await runGit(repo, ["worktree", "prune"]);
}
