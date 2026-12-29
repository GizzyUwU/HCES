import type * as SentryType from "@sentry/bun";

let initPromise: Promise<typeof SentryType | null> | null = null;

export function isSentryEnabled(): boolean {
  return Boolean(process.env["SENTRY_DSN"]);
}

function nodeRole(): string {
  if (process.env["WORKER"] && process.env["ORCHESTRATOR_URL"])
    return "remote_worker";
  if (process.env["WORKER"]) return "bundled_worker_orchestrator";
  return "orchestrator";
}

// Lazily loads @sentry/bun on first use so processes without SENTRY_DSN
// (notably remote workers) never pay to parse it. Resolves to null when
// Sentry is disabled so callers can stay fire-and-forget.
export function getSentry(): Promise<typeof SentryType | null> {
  if (!isSentryEnabled()) return Promise.resolve(null);
  if (!initPromise) {
    initPromise = import("@sentry/bun").then((Sentry) => {
      Sentry.init({
        dsn: process.env["SENTRY_DSN"],
        release:
          process.env["GIT_COMMIT_SHA"] || process.env["SENTRY_NAME"] || "hces",
        environment:
          Boolean(process.env["PRODUCTION"]) === true
            ? "production"
            : "development",
        tracesSampleRate: 0.01,
      });
      Sentry.setTag("node_role", nodeRole());
      return Sentry;
    });
  }
  return initPromise;
}

export function setSentryTag(key: string, value: string): void {
  void getSentry().then((Sentry) => {
    Sentry?.setTag(key, value);
  });
}

export function flushSentry(timeoutMs = 1000): void {
  void getSentry().then((Sentry) => {
    void Sentry?.flush(timeoutMs);
  });
}

// I have nothing but my burger and I want nothing more
