import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { request } from "node:http";
import { fileURLToPath } from "node:url";
import { run, sleep } from "./lib/process.mjs";

const CONTAINER = "nightshift-sonar";
const IMAGE = "sonarqube:community";
const HOST = "http://localhost:9000";

function option(args, name) {
  return args.includes(name);
}

function api(path, { method = "GET", username, password, form } = {}) {
  return new Promise((resolve, reject) => {
    const body = form ? new URLSearchParams(form).toString() : "";
    const headers = body
      ? { "content-type": "application/x-www-form-urlencoded", "content-length": body.length }
      : {};
    if (username)
      headers.authorization = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
    const call = request(new URL(path, HOST), { method, headers }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        text += chunk;
      });
      response.on("end", () => {
        if (response.statusCode >= 200 && response.statusCode < 300) resolve(text ? JSON.parse(text) : {});
        else reject(new Error(`SonarQube API ${method} ${path} failed (${response.statusCode}).`));
      });
    });
    call.on("error", reject);
    if (body) call.write(body);
    call.end();
  });
}

async function ensureContainer() {
  const inspected = await run("docker", ["container", "inspect", CONTAINER]);
  if (inspected.code === 0) {
    const state = JSON.parse(inspected.stdout)[0]?.State;
    if (!state?.Running) await run("docker", ["start", CONTAINER]);
    return;
  }
  const created = await run("docker", [
    "run",
    "-d",
    "--name",
    CONTAINER,
    "-p",
    "9000:9000",
    "-e",
    "SONAR_ES_BOOTSTRAP_CHECKS_DISABLE=true",
    "-v",
    "nightshift-sonar-data:/opt/sonarqube/data",
    "-v",
    "nightshift-sonar-extensions:/opt/sonarqube/extensions",
    "--restart",
    "unless-stopped",
    IMAGE
  ]);
  if (created.code !== 0) throw new Error(created.stderr || "Docker could not start SonarQube.");
}

async function waitForUp() {
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    try {
      if ((await api("/api/system/status")).status === "UP") return;
    } catch {
      // SonarQube is still starting.
    }
    await sleep(2_000);
  }
  throw new Error("Timed out waiting for SonarQube to become UP.");
}

async function createToken(password) {
  try {
    await api("/api/users/change_password", {
      method: "POST",
      username: "admin",
      password: "admin",
      form: { login: "admin", previousPassword: "admin", password }
    });
  } catch {
    // The instance was already initialized with the configured password.
  }
  const name = `nightshift-${randomBytes(6).toString("hex")}`;
  const result = await api("/api/user_tokens/generate", {
    method: "POST",
    username: "admin",
    password,
    form: { name, type: "GLOBAL_ANALYSIS_TOKEN" }
  });
  return result.token;
}

export async function main(args = process.argv.slice(2), env = process.env) {
  await ensureContainer();
  console.log("Waiting for SonarQube at http://localhost:9000...");
  await waitForUp();
  console.log("SonarQube is UP.");
  if (!option(args, "--token")) return;
  const password = env.SONAR_ADMIN_PASSWORD;
  if (!password) throw new Error("SONAR_ADMIN_PASSWORD is required with --token.");
  const token = await createToken(password);
  console.log("Add these lines to your local .env:");
  console.log(`SONAR_HOST_URL=${HOST}`);
  console.log(`SONAR_TOKEN=${token}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
