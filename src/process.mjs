import { join } from "node:path";

/** Return the fixed system executable used to terminate a Windows process tree. */
export function taskkillPath() {
  return join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
}

/** Return the fixed system command processor executable. */
export function cmdPath() {
  return join(process.env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe");
}
