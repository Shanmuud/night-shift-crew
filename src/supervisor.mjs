const FAST_FAILURE_MS = 10 * 60_000;
const MAX_BACKOFF_SECONDS = 5 * 60;

export function formatDuration(milliseconds) {
  const totalMinutes = Math.floor(Math.max(0, milliseconds) / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m`;
  return `${Math.floor(Math.max(0, milliseconds) / 1000)}s`;
}

export function exitDescription({ code, signal }) {
  if (signal) return `signal ${signal}`;
  return `code ${code ?? "unknown"}`;
}

export function restartDecision({ restarts, maxRestarts, durationMs, backoffSeconds, baseBackoffSeconds }) {
  if (restarts >= maxRestarts) return { restart: false, reason: "maximum restarts reached" };

  const delaySeconds = durationMs > FAST_FAILURE_MS ? baseBackoffSeconds : backoffSeconds;
  return {
    restart: true,
    delaySeconds,
    nextBackoffSeconds:
      durationMs > FAST_FAILURE_MS ? baseBackoffSeconds : Math.min(MAX_BACKOFF_SECONDS, backoffSeconds * 2)
  };
}

export function shiftHasEnded(current) {
  return current?.status === "ended";
}

export function currentShiftIsRunning(current, now = new Date()) {
  return current?.status === "running" && new Date(current.endsAt) > now;
}
