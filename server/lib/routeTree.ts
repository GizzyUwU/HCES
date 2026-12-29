import Elysia from "elysia";

// Static replacement for the runtime filesystem router: route entries are
// generated at build time (see scripts/generate-route-manifest.ts) instead of
// scanned from disk on every boot. The tree algorithm mirrors elysia-fsr so
// composed paths stay identical: `(group)` segments are transparent, `[id]`
// becomes `:id`, `[...]` becomes `*`, and `index` files take the parent path.

export type RouteEntry = {
  filePath: string;
  app: Elysia<any, any, any, any, any, any, any>;
};

export type SegmentKind = "root" | "static" | "param" | "wildcard" | "ghost";

export type RouteNode = {
  kind: SegmentKind;
  segment: string;
  apps: Elysia<any, any, any, any, any, any, any>[];
  children: Map<string, RouteNode>;
  // Parallel to apps: manifest file paths, used only for type emission.
  files: string[];
};

function stripExtension(filePath: string): string {
  const dot = filePath.lastIndexOf(".");
  const sep = filePath.lastIndexOf("/");
  if (dot > sep) return filePath.slice(0, dot);
  return filePath;
}

function splitRoutePath(filePath: string): string[] {
  return filePath
    .split("/")
    .filter((x) => x.trim().length);
}

function normalizeRouteSegment(segment: string): string {
  if (/\[...\]/.test(segment)) return "*";
  const match = segment.match(/\[([^\]]+)\]/);
  if (match) return `:${match[1]}`;
  return segment;
}

function isIndexFile(filePath: string): boolean {
  const base = filePath.split("/").pop() ?? "";
  const stripped = stripExtension(base);
  return stripped === "index";
}

export function filePathToRouteSegments(filePath: string): string[] {
  const strippedPath = stripExtension(filePath);
  const segments = splitRoutePath(strippedPath);
  const normalizedSegments = segments.map(normalizeRouteSegment);
  if (!isIndexFile(filePath)) return normalizedSegments;
  return normalizedSegments.slice(0, -1);
}

export function getNodeKind(segment: string): SegmentKind {
  if (segment.startsWith(":")) return "param";
  if (segment.startsWith("*")) return "wildcard";
  if (segment.startsWith("(") && segment.endsWith(")")) return "ghost";
  if (segment) return "static";
  return "root";
}

function createNode(segment: string, kind: SegmentKind): RouteNode {
  return { kind, segment, apps: [], files: [], children: new Map() };
}

function mergeApps(
  apps: Elysia<any, any, any, any, any, any, any>[],
  base?: Elysia<any, any, any, any, any, any, any>,
): Elysia<any, any, any, any, any, any, any> {
  const root = base ?? new Elysia();
  for (const app of apps) root.use(app);
  return root;
}

function composeNode(node: RouteNode): Elysia<any, any, any, any, any, any, any> {
  // Files without an Elysia default export are skipped, like the old scanner.
  const apps = node.apps.filter((app) => app instanceof Elysia);
  const app =
    node.kind === "ghost"
      ? mergeApps(apps.slice(1), apps.at(0))
      : mergeApps(apps);
  for (const child of node.children.values()) {
    if (child.kind === "ghost") app.use(composeNode(child));
    else app.use(new Elysia({ prefix: child.segment }).use(composeNode(child)));
  }
  return app;
}

export type RouteTree = {
  root: RouteNode;
};

export function buildRouteTree(
  entries: RouteEntry[],
  rootPrefix: string,
): RouteTree {
  const root = createNode("", "root");
  const prefixSegments = rootPrefix
    ? splitRoutePath(rootPrefix).map(normalizeRouteSegment)
    : [];
  for (const entry of entries) {
    const segments = filePathToRouteSegments(entry.filePath);
    if (
      prefixSegments.length > 0 &&
      !prefixSegments.every((seg, i) => segments[i] === seg)
    )
      continue;
    const relative = segments.slice(prefixSegments.length);
    if (relative.length === 0) {
      root.apps.push(entry.app);
      root.files.push(entry.filePath);
      continue;
    }
    let node = root;
    for (const segment of relative) {
      let child = node.children.get(segment);
      if (!child) {
        child = createNode(segment, getNodeKind(segment));
        node.children.set(segment, child);
      }
      node = child;
    }
    node.apps.push(entry.app);
    node.files.push(entry.filePath);
  }
  return { root };
}

export function buildRoutesApp(
  entries: RouteEntry[],
  rootPrefix: string,
): Elysia<any, any, any, any, any, any, any> {
  return new Elysia().use(composeNode(buildRouteTree(entries, rootPrefix).root));
}
