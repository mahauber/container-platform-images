import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { type Image, levels, lineage, order, resolve } from "../lib/catalog.ts";
import { type Context, folderOf, say } from "../lib/context.ts";
import { normalise, platformDigests, readJson } from "../lib/layout.ts";
import { attestation, PROVENANCE, publishedDigest, verifySignature } from "../lib/registry.ts";
import { fingerprint, hashFolders } from "../lib/release.ts";
import { inParallel, must } from "../lib/run.ts";
import { type Build, load, save, seal, slug } from "../lib/state.ts";

type Published = { digest: string; fingerprint?: string };

export async function build(
  context: Context,
  names: string[],
  force: boolean,
): Promise<{ seals: Record<string, string>; failed: boolean }> {
  const ids = resolve(context.catalog, names);
  const selected = order(context.catalog).filter((image) => ids.includes(image.id));
  const seals: Record<string, string> = {};
  let failed = false;
  const buildOne = async (image: Image) => {
    const folder = folderOf(context, image);
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    const startedOn = new Date().toISOString();
    const result = await buildImage(context, image, folder, force).catch(
      (error: Error): Partial<Build> => ({ status: "failed", detail: error.message }),
    );
    const state = { image: image.id, tag: image.tag, status: "failed", ...result, startedOn } as Build;
    save(folder, "build", { ...state, finishedOn: new Date().toISOString() });
    if (state.status === "failed" || state.status === "skipped") failed = true;
    if (state.status === "changed") seals[image.id] = seal(folder);
    say(`${image.id}: ${state.status}${state.detail ? `, ${state.detail}` : ""}`);
  };
  for (const level of levels(selected)) await inParallel(level, buildOne);
  for (const image of selected) {
    const folder = folderOf(context, image);
    if (load<Build>(folder, "build")?.status !== "changed") {
      rmSync(join(folder, "layout"), { recursive: true, force: true });
    }
  }
  return { seals, failed };
}

async function buildImage(context: Context, image: Image, folder: string, force: boolean): Promise<Partial<Build>> {
  const { catalog, registry, root } = context;
  const layout = join(folder, "layout");
  const parent = image.parent ? catalog.images.get(image.parent) : undefined;
  const parentBuild = parent && load<Build>(folderOf(context, parent), "build");
  if (parent && (parentBuild?.status === "failed" || parentBuild?.status === "skipped")) {
    return { status: "skipped", detail: `parent ${parent.id} was not built` };
  }

  let base: { name: string; digest: string; source: string } | undefined;
  if (parent && image.builder === "buildkit") {
    const local = parentBuild?.status === "changed" && parentBuild.digest;
    const digest = local || (await publishedDigest(`${registry}/${parent.name}:${parent.tag}`));
    if (!digest) throw new Error(`parent ${parent.id} is neither published nor part of this run`);
    if (!local) await verifySignature(`${registry}/${parent.name}@${digest}`);
    const source = local
      ? `oci-layout://${join(folderOf(context, parent), "layout")}@${digest}`
      : `docker-image://${registry}/${parent.name}@${digest}`;
    base = { name: `${registry}/${parent.name}`, digest, source };
  }

  if (image.builder === "apko") await buildApko(context, image, layout);
  else await buildBuildkit(context, image, layout, base?.source);

  const digest = normalise(layout);
  const platforms = platformDigests(layout, digest);
  const packages = await Promise.all(Object.keys(platforms).map((platform) => sbom(folder, layout, platform)));
  const definitions = image.builder === "apko" ? lineage(catalog, image) : [image];
  const definition = hashFolders(
    root,
    definitions.map(({ path }) => join("images", path)),
  );
  const print = fingerprint(`${definition} ${JSON.stringify(image.args)}`, base?.digest, packages.flat());

  const published = await current(`${registry}/${image.name}`, image.tag);
  const unchanged = !force && published?.fingerprint === print;
  return {
    status: unchanged ? "unchanged" : "changed",
    digest: unchanged ? published.digest : digest,
    platforms,
    fingerprint: print,
    parent: base && { name: base.name, digest: base.digest },
  };
}

async function buildApko(context: Context, image: Image, layout: string): Promise<void> {
  mkdirSync(layout, { recursive: true });
  const archs = context.catalog.platforms.map((platform) => platform.split("/")[1]).join(",");
  const annotations = Object.entries(labels()).map(([key, value]) => `${key}:${value}`);
  await must("apko", [
    "build",
    join(context.root, "images", image.path, "apko.yaml"),
    `${image.name}:${image.tag}`,
    `${layout}/`,
    "--include-paths",
    context.root,
    "--arch",
    archs,
    "--sbom=false",
    "--vcs=false",
    ...(annotations.length ? ["--annotations", annotations.join(",")] : []),
  ]);
}

async function buildBuildkit(context: Context, image: Image, layout: string, base?: string): Promise<void> {
  await must("docker", [
    "buildx",
    "build",
    "--platform",
    context.catalog.platforms.join(","),
    "--no-cache",
    "--pull",
    "--provenance=false",
    "--sbom=false",
    ...(base ? ["--build-context", `base=${base}`] : []),
    ...Object.entries(image.args).flatMap(([key, value]) => ["--build-arg", `${key}=${value}`]),
    ...Object.entries(labels()).flatMap(([key, value]) => ["--label", `${key}=${value}`]),
    "--output",
    `type=oci,dest=${layout},tar=false`,
    join(context.root, "images", image.path),
  ]);
}

function labels(): Record<string, string> {
  const source = process.env.SOURCE_URL;
  return source ? { "org.opencontainers.image.source": source } : {};
}

async function sbom(folder: string, layout: string, platform: string): Promise<string[]> {
  const spdx = join(folder, `sbom-${slug(platform)}.spdx.json`);
  const native = join(folder, `sbom-${slug(platform)}.syft.json`);
  await must("syft", [
    "scan",
    `oci-dir:${layout}`,
    "--platform",
    platform,
    "--quiet",
    "--output",
    `spdx-json=${spdx}`,
    "--output",
    `syft-json=${native}`,
  ]);
  const { artifacts } = readJson<{ artifacts: { type: string; name: string; version: string }[] }>(native);
  if (!artifacts.length) throw new Error(`the SBOM for ${platform} is empty`);
  return artifacts.map(({ type, name, version }) => `${platform} ${type} ${name} ${version}`);
}

async function current(repository: string, tag: string): Promise<Published | undefined> {
  const digest = await publishedDigest(`${repository}:${tag}`);
  if (!digest) return undefined;
  type Predicate = { buildDefinition: { internalParameters: { fingerprint: string } } };
  try {
    const predicate = await attestation<Predicate>(`${repository}@${digest}`, PROVENANCE);
    return { digest, fingerprint: predicate.buildDefinition.internalParameters.fingerprint };
  } catch (error) {
    say(
      `${repository}:${tag}: no valid provenance, it will be replaced (${(error as Error).message.split("\n").at(-1)})`,
    );
    return { digest };
  }
}
