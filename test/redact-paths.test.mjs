import assert from "node:assert/strict";
import test from "node:test";
import { redactText } from "../scripts/redact-paths.mjs";

const home = "C:\\Users\\Name";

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
