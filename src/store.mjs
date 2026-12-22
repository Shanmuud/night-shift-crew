import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Read a JSON file, returning a fallback only when the file does not exist.
 * @template T
 * @param {string} file JSON file path.
 * @param {T} fallback Value returned for a missing file.
 * @returns {Promise<T>} Parsed JSON or the fallback.
 */
export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

/**
 * Atomically persist a JSON value by replacing the destination with a temp file.
 * @param {string} file Destination file path.
 * @param {unknown} value Value to serialize.
 * @returns {Promise<void>}
 */
export async function writeJsonAtomic(file, value) {
  const temporaryFile = `${file}.tmp-${process.pid}`;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(temporaryFile, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporaryFile, file);
}

/**
 * Append one JSON object as a JSONL record.
 * @param {string} file JSONL file path.
 * @param {unknown} obj Object to append.
 * @returns {Promise<void>}
 */
export async function appendJsonl(file, obj) {
  await mkdir(dirname(file), { recursive: true });
  await appendFile(file, `${JSON.stringify(obj)}\n`, "utf8");
}

/**
 * Read JSONL records, ignoring an incomplete final record from a torn write.
 * @param {string} file JSONL file path.
 * @returns {Promise<unknown[]>} Parsed records, or an empty list for a missing file.
 */
export async function readJsonl(file) {
  let content;
  try {
    content = await readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }

  const lines = content.split("\n");
  const records = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;
    try {
      records.push(JSON.parse(line));
    } catch (error) {
      if (index === lines.length - 1 && !content.endsWith("\n")) break;
      throw error;
    }
  }
  return records;
}
