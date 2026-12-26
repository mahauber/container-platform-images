import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "./release.ts";
import { must } from "./run.ts";

type Descriptor = {
  mediaType: string;
  digest: string;
  size: number;
  platform?: { os: string; architecture: string };
};
type Index = { schemaVersion: 2; mediaType: string; manifests: Descriptor[] };
export type ImageConfig = { config?: { User?: string } };

const INDEX = "application/vnd.oci.image.index.v1+json";
const DOCKER_INDEX = "application/vnd.docker.distribution.manifest.list.v2+json";

export function normalise(layout: string): string {
  const index = readJson<Index>(join(layout, "index.json"));
  const only = index.manifests.length === 1 ? index.manifests[0] : undefined;
  if (only && [INDEX, DOCKER_INDEX].includes(only.mediaType)) return only.digest;
  const nested = JSON.stringify({
    schemaVersion: 2,
    mediaType: INDEX,
    manifests: index.manifests.map(({ mediaType, digest, size, platform }) => ({ mediaType, digest, size, platform })),
  });
  const digest = `sha256:${sha256(nested)}`;
  writeFileSync(blob(layout, digest), nested);
  const root = { schemaVersion: 2, mediaType: INDEX, manifests: [{ mediaType: INDEX, digest, size: nested.length }] };
  writeFileSync(join(layout, "index.json"), JSON.stringify(root));
  return digest;
}

export function platformDigests(layout: string, index: string): Record<string, string> {
  const { manifests } = readJson<Index>(blob(layout, index));
  return Object.fromEntries(
    manifests.map(({ platform, digest }) => [`${platform?.os}/${platform?.architecture}`, digest]),
  );
}

export function imageConfig(layout: string, manifest: string): ImageConfig {
  const { config } = readJson<{ config: Descriptor }>(blob(layout, manifest));
  return readJson<ImageConfig>(blob(layout, config.digest));
}

export async function dockerArchive(layout: string, manifest: string, name: string, work: string): Promise<string> {
  const { config, layers } = readJson<{ config: Descriptor; layers: Descriptor[] }>(blob(layout, manifest));
  const folder = join(work, "archive");
  mkdirSync(join(folder, "blobs", "sha256"), { recursive: true });
  const path = (digest: string) => `blobs/${digest.replace(":", "/")}`;
  for (const digest of [manifest, config.digest, ...layers.map((layer) => layer.digest)]) {
    cpSync(blob(layout, digest), join(folder, path(digest)));
  }
  const size = readFileSync(blob(layout, manifest)).length;
  const annotations = { "io.containerd.image.name": `docker.io/${name}` };
  const mediaType = readJson<{ mediaType: string }>(blob(layout, manifest)).mediaType;
  const index = { schemaVersion: 2, mediaType: INDEX, manifests: [{ mediaType, digest: manifest, size, annotations }] };
  writeFileSync(join(folder, "index.json"), JSON.stringify(index));
  writeFileSync(join(folder, "oci-layout"), JSON.stringify({ imageLayoutVersion: "1.0.0" }));
  const legacy = [{ Config: path(config.digest), RepoTags: [name], Layers: layers.map(({ digest }) => path(digest)) }];
  writeFileSync(join(folder, "manifest.json"), JSON.stringify(legacy));
  const archive = join(work, "image.tar");
  await must("tar", ["-cf", archive, "-C", folder, "."]);
  return archive;
}

export function blob(layout: string, digest: string): string {
  return join(layout, "blobs", ...digest.split(":"));
}

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
