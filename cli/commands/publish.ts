import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Image, order } from "../lib/catalog.ts";
import { type Context, folderOf, say } from "../lib/context.ts";
import { normalise, platformDigests, readJson } from "../lib/layout.ts";
import { attest, PROVENANCE, SBOM, SCAN, sign, tags, verifySignature } from "../lib/registry.ts";
import { nextTag, provenance, type Trigger } from "../lib/release.ts";
import { must } from "../lib/run.ts";
import { upstreams } from "../lib/sources.ts";
import { type Build, load, type Publish, save, seal, slug, type Verify } from "../lib/state.ts";

export async function publish(context: Context, trigger: Trigger, seals?: Record<string, string>): Promise<boolean> {
  let complete = true;
  for (const image of order(context.catalog)) {
    const folder = folderOf(context, image);
    const build = load<Build>(folder, "build");
    if (build?.status !== "changed") continue;
    const result = await release(context, image, folder, build, trigger, seals).catch(
      (error: Error): Omit<Publish, "image"> => ({ status: "failed", detail: error.message }),
    );
    save(folder, "publish", { image: image.id, ...result });
    complete &&= result.status === "released";
    say([`${image.id}: ${result.status}`, result.tag, result.detail].filter(Boolean).join(", "));
  }
  return complete;
}

async function release(
  context: Context,
  image: Image,
  folder: string,
  build: Build,
  trigger: Trigger,
  seals?: Record<string, string>,
): Promise<Omit<Publish, "image">> {
  if (seals && seals[image.id] !== seal(folder)) throw new Error("the candidate differs from the one that was built");
  const { platforms, fingerprint } = build;
  if (!platforms || !fingerprint) throw new Error("build.json is incomplete");
  const verdicts = Object.keys(platforms).map((platform) => load<Verify>(folder, `verify-${slug(platform)}`));
  if (verdicts.some((verdict) => !verdict)) throw new Error("it was not verified on every platform");
  if (verdicts.some((verdict) => !verdict?.passed)) return { status: "skipped", detail: "verification rejected it" };
  const parent = image.parent ? context.catalog.images.get(image.parent) : undefined;
  const parentFolder = parent && folderOf(context, parent);
  if (
    parentFolder &&
    load<Build>(parentFolder, "build")?.status === "changed" &&
    load<Publish>(parentFolder, "publish")?.status !== "released"
  ) {
    return { status: "skipped", detail: `parent ${parent.id} was not released` };
  }

  const layout = join(folder, "layout");
  const digest = normalise(layout);
  const digests = platformDigests(layout, digest);
  if (digest !== build.digest || verdicts.some((verdict) => verdict?.digest !== digests[verdict?.platform ?? ""])) {
    throw new Error("the layout does not match the verified digest");
  }

  const repository = `${context.registry}/${image.name}`;
  const ref = `${repository}@${digest}`;
  await must("crane", ["push", layout, ref]);

  const predicate = join(folder, "provenance.json");
  const { startedOn, finishedOn } = build;
  const { name, tag } = image;
  writeFileSync(
    predicate,
    JSON.stringify(
      provenance({
        image: name,
        tag,
        fingerprint,
        parent: build.parent,
        upstreams: upstreams(image),
        trigger,
        startedOn,
        finishedOn,
      }),
    ),
  );
  await attest(ref, PROVENANCE, predicate);
  for (const [platform, manifest] of Object.entries(digests)) {
    await attest(`${repository}@${manifest}`, SBOM, join(folder, `sbom-${slug(platform)}.spdx.json`));
    await attest(`${repository}@${manifest}`, SCAN, scanPredicate(folder, platform, finishedOn));
    await sign(`${repository}@${manifest}`);
  }
  await sign(ref);
  await verifySignature(ref);

  const fixed = nextTag(tag, context.today, await tags(repository));
  await must("crane", ["tag", ref, fixed]);
  await must("crane", ["tag", ref, tag]);
  return { status: "released", tag: fixed };
}

function scanPredicate(folder: string, platform: string, scannedOn: string): string {
  const report = readJson<{ descriptor?: { version: string } }>(join(folder, `scan-${slug(platform)}.json`));
  const file = join(folder, `scan-${slug(platform)}.predicate.json`);
  const version = report.descriptor?.version;
  const scanner = { uri: `pkg:github/anchore/grype@v${version}`, version, result: report };
  const metadata = { scanStartedOn: scannedOn, scanFinishedOn: scannedOn };
  writeFileSync(file, JSON.stringify({ invocation: {}, scanner, metadata }));
  return file;
}
