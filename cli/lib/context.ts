import { join } from "node:path";
import type { Catalog } from "./catalog.ts";
import type { Exception } from "./findings.ts";

export type Context = {
  root: string;
  out: string;
  registry: string;
  catalog: Catalog;
  exceptions: Exception[];
  today: string;
};

export function folderOf(context: Context, image: { name: string; tag: string }): string {
  return join(context.out, image.name, image.tag);
}

export function say(message: string): void {
  console.error(message);
}
