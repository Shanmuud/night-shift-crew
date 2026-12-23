import assert from "node:assert/strict";
import test from "node:test";
import { isTestPath as isSonarTestPath } from "../src/sonar.mjs";
import { isBlockedPath, isTestPath as isScoutTestPath } from "../src/workflows/scout-sweep.mjs";
import { isForbiddenPath } from "../src/workflows/fix-issue.mjs";

const paths = [
  "test/unit/example.js",
  "src/test/example.js",
  "src/example/test",
  "tests/unit/example.js",
  "src/spec/example.js",
  "src/fixture/data.json",
  "src/fixtures/data.json",
  "src/vendor/library.js",
  "src/dist/output.js",
  "src/build/output.js",
  "src/example.test.js",
  "src/example.spec.mjs",
  "package.json",
  "package-lock.json",
  ".env",
  "x.config.js",
  "contest.js",
  "latest/",
  "specification.md",
  "src/testing.js"
];

function expected(matches) {
  return Object.fromEntries(paths.map((path) => [path, matches.includes(path)]));
}

function assertPathMatches(predicate, matches) {
  const expectedMatches = expected(matches);
  for (const path of paths) assert.equal(predicate(path), expectedMatches[path], path);
}

test("Scout blocked-path classification preserves its current path policy", () => {
  assertPathMatches(isBlockedPath, [
    "test/unit/example.js",
    "src/test/example.js",
    "src/example/test",
    "tests/unit/example.js",
    "src/spec/example.js",
    "src/fixture/data.json",
    "src/fixtures/data.json",
    "src/vendor/library.js",
    "src/dist/output.js",
    "src/build/output.js"
  ]);
});

test("Scout test-path classification preserves its current path policy", () => {
  assertPathMatches(isScoutTestPath, [
    "test/unit/example.js",
    "src/test/example.js",
    "src/example/test",
    "tests/unit/example.js",
    "src/spec/example.js",
    "src/fixture/data.json",
    "src/fixtures/data.json",
    "src/example.test.js",
    "src/example.spec.mjs"
  ]);
});

test("Sonar test-path classification preserves its current path policy", () => {
  assertPathMatches(isSonarTestPath, [
    "test/unit/example.js",
    "src/test/example.js",
    "src/example/test",
    "tests/unit/example.js",
    "src/spec/example.js",
    "src/fixture/data.json",
    "src/fixtures/data.json",
    "src/example.test.js",
    "src/example.spec.mjs"
  ]);
});

test("fix guard forbidden-path classification preserves its current path policy", () => {
  assertPathMatches(isForbiddenPath, [
    "test/unit/example.js",
    "src/test/example.js",
    "src/example/test",
    "tests/unit/example.js",
    "src/spec/example.js",
    "src/fixture/data.json",
    "src/fixtures/data.json",
    "package.json",
    "package-lock.json",
    ".env",
    "x.config.js",
    "specification.md",
    "src/testing.js"
  ]);
});

test("fix guard anchors protected file names at the end of a path", () => {
  const oldRegex =
    /(^|\/)(test|tests|spec|fixture|fixtures)|(^|\/)(package(-lock)?\.json|\.env|[^/]+\.config\.[^/]+)$/i;
  const paths = {
    "src/.env.example": false,
    ".envrc": false,
    "package.json.bak": false,
    "src/package.json": true,
    "config/x.config.js": true
  };

  for (const [path, expected] of Object.entries(paths)) {
    assert.equal(oldRegex.test(path), expected, `old regex: ${path}`);
    assert.equal(isForbiddenPath(path), expected, `current regex: ${path}`);
  }
});
