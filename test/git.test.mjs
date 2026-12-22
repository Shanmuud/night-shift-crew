import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import {
  commitAll,
  currentBranch,
  diffSummary,
  ensureBranch,
  ensureWorktree,
  findCommitWithTrailer,
  headSha,
  linkNodeModules,
  removeWorktree,
  writePatch
} from "../src/git.mjs";

const execFile = promisify(execFileCallback);

async function git(cwd, args) {
  return execFile("git", args, { cwd });
}

async function createRepository(t) {
  const root = await mkdtemp(join(process.cwd(), ".nightshift-git-"));
  const repo = join(root, "repo");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(repo);
  await git(repo, ["init"]);
  await git(repo, ["config", "user.name", "Night Shift Test"]);
  await git(repo, ["config", "user.email", "test@example.invalid"]);
  await writeFile(join(repo, "README.md"), "initial\n", "utf8");
  await git(repo, ["add", "README.md"]);
  await git(repo, ["commit", "-m", "Initial commit"]);
  return { root, repo, base: await currentBranch(repo) };
}

test("git adapter creates and reuses a worktree", async (t) => {
  const { root, repo, base } = await createRepository(t);
  const worktree = join(root, "worktree");
  const initialSha = await headSha(repo);

  const created = await ensureWorktree({ repo, base, branch: "nightshift/test", dir: worktree });
  assert.deepEqual(created, { dir: worktree, baseSha: initialSha, reused: false });
  assert.equal(await currentBranch(worktree), "nightshift/test");
  assert.deepEqual(await ensureWorktree({ repo, base, branch: "nightshift/test", dir: worktree }), {
    dir: worktree,
    baseSha: initialSha,
    reused: true
  });

  await linkNodeModules(repo, worktree);
  await linkNodeModules(repo, worktree);
  await assert.rejects(stat(join(worktree, "node_modules")), { code: "ENOENT" });
});

test("git adapter summarizes, commits, locates trailers, branches, and writes patches", async (t) => {
  const { root, repo, base } = await createRepository(t);
  const worktree = join(root, "worktree");
  const { baseSha } = await ensureWorktree({ repo, base, branch: "nightshift/test", dir: worktree });
  await writeFile(join(worktree, "README.md"), "changed\n", "utf8");

  const summary = await diffSummary(worktree, baseSha);
  assert.deepEqual(summary.files, [{ path: "README.md", added: 1, removed: 1 }]);
  assert.equal(summary.added, 1);
  assert.equal(summary.removed, 1);
  assert.match(summary.text, /\+changed/);

  await mkdir(join(worktree, "node_modules", "ignored"), { recursive: true });
  await mkdir(join(worktree, "build"), { recursive: true });
  await mkdir(join(worktree, ".scannerwork"), { recursive: true });
  await writeFile(join(worktree, "node_modules", "ignored", "module.js"), "ignored\n", "utf8");
  await writeFile(join(worktree, "build", "output.js"), "ignored\n", "utf8");
  await writeFile(join(worktree, ".scannerwork", "report.txt"), "ignored\n", "utf8");

  const message = "Fix adapter test\n\nNightshift-Issue: trailer-value";
  const commitSha = await commitAll(worktree, message);
  assert.ok(commitSha);
  assert.equal(await commitAll(worktree, message), null);
  const { stdout: committedFiles } = await git(worktree, ["show", "--format=", "--name-only", commitSha]);
  assert.deepEqual(committedFiles.trim().split("\n"), ["README.md"]);
  assert.equal(
    await findCommitWithTrailer(worktree, baseSha, "Nightshift-Issue", "trailer-value"),
    commitSha
  );
  assert.equal(await findCommitWithTrailer(worktree, baseSha, "Nightshift-Issue", "missing"), null);

  await ensureBranch(repo, "ready/test", commitSha);
  await ensureBranch(repo, "ready/test", commitSha);
  const { stdout: readySha } = await git(repo, ["rev-parse", "ready/test"]);
  assert.equal(readySha.trim(), commitSha);

  const patch = join(root, "patches", "test.patch");
  await writePatch(repo, baseSha, commitSha, patch);
  assert.match(await readFile(patch, "utf8"), /Nightshift-Issue: trailer-value/);
});

test("git adapter removes linked worktrees without deleting target dependencies", async (t) => {
  const { root, repo, base } = await createRepository(t);
  const worktree = join(root, "worktree");
  const dependency = join(repo, "node_modules", "pkg", "file.txt");
  await mkdir(dirname(dependency), { recursive: true });
  await writeFile(dependency, "kept\n", "utf8");
  await ensureWorktree({ repo, base, branch: "nightshift/test", dir: worktree });
  await linkNodeModules(repo, worktree);

  await removeWorktree(repo, worktree);
  await assert.rejects(stat(worktree), { code: "ENOENT" });
  assert.equal(await readFile(dependency, "utf8"), "kept\n");
  await removeWorktree(repo, worktree);
  const { stdout } = await git(repo, ["rev-parse", "nightshift/test"]);
  assert.ok(stdout.trim());
});
