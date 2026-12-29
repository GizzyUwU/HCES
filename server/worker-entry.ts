import { Elysia } from "elysia";
import { preconnectScrapers } from "@server/scrapers/preconnect";

// This entry is also the target of `bun run build:worker`, which produces a
// standalone binary. Routes are bundled via the static manifest (see
// scripts/generate-route-manifest.ts), so the binary needs no route sources
// on disk and does no boot-time filesystem scan.
// NOTE: build with --minify-syntax --minify-whitespace only. Identifier
// minification diverges under `bun build --compile` on Bun 1.4.5 and breaks
// Elysia's auth-guard error paths (401s become 500s); see thread notes.
// I have nothing but my burger and I want nothing more
// This entry is always a remote worker, so make sure downstream modules
// (notably the db guard) treat it as one even if WORKER is unset.
process.env["WORKER"] ??= "1";

if (!process.env["WORKER_KEY"])
  throw new Error("WORKER_KEY required to be a worker");
if (!process.env["ORCHESTRATOR_URL"])
  throw new Error("ORCHESTRATOR_URL required to be a worker");

const { startRemoteWorker } = await import(
  "@server/lib/worker/workerRuntime"
);

startRemoteWorker({
  url: process.env["ORCHESTRATOR_URL"]!,
  secret: process.env["WORKER_KEY"]!,
  version: process.env["GIT_COMMIT_SHA"] || "1"!,
});

new Elysia()
  .get("/health", () => ({
    ok: true,
    mode: "worker",
  }))
  .listen(process.env["PORT"] || 8000, ({ url }) =>
    console.log(`Worker is running on ${url}`),
  );

preconnectScrapers();
