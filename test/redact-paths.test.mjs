import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { isValidShortHomeSpelling, main, redactText } from "../scripts/redact-paths.mjs";

const execFile = promisify(execFileCallback);

const home = "C:\\Users\\Name";

test("isValidShortHomeSpelling rejects quoted and wrong-drive command output", () => {
  assert.equal(isValidShortHomeSpelling(home, "C:\\Users\\ABCDEF~1"), true);
  assert.equal(isValidShortHomeSpelling(home, 'C:"\\Users\\ABCDEF~1"'), false);
  assert.equal(isValidShortHomeSpelling(home, "D:\\Users\\ABCDEF~1"), false);
});

test("redactText replaces every home path spelling used in evidence", () => {
  const text = [
    "C:\\Users\\Name\\run.log",
    "C:\\\\Users\\\\Name\\\\run.log",
    "c:/Users/Name/run.log",
    "/c/Users/Name/run.log"
  ].join("\n");
  assert.equal(text.includes("C:\\Users\\Name"), true);
  assert.equal(redactText(text, home), "~\\run.log\n~\\\\run.log\n~/run.log\n~/run.log");
});

test("redactText replaces a path inside a sentence", () => {
  assert.equal(
    redactText("See C:\\Users\\Name\\evidence.json for details.", home),
    "See ~\\evidence.json for details."
  );
});

test("redactText replaces explicitly supplied Windows short home spellings", () => {
  const shortHome = "C:\\Users\\ABCDEF~1";
  const text = [
    "c:\\users\\abcdef~1\\AppData\\Local\\Temp\\plug.log",
    "C:/Users/ABCDEF~1/AppData/Local/Temp/plug.log",
    "/c/Users/ABCDEF~1/AppData/Local/Temp/plug.log",
    '{"cwd":"C:\\\\Users\\\\ABCDEF~1\\\\AppData"}'
  ].join("\n");
  const expected = [
    "~\\AppData\\Local\\Temp\\plug.log",
    "~/AppData/Local/Temp/plug.log",
    "~/AppData/Local/Temp/plug.log",
    '{"cwd":"~\\\\AppData"}'
  ].join("\n");
  assert.equal(redactText(text, home, shortHome), expected);
});

test("redactText leaves text without a matching path byte-for-byte unchanged", () => {
  const text = "No operator path is present.\n";
  assert.equal(redactText(text, home), text);
});

test("redactText handles escaped home paths and home boundaries", () => {
  assert.equal(
    redactText('prompt \\"@C:\\\\\\\\Users\\\\\\\\Name\\\\\\\\.t3', home),
    'prompt \\"@~\\\\\\\\.t3'
  );
  assert.equal(redactText('{"cwd":"C:\\\\Users\\\\Name"}', home), '{"cwd":"~"}');
  assert.equal(redactText("C:\\\\Users\\\\Name", home), "~");
  assert.equal(redactText("C:\\\\Users\\\\Name2", home), "C:\\\\Users\\\\Name2");
});

test("redactText does not replace a longer path that merely starts with the home folder", () => {
  const text = "C:\\Users\\NameSuffix\\evidence.json";
  assert.equal(redactText(text, home), text);
});

test("main previews, includes, and redacts text files without changing binary files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "redact-paths-"));
  const fakeHome = "C:\\Users\\Fake";
  const textFile = join(root, "tracked.txt");
  const binaryFile = join(root, "tracked.bin");
  const includedFile = join(root, "extra", "untracked.txt");
  t.after(() => rm(root, { recursive: true, force: true }));

  await execFile("git", ["init"], { cwd: root });
  await execFile("git", ["config", "user.name", "Redact Test"], { cwd: root });
  await execFile("git", ["config", "user.email", "redact@example.invalid"], { cwd: root });
  const originalText = "backslash C:\\Users\\Fake\\one\\nforward c:/Users/Fake/two\\n";
  const originalIncluded = "extra C:\\Users\\Fake\\three\\n";
  const originalBinary = Buffer.concat([
    Buffer.from("before C:\\Users\\Fake\\four", "utf8"),
    Buffer.from([0]),
    Buffer.from("after")
  ]);
  await writeFile(textFile, originalText, { encoding: "utf8", mode: 0o744 });
  await writeFile(binaryFile, originalBinary);
  await mkdir(join(root, "extra"));
  await writeFile(includedFile, originalIncluded, "utf8");
  await execFile("git", ["add", "tracked.txt", "tracked.bin"], { cwd: root });
  await execFile("git", ["commit", "-m", "Add files"], { cwd: root });
  const textMode = (await stat(textFile)).mode;

  const printed = [];
  const originalLog = console.log;
  console.log = (line) => printed.push(line);
  try {
    await main([], root, fakeHome);
  } finally {
    console.log = originalLog;
  }
  assert.deepEqual(printed, ["tracked.txt: 2 replacements", "Total: 1 files, 2 replacements (dry run)"]);
  assert.equal(await readFile(textFile, "utf8"), originalText);
  assert.deepEqual(await readFile(binaryFile), originalBinary);

  const includedPrinted = [];
  console.log = (line) => includedPrinted.push(line);
  try {
    await main(["--include", "extra"], root, fakeHome);
  } finally {
    console.log = originalLog;
  }
  assert.ok(includedPrinted.includes("extra/untracked.txt: 1 replacements"));

  console.log = () => {};
  try {
    await main(["--write", "--include", "extra"], root, fakeHome);
  } finally {
    console.log = originalLog;
  }
  assert.equal(await readFile(textFile, "utf8"), "backslash ~\\one\\nforward ~/two\\n");
  assert.equal(await readFile(includedFile, "utf8"), "extra ~\\three\\n");
  assert.deepEqual(await readFile(binaryFile), originalBinary);
  assert.equal((await stat(textFile)).mode, textMode);
  await assert.rejects(() => main(["--include"], root, fakeHome), {
    message: "--include requires a directory."
  });
});
