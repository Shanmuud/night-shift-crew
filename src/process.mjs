import { join } from "node:path";

/** Return the fixed system executable used to terminate a Windows process tree. */
export function taskkillPath() {
  return join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
}
