import { Elysia } from "elysia";
import { routeEntries } from "@server/routes-manifest.generated";
import { buildRoutesApp } from "@server/lib/routeTree";
let appPromise: Promise<Elysia> | null = null;

function buildWorkerApp() {
  return new Elysia().use(buildRoutesApp(routeEntries, "api/v1/(authed)"));
}

export function workerApp(): Promise<Elysia> {
  if (!appPromise) appPromise = Promise.resolve(buildWorkerApp());
  return appPromise;
}