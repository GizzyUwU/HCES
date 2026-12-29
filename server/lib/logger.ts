import {
  configure,
  getConsoleSink,
  getLogger,
  getTextFormatter,
  type Sink,
} from "@logtape/logtape";
import { AsyncLocalStorage } from "node:async_hooks";
import type { getSentrySink as getSentrySinkType } from "@logtape/sentry";
import { getSentry } from "@server/lib/sentry";

// Sentry (and its LogTape sink, which pulls in @sentry/core) is only loaded
// when SENTRY_DSN is set, so processes without it never pay to parse it.
let sentrySink: ReturnType<typeof getSentrySinkType> | undefined;
if (process.env["SENTRY_DSN"]) {
  await getSentry();
  const { getSentrySink } = await import("@logtape/sentry");
  sentrySink = getSentrySink({ breadcrumbs: true });
}

const logLevel = {
  1: "warning",
  2: "trace",
  3: "info",
  4: "fatal",
  5: "error",
  6: "debug",
} as const;

const sinks: Record<string, Sink> = {
  console: getConsoleSink({
    formatter: getTextFormatter({ timestamp: "time", level: "ABBR" }),
  }),
};
if (sentrySink) sinks["sentry"] = sentrySink;

await configure({
  sinks,
  filters: {
    notExpectedClientError: (record) =>
      !(
        record.level === "error" &&
        typeof record.properties["status"] === "number" &&
        (record.properties["status"] as number) >= 400 &&
        (record.properties["status"] as number) < 500
      ),
  },
  loggers: [
    {
      category: ["logtape", "meta"],
      sinks: ["console"],
      lowestLevel: "error",
    },
    {
      category: ["hces"],
      sinks: ["console", ...(sentrySink ? (["sentry"] as const) : [])],
      filters: ["notExpectedClientError"],
      lowestLevel:
        logLevel[Number(process.env["LOG_LEVEL"]) as keyof typeof logLevel] ??
        "info",
    },
  ],
  contextLocalStorage: new AsyncLocalStorage(),
});
export const logger = getLogger(["hces"]);
