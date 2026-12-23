import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { candidateFacts } from "../src/workflows/scout-sweep.mjs";
import { resetDirtyBaseWorktree } from "../src/workflows/fix-issue.mjs";

const exec = promisify(execFileCallback);

async function git(cwd, args) {
  return exec("git", args, { cwd });
}

test("a dirty base worktree is reset and reported before Tirion resumes", async (t) => {
  const root = await mkdtemp(join(process.cwd(), ".nightshift-reset-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await git(root, ["init"]);
  await git(root, ["config", "user.name", "Test"]);
  await git(root, ["config", "user.email", "test@example.invalid"]);
  await writeFile(join(root, "a.js"), "const value = 1;\n", "utf8");
  await git(root, ["add", "."]);
  await git(root, ["commit", "-m", "base"]);
  const { stdout } = await git(root, ["rev-parse", "HEAD"]);
  await writeFile(join(root, "a.js"), "const value = 2;\n", "utf8");
  await writeFile(join(root, "untracked.js"), "temporary\n", "utf8");
  const events = [];
  assert.equal(
    await resetDirtyBaseWorktree({
      worktree: root,
      baseSha: stdout.trim(),
      slug: "item",
      log: async (...event) => events.push(event)
    }),
    true
  );
  assert.equal((await readFile(join(root, "a.js"), "utf8")).replaceAll("\r\n", "\n"), "const value = 1;\n");
  await assert.rejects(readFile(join(root, "untracked.js")), { code: "ENOENT" });
  assert.equal(events[0][1], "worktree.reset");
});

test("Scout reads every declarator in a multiline var statement", async (t) => {
  const root = await mkdtemp(join(process.cwd(), ".nightshift-scout-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "src"));
  const declaration = [
    "var match1 = /\\d/, // 0 - 9",
    "  match2 = /\\d,\\d/,",
    "  match3 = /[(),;]/,",
    "  regexes;",
    "",
    "regexes = {};"
  ].join("\n");
  await writeFile(join(root, "src", "regex.js"), declaration, "utf8");
  const facts = await candidateFacts(root, {
    rule: "js:S6861",
    file: "src/regex.js",
    issues: [{ line: 1 }]
  });
  assert.equal(facts.namesUnknown, undefined);
  assert.deepEqual(
    facts.exportedNames.map(({ name }) => name),
    ["match1", "match2", "match3", "regexes"]
  );
  assert.equal(facts.exportedNames.find(({ name }) => name === "match2").reassigned, false);
  assert.equal(facts.exportedNames.find(({ name }) => name === "regexes").reassigned, true);
});
