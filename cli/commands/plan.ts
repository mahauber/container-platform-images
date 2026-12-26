import { changedEntries, changedImages, type Image, order, parseCatalog, withDescendants } from "../lib/catalog.ts";
import { type Context, say } from "../lib/context.ts";
import { must, run } from "../lib/run.ts";
import { scanPublished } from "./scan.ts";

export type Selection = { all: boolean; images: string[]; since?: string; cve?: string; vulnerable: boolean };

export async function plan(context: Context, selection: Selection): Promise<string[]> {
  const { catalog } = context;
  const names = new Set(selection.images);
  if (selection.all) for (const name of catalog.images.keys()) names.add(name);
  if (selection.since) for (const name of await changedSince(context, selection.since)) names.add(name);
  if (selection.cve || selection.vulnerable) {
    for (const { image, gate, findings } of await scanPublished(context)) {
      const matches = selection.cve
        ? findings.some((finding) => finding.cve === selection.cve)
        : gate.blocking.length > 0;
      if (matches) names.add(image);
    }
  }
  return withDescendants(catalog, [...names])
    .filter((image) => !held(image))
    .map((image) => image.id);
}

function held(image: Image): boolean {
  if (image.hold) say(`${image.id}: on hold, ${image.hold}`);
  return image.hold !== undefined;
}

async function changedSince(context: Context, since: string): Promise<string[]> {
  const git = (...args: string[]) => must("git", ["-C", context.root, ...args]);
  const files = (await git("diff", "--name-only", since, "HEAD")).split("\n").filter(Boolean);
  const before = await run("git", ["-C", context.root, "show", `${since}:catalog.yaml`]);
  if (before.code !== 0) return order(context.catalog).map((image) => image.id);
  return [...changedImages(context.catalog, files), ...changedEntries(parseCatalog(before.stdout), context.catalog)];
}
