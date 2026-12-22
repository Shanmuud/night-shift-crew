import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { readFile } from "node:fs/promises";
import { outputSecrets, redact } from "./redact.mjs";

const ISSUE_PAGE_SIZE = 500;
const SCAN_TIMEOUT_MS = 10 * 60 * 1000;
const SEVERITY_ORDER = ["BLOCKER", "CRITICAL", "MAJOR", "MINOR", "INFO"];
const POLL_INTERVAL_MS = 2000;
const require = createRequire(import.meta.url);

export function isTestPath(file) {
  return /(?:(?:^|\/)(?:test|tests|__tests__|spec|fixtures?)(?:\/|$)|\.(?:test|spec)\.[^/]+$)/iu.test(file);
}

function scannerScript() {
  return join(dirname(require.resolve("@sonar/scan/package.json")), "bin", "sonar-scanner.js");
}

function configValue(config, camelName, envName) {
  return config[camelName] ?? process.env[envName];
}

function issueFile(issue) {
  const component = issue.component ?? "";
  const separator = component.indexOf(":");
  return separator === -1 ? component : component.slice(separator + 1);
}

function issueIdentity(issue, fallbackFile = "") {
  return JSON.stringify([issue.rule ?? "", issueFile(issue) || fallbackFile, issue.message ?? ""]);
}

function ledgerIssue(issue) {
  return {
    key: issue.key,
    rule: issue.rule,
    severity: issue.severity,
    line: issue.textRange?.startLine ?? issue.line,
    message: issue.message,
    effort: issue.effort,
    type: issue.type
  };
}

function effortInMinutes(effort) {
  if (typeof effort !== "string") return 0;
  let minutes = 0;
  for (const match of effort.matchAll(/(\d+)\s*(h|min)/gi)) {
    minutes += Number(match[1]) * (match[2].toLowerCase() === "h" ? 60 : 1);
  }
  return minutes;
}

function safeSlug(rule, file) {
  return (
    `${rule}-${file}`
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "sonar-item"
  );
}

function highestSeverity(issues) {
  return issues.reduce((highest, issue) => {
    const currentIndex = SEVERITY_ORDER.indexOf(issue.severity);
    const highestIndex = SEVERITY_ORDER.indexOf(highest);
    return currentIndex !== -1 && (highestIndex === -1 || currentIndex < highestIndex)
      ? issue.severity
      : highest;
  }, "INFO");
}

function addQuery(url, query) {
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(name, String(value));
  }
  return url;
}

function apiUrl(host, pathname, query) {
  const base = host.endsWith("/") ? host : `${host}/`;
  return addQuery(new URL(pathname.replace(/^\//, ""), base), query);
}

function commandResult(run, file, args, options, secrets) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (error, stdout = "", stderr = "") => {
      if (settled) return;
      settled = true;
      if (error) {
        error.message = redact(error.message, secrets);
        error.stdout = redact(stdout, secrets);
        error.stderr = redact(stderr, secrets);
        reject(error);
        return;
      }
      resolve({ stdout: redact(stdout, secrets), stderr: redact(stderr, secrets) });
    };

    try {
      const result = run(file, args, options, done);
      if (result?.then) result.then((value) => done(null, value?.stdout, value?.stderr), done);
    } catch (error) {
      done(error);
    }
  });
}

