import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);

function scannerPath() {
  return join(dirname(require.resolve("@sonar/scan/package.json")), "bin", "sonar-scanner.js");
}

function requireEnvironment(env) {
  for (const name of ["SONAR_HOST_URL", "SONAR_TOKEN"]) {
    if (!env[name]) throw new Error(`${name} is required to run a SonarQube scan.`);
  }
}

function runScanner(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scannerPath()], {
      env,
      stdio: "inherit",
      windowsHide: true
    });
    child.once("error", reject);
    child.once("close", (code) => resolve(code));
  });
}

export async function main(env = process.env) {
  requireEnvironment(env);
  const code = await runScanner(env);
  if (code !== 0) process.exitCode = code ?? 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
