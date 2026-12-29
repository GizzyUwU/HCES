import { Elysia } from "elysia";
import { workerRouteEntries } from "@server/routes-worker-manifest.generated";
import { buildRoutesApp } from "@server/lib/routeTree";
let appPromise: Promise<Elysia> | null = null;

function buildWorkerApp() {
  return new Elysia().use(buildRoutesApp(workerRouteEntries, "api/v1/(authed)"));
}

export function workerApp(): Promise<Elysia> {
  if (!appPromise) appPromise = Promise.resolve(buildWorkerApp());
  return appPromise;
}