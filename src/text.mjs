/** Extract the first fenced JSON block, or the broad JSON-like fallback used by an agent. */
export function extractJson(text, fallbackOpen) {
  const value = String(text);
  const fence = value.indexOf("```");
  if (fence !== -1) {
    let start = fence + 3;
    if (value.slice(start, start + 4).toLowerCase() === "json") start += 4;
    while (/\s/u.test(value[start] ?? "")) start += 1;
    const end = value.indexOf("```", start);
    if (end !== -1) return value.slice(start, end);
  }

  let start = -1;
  for (const character of fallbackOpen) {
    const index = value.indexOf(character);
    if (index !== -1 && (start === -1 || index < start)) start = index;
  }
  if (start === -1) return null;

  let end = -1;
  for (const character of fallbackOpen === "{" ? "}" : "]}") {
    const index = value.lastIndexOf(character);
    if (index > end) end = index;
  }
  return end === -1 ? null : value.slice(start, end + 1);
}

/** Remove a repeated character from the start and end of a string. */
export function trimChar(value, character) {
  let start = 0;
  let end = value.length;
  while (value[start] === character) start += 1;
  while (end > start && value[end - 1] === character) end -= 1;
  return value.slice(start, end);
}

export function effortInMinutes(value) {
  if (typeof value !== "string") return 0;
  let minutes = 0;
  let index = 0;
  while (index < value.length) {
    if (value[index] < "0" || value[index] > "9") {
      index += 1;
      continue;
    }
    let end = index;
    while (value[end] >= "0" && value[end] <= "9") end += 1;
    const amount = Number(value.slice(index, end));
    let unitStart = end;
    while (/\s/u.test(value[unitStart] ?? "")) unitStart += 1;
    const unit = value.slice(unitStart, unitStart + 3).toLowerCase();
    if (unit[0] === "h") minutes += amount * 60;
    else if (unit === "min") minutes += amount;
    index = end;
  }
  return minutes;
}

export function toolFileFromLine(line) {
  if (line.slice(0, 5).toLowerCase() !== "tool:") return null;
  let start = 5;
  const comma = line.indexOf(",", start);
  if (comma === -1 || comma === start) return null;
  start = comma + 1;
  while (/\s/u.test(line[start] ?? "")) start += 1;
  let end = line.length;
  while (end > start && /\s/u.test(line[end - 1])) end -= 1;
  return line.slice(start, end) || null;
}

export function toolCallsFromSummary(text) {
  const value = String(text);
  let index = 0;
  while (index < value.length) {
    if (value[index] < "0" || value[index] > "9") {
      index += 1;
      continue;
    }
    let end = index;
    while ((value[end] >= "0" && value[end] <= "9") || value[end] === ",") end += 1;
    let word = end;
    while (/\s/u.test(value[word] ?? "")) word += 1;
    const suffix = value.slice(word, word + 9).toLowerCase();
    if (suffix === "tool call") return Number(value.slice(index, end).replaceAll(",", ""));
    index = end;
  }
  return null;
}