async function readTaskId(dir) {
  const report = await readFile(join(dir, ".scannerwork", "report-task.txt"), "utf8");
  const taskId = report.match(/^ceTaskId=(.+)$/m)?.[1]?.trim();
  if (!taskId) throw new Error("Sonar scanner did not write ceTaskId to report-task.txt.");
  return taskId;
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function finalTaskStatus(status) {
  return ["SUCCESS", "FAILED", "CANCELED"].includes(status);
}

function createFakeSonar(config) {
  const issueFileName = configValue(config, "fakeSonarIssues", "FAKE_SONAR_ISSUES");
  const issuesPromise = issueFileName
    ? readFile(issueFileName, "utf8").then(JSON.parse)
    : Promise.resolve([]);
  const scans = new Map();

  async function sourceIssues(projectKey) {
    return scans.get(projectKey) ?? issuesPromise;
  }

  return {
    async searchIssues(projectKey) {
      return [...(await sourceIssues(projectKey))];
    },

    async newCodeIssues(projectKey) {
      return [...(await sourceIssues(projectKey))];
    },

    async qualityGate() {
      return { status: "OK", conditions: [] };
    },

    async ruleInfo(ruleKey) {
      return { name: ruleKey, htmlDesc: `Fake description for ${ruleKey}.` };
    },

    async scan({ dir, projectKey }) {
      const delayMs = Number(configValue(config, "fakeSonarDelayMs", "FAKE_SONAR_DELAY_MS") ?? 0);
      if (delayMs > 0) await wait(delayMs);
      const issues = await issuesPromise;
      const remaining = [];
      for (const issue of issues) {
        const lineNumber = issue.textRange?.startLine ?? issue.line;
        const file = issueFile(issue);
        const contents = await readFile(join(dir, file), "utf8");
        const line = contents.split(/\r?\n/)[lineNumber - 1] ?? "";
        if (!line.includes("nightshift-fixed")) remaining.push(issue);
      }
      scans.set(projectKey, remaining);
      return { taskId: "fake", status: "SUCCESS" };
    },

    groupIntoItems,
    compareIssues
  };
}

function groupIntoItems(issues, max) {
  const groups = new Map();
  for (const issue of issues) {
    const file = issueFile(issue);
    if (isTestPath(file)) continue;
    const key = `${issue.rule}\u0000${file}`;
    const group = groups.get(key) ?? { rule: issue.rule, file, issues: [] };
    group.issues.push(issue);
    groups.set(key, group);
  }

  return [...groups.values()]
    .map((group) => {
      const itemIssues = group.issues.slice(0, max);
      return {
        slug: safeSlug(group.rule, group.file),
        rule: group.rule,
        file: group.file,
        issues: itemIssues.map(ledgerIssue),
        effortMin: itemIssues.reduce((total, issue) => total + effortInMinutes(issue.effort), 0),
        severity: highestSeverity(itemIssues)
      };
    })
    .sort(
      (left, right) =>
        right.issues.length - left.issues.length ||
        left.rule.localeCompare(right.rule) ||
        left.file.localeCompare(right.file)
    );
}

function compareIssues(baseline, candidate, item) {
  const candidateIssues = candidate.filter((issue) => !isTestPath(issueFile(issue)));
  const targetCounts = new Map();
  for (const issue of item.issues) {
    const identity = issueIdentity(issue, item.file);
    targetCounts.set(identity, (targetCounts.get(identity) ?? 0) + 1);
  }

  const remaining = [];
  for (const issue of candidateIssues) {
    const identity = issueIdentity(issue);
    const count = targetCounts.get(identity) ?? 0;
    if (count > 0) {
      remaining.push(issue);
      targetCounts.set(identity, count - 1);
    }
  }

  const baselineCounts = new Map();
  for (const issue of baseline) {
    const identity = issueIdentity(issue);
    baselineCounts.set(identity, (baselineCounts.get(identity) ?? 0) + 1);
  }
  const introduced = [];
  for (const issue of candidateIssues) {
    const identity = issueIdentity(issue);
    const count = baselineCounts.get(identity) ?? 0;
    if (count > 0) baselineCounts.set(identity, count - 1);
    else introduced.push(issue);
  }

  return { targetGone: remaining.length === 0, remaining, introduced };
}

/**
 * Create a SonarQube API client and scanner runner.
 * @param {Record<string, unknown>} config Loaded Night Shift configuration.
 * @param {{ fetchImpl?: typeof fetch, run?: typeof execFile }} [dependencies] Network and process dependencies.
 * @returns {{ searchIssues: (projectKey: string) => Promise<object[]>, newCodeIssues: (projectKey: string) => Promise<object[]>, qualityGate: (projectKey: string, branch?: string) => Promise<object>, ruleInfo: (ruleKey: string) => Promise<object>, scan: (options: { dir: string, projectKey: string, branch?: string, projectVersion?: string }) => Promise<{ taskId: string, status: string }>, groupIntoItems: (issues: object[], max: number) => object[], compareIssues: (baseline: object[], candidate: object[], item: { issues: object[] }) => { targetGone: boolean, remaining: object[], introduced: object[] } }} Sonar operations.
 */
export function createSonar(config, { fetchImpl = fetch, run = execFile } = {}) {
  if (config.fakeSonar === true || configValue(config, "fakeSonar", "FAKE_SONAR") === "1") {
    return createFakeSonar(config);
  }

  const host = String(config.sonarHostUrl);
  const token = String(config.sonarToken ?? "");
  const rules = new Map();
  const secrets = outputSecrets(config);

  async function request(pathname, query) {
    const response = await fetchImpl(apiUrl(host, pathname, query), {
      headers: { authorization: `Basic ${Buffer.from(`${token}:`).toString("base64")}` }
    });
    if (response.ok === false) throw new Error(`Sonar API request failed (${response.status}): ${pathname}`);
    return response.json();
  }

  async function findIssues(projectKey, { inNewCodePeriod = false } = {}) {
    const issues = [];
    let page = 1;
    let total = Infinity;
    while (issues.length < total) {
      const result = await request("api/issues/search", {
        componentKeys: projectKey,
        inNewCodePeriod: inNewCodePeriod || undefined,
        resolved: false,
        types: inNewCodePeriod ? undefined : "CODE_SMELL,BUG",
        ps: ISSUE_PAGE_SIZE,
        p: page
      });
      total = result.total ?? 0;
      const pageIssues = result.issues ?? [];
      issues.push(...pageIssues);
      if (pageIssues.length === 0) break;
      page += 1;
    }
    return issues;
  }

  function searchIssues(projectKey) {
    return findIssues(projectKey);
  }

  function newCodeIssues(projectKey) {
    return findIssues(projectKey, { inNewCodePeriod: true });
  }

  async function qualityGate(projectKey, branch) {
    const result = await request("api/qualitygates/project_status", {
      projectKey,
      branch: config.sonarMode === "cloud" ? branch : undefined
    });
    return result.projectStatus;
  }

  async function ruleInfo(ruleKey) {
    if (!rules.has(ruleKey)) {
      const pending = request("api/rules/show", { key: ruleKey }).then((result) => result.rule);
      rules.set(ruleKey, pending);
      pending.catch(() => rules.delete(ruleKey));
    }
    return rules.get(ruleKey);
  }

  async function scan({ dir, projectKey, branch, projectVersion }) {
    const args = [
      `-Dsonar.host.url=${host}`,
      `-Dsonar.projectKey=${projectKey}`,
      `-Dsonar.sources=${config.sonarSources ?? "src"}`,
      "-Dsonar.scm.disabled=true"
    ];
    if (projectVersion) args.push(`-Dsonar.projectVersion=${projectVersion}`);
    if (config.sonarMode === "cloud" && branch) args.push(`-Dsonar.branch.name=${branch}`);
    if (config.sonarOrganization) args.push(`-Dsonar.organization=${config.sonarOrganization}`);
    await commandResult(
      run,
      process.execPath,
      [scannerScript(), ...args],
      {
        cwd: dir,
        env: { ...process.env, SONAR_TOKEN: token },
        timeout: SCAN_TIMEOUT_MS
      },
      secrets
    );

    const taskId = await readTaskId(dir);
    const started = Date.now();
    let status;
    do {
      const result = await request("api/ce/task", { id: taskId });
      status = result.task?.status;
      if (finalTaskStatus(status)) return { taskId, status };
      if (Date.now() - started >= SCAN_TIMEOUT_MS) {
        throw new Error(`Timed out waiting for Sonar compute task ${taskId}.`);
      }
      await wait(Number(config.sonarPollMs ?? POLL_INTERVAL_MS));
    } while (true);
  }

  return { searchIssues, newCodeIssues, qualityGate, ruleInfo, scan, groupIntoItems, compareIssues };
}
