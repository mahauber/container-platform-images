import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Catalog, Image } from "./catalog.ts";

export type Upstream = { uri: string; digest: string };

const IMAGE = /^(?<name>[a-z0-9.-]+\.[a-z]+\/[^\s:@]+):(?<tag>[^\s@]+)@(?<digest>sha256:[a-f0-9]{64})$/;
const DOWNLOAD = /\b(curl|wget)\b[^\n]*(https?:\/\/|\s-)/;

export function upstreams(image: Image): Upstream[] {
  const { groups } = IMAGE.exec(image.args.UPSTREAM ?? "") ?? {};
  return groups ? [{ uri: `oci:${groups.name}:${groups.tag}`, digest: groups.digest }] : [];
}

export function sourceErrors(catalog: Catalog, root: string): string[] {
  const { registries, packages } = catalog.sources;
  const errors: string[] = [];
  const definitions = new Map<string, Image>();
  for (const image of catalog.images.values()) {
    definitions.set(image.path, image);
    const { UPSTREAM } = image.args;
    if (UPSTREAM === undefined) continue;
    if (!IMAGE.test(UPSTREAM)) errors.push(`${image.id}: UPSTREAM needs registry, tag and digest`);
    if (!registries.some((prefix) => UPSTREAM.startsWith(`${prefix}/`))) {
      errors.push(`${image.id}: UPSTREAM comes from a registry that is not listed in sources.registries`);
    }
  }
  for (const { path, builder } of definitions.values()) {
    const file = join("images", path, builder === "apko" ? "apko.yaml" : "Dockerfile");
    const text = readFileSync(join(root, file), "utf8");
    const found = builder === "apko" ? apkoErrors(text, packages, root) : dockerfileErrors(text);
    errors.push(...found.map((error) => `${file}: ${error}`));
  }
  return errors;
}

export function apkoErrors(text: string, allowed: string[], root: string): string[] {
  const { contents = {}, include } = Bun.YAML.parse(text) as {
    contents?: { repositories?: string[]; keyring?: string[] };
    include?: string;
  };
  const { repositories = [], keyring = [] } = contents;
  const errors = repositories
    .filter((url) => !allowed.some((prefix) => url.startsWith(prefix)))
    .map((url) => `${url} is not listed in sources.packages`);
  if (!include && !keyring.length) errors.push("keyring is empty, the signing keys must be part of the repository");
  for (const key of keyring) if (!existsSync(join(root, key))) errors.push(`key ${key} is not part of the repository`);
  return errors;
}

export function dockerfileErrors(text: string): string[] {
  const errors: string[] = [];
  const stages = new Set(["base", "scratch", `\${UPSTREAM}`]);
  for (const line of text.replaceAll("\\\n", " ").split("\n")) {
    const from = /^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i.exec(line);
    if (from) {
      if (!stages.has(from[1])) errors.push(`FROM ${from[1]} must be base, \${UPSTREAM} or an earlier stage`);
      if (from[2]) stages.add(from[2]);
    }
    const copied = /^COPY\s.*--from=(\S+)/i.exec(line);
    if (copied && !stages.has(copied[1])) errors.push(`COPY --from=${copied[1]} must name an earlier stage`);
    if (/^ADD\s.*https?:\/\//i.test(line) && !/--checksum=sha256:[a-f0-9]{64}/.test(line)) {
      errors.push("ADD of a URL needs --checksum=sha256:…");
    }
    if (/^RUN\s/i.test(line) && DOWNLOAD.test(line)) {
      errors.push("RUN downloads a file, use ADD --checksum=sha256:… instead");
    }
  }
  return errors;
}
