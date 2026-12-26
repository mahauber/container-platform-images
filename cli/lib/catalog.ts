import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Severity = "low" | "medium" | "high" | "critical";
export type Builder = "apko" | "buildkit";

export type Image = {
  id: string;
  name: string;
  tag: string;
  path: string;
  builder: Builder;
  parent?: string;
  args: Record<string, string>;
  eol?: string;
  hold?: string;
  user: string;
  tests: string[][];
};

export type Sources = { registries: string[]; packages: string[] };
export type Catalog = { platforms: string[]; severity: Severity; sources: Sources; images: Map<string, Image> };

export const SEVERITIES: Severity[] = ["low", "medium", "high", "critical"];
const KEYS = ["builder", "path", "parent", "args", "eol", "hold", "user", "tests"];
const FILES: Record<Builder, string> = { apko: "apko.yaml", buildkit: "Dockerfile" };

export function parseCatalog(text: string): Catalog {
  const raw = Bun.YAML.parse(text) as Record<string, unknown>;
  const errors: string[] = [];
  const platforms = (raw.platforms ?? []) as string[];
  const severity = raw.severity as Severity;
  if (!platforms.length) errors.push("platforms: at least one platform is required");
  if (!SEVERITIES.includes(severity)) errors.push(`severity: must be one of ${SEVERITIES.join(", ")}`);

  const { registries = [], packages = [] } = (raw.sources ?? {}) as Partial<Sources>;
  const sources = { registries, packages };
  const images = new Map<string, Image>();
  type Entry = Record<string, unknown>;
  for (const [name, { variants, ...defaults }] of Object.entries((raw.images ?? {}) as Record<string, Entry>)) {
    if (!variants) errors.push(`${name}: variants is required`);
    for (const [tag, own] of Object.entries((variants ?? {}) as Record<string, Entry | null>)) {
      const id = `${name}:${tag}`;
      const value: Entry = { ...defaults, ...own };
      for (const key of Object.keys(value)) if (!KEYS.includes(key)) errors.push(`${id}: unknown key ${key}`);
      if (value.builder !== "apko" && value.builder !== "buildkit") {
        errors.push(`${id}: builder must be apko or buildkit`);
      }
      if (value.eol !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(value.eol))) {
        errors.push(`${id}: eol must be a quoted date such as "2028-06-01"`);
      }
      if (value.args && value.builder === "apko") errors.push(`${id}: apko takes no args`);
      images.set(id, {
        id,
        name,
        tag,
        path: (value.path as string) ?? name,
        builder: value.builder as Builder,
        parent: value.parent as string | undefined,
        args: { ...(defaults.args as object), ...(own?.args as object) },
        eol: value.eol as string | undefined,
        hold: value.hold as string | undefined,
        user: String(value.user ?? "65532"),
        tests: [...((defaults.tests as string[][]) ?? []), ...((own?.tests as string[][]) ?? [])],
      });
    }
  }
  for (const image of images.values()) {
    if (image.parent && !images.has(image.parent)) errors.push(`${image.id}: parent ${image.parent} does not exist`);
    if (image.parent && image.builder === "apko" && images.get(image.parent)?.builder === "buildkit") {
      errors.push(`${image.id}: an apko image cannot build on the buildkit image ${image.parent}`);
    }
  }
  if (!errors.length) {
    try {
      order({ platforms, severity, sources, images });
    } catch (error) {
      errors.push((error as Error).message);
    }
  }
  if (errors.length) throw new Error(`catalog.yaml is invalid:\n- ${errors.join("\n- ")}`);
  return { platforms, severity, sources, images };
}

export function order(catalog: Catalog): Image[] {
  const sorted: Image[] = [];
  const state = new Map<string, "open" | "done">();
  const visit = (image: Image) => {
    if (state.get(image.id) === "done") return;
    if (state.get(image.id) === "open") throw new Error(`${image.id}: parents form a cycle`);
    state.set(image.id, "open");
    const parent = image.parent && catalog.images.get(image.parent);
    if (parent) visit(parent);
    state.set(image.id, "done");
    sorted.push(image);
  };
  for (const image of catalog.images.values()) visit(image);
  return sorted;
}

