function secretValues(secrets) {
  if (Array.isArray(secrets)) return secrets;
  if (secrets && typeof secrets === "object") return Object.values(secrets);
  return [];
}

/**
 * Replace known non-empty secret values in text.
 * @param {unknown} text Text that may contain credentials.
 * @param {unknown[]|Record<string, unknown>} [secrets=[]] Values to hide.
 * @returns {string} Redacted text.
 */
export function redact(text, secrets = []) {
  let result = String(text ?? "");
  const values = [...new Set(secretValues(secrets).filter((value) => typeof value === "string" && value))];
  values.sort((left, right) => right.length - left.length);
  for (const value of values) result = result.replaceAll(value, "***");
  return result;
}

/**
 * Return configured environment values whose names identify them as secrets.
 * @param {NodeJS.ProcessEnv} [env=process.env] Environment to inspect.
 * @returns {string[]} Secret values.
 */
export function environmentSecrets(env = process.env) {
  return Object.entries(env)
    .filter(([name]) => /(?:_KEY|_TOKEN|_SECRET)$/u.test(name))
    .map(([, value]) => value)
    .filter((value) => typeof value === "string" && value);
}

/**
 * Redact strings nested in JSON-like data.
 * @param {unknown} value Data to redact.
 * @param {unknown[]|Record<string, unknown>} secrets Values to hide.
 * @returns {unknown} Redacted data.
 */
export function redactValue(value, secrets) {
  if (typeof value === "string") return redact(value, secrets);
  if (Array.isArray(value)) return value.map((entry) => redactValue(entry, secrets));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, redactValue(entry, secrets)])
    );
  }
  return value;
}

/**
 * Combine configured and environment secrets for output handling.
 * @param {Record<string, unknown>} [config={}] Loaded configuration.
 * @returns {string[]} Values that must never be written to output.
 */
export function outputSecrets(config = {}) {
  return [config.sonarToken, config.openaiApiKey, ...environmentSecrets()].filter(
    (value) => typeof value === "string" && value
  );
}