export function resolve(catalog: Catalog, names: string[]): string[] {
  return names.flatMap((name) => {
    if (catalog.images.has(name)) return [name];
    const variants = [...catalog.images.values()].filter((image) => image.name === name).map((image) => image.id);
    if (!variants.length) throw new Error(`${name} is not in catalog.yaml`);
    return variants;
  });
}

export function withDescendants(catalog: Catalog, names: string[]): Image[] {
  const selected = new Set(resolve(catalog, names));
  return order(catalog).filter((image) => {
    if (image.parent && selected.has(image.parent)) selected.add(image.id);
    return selected.has(image.id);
  });
}

export function levels(images: Image[]): Image[][] {
  const depth = new Map<string, number>();
  const result: Image[][] = [];
  for (const image of images) {
    const level = image.parent && depth.has(image.parent) ? (depth.get(image.parent) as number) + 1 : 0;
    depth.set(image.id, level);
    result[level] = [...(result[level] ?? []), image];
  }
  return result;
}

export type Job = {
  id: string;
  builder: Builder;
  folder: string;
  artifact: string;
  parentFolder: string;
  parentArtifact: string;
};

export function jobs(catalog: Catalog, images: Image[]): Job[][] {
  const selected = new Set(images.map((image) => image.id));
  const folder = (image?: Image) => (image ? `${image.name}/${image.tag}` : "");
  const artifact = (image?: Image) => (image ? `${image.name}-${image.tag}` : "");
  return levels(images).map((level) =>
    level.map((image) => {
      const parent = image.parent && selected.has(image.parent) ? catalog.images.get(image.parent) : undefined;
      return {
        id: image.id,
        builder: image.builder,
        folder: folder(image),
        artifact: artifact(image),
        parentFolder: folder(parent),
        parentArtifact: artifact(parent),
      };
    }),
  );
}

export function lineage(catalog: Catalog, image: Image): Image[] {
  const parent = image.parent && catalog.images.get(image.parent);
  return parent ? [...lineage(catalog, parent), image] : [image];
}

export function changedImages(catalog: Catalog, files: string[]): string[] {
  const unrelated = /_test\.ts$|^cli\/(site\/|commands\/site\.ts|lib\/html\.ts)/;
  const tool = (file: string) => file === "mise.toml" || (file.startsWith("cli/") && !unrelated.test(file));
  if (files.some(tool)) return [...catalog.images.keys()];
  return [...catalog.images.values()]
    .filter((image) => files.some((file) => file.startsWith(`images/${image.path}/`)))
    .map((image) => image.id);
}

export function changedEntries(before: Catalog, after: Catalog): string[] {
  return [...after.images.values()]
    .filter((image) => !Bun.deepEquals(before.images.get(image.id), image))
    .map((image) => image.id);
}

export function pastEol(catalog: Catalog, today: string, days = 0): Image[] {
  const limit = new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  return [...catalog.images.values()].filter((image) => image.eol !== undefined && image.eol <= limit);
}

export function brokenDefinitions(catalog: Catalog, root: string): string[] {
  const files = new Set([...catalog.images.values()].map(({ path, builder }) => join("images", path, FILES[builder])));
  return [...files].flatMap((file) => {
    if (!existsSync(join(root, file))) return [`${file}: missing`];
    if (!file.endsWith(FILES.apko)) return [];
    try {
      const { include } = Bun.YAML.parse(readFileSync(join(root, file), "utf8")) as { include?: string };
      return include && !existsSync(join(root, include)) ? [`${file}: include ${include} is missing`] : [];
    } catch (error) {
      return [`${file}: ${(error as Error).message}`];
    }
  });
}
