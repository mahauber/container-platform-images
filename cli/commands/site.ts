import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Image, order } from "../lib/catalog.ts";
import { type Context, say } from "../lib/context.ts";
import { gate } from "../lib/findings.ts";
import { folder, imagePage, indexPage, type Site } from "../lib/html.ts";
import { type Entry, type PlatformEntry, releaseTags, spdxPackages } from "../lib/inventory.ts";
import {
  attestation,
  compressedSize,
  PROVENANCE,
  publishedDigest,
  publishedPlatforms,
  SBOM,
  tags,
} from "../lib/registry.ts";
import { inBatches } from "../lib/run.ts";
import { slug } from "../lib/state.ts";
import { grype, merge } from "./scan.ts";

const RELEASES_SHOWN = 10;

type Provenance = {
  buildDefinition: {
    externalParameters: { reason: string };
    resolvedDependencies: { uri: string; digest: { gitCommit?: string } }[];
  };
  runDetails: { metadata: { finishedOn: string } };
};

export async function site(context: Context, target: string): Promise<void> {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  const images = order(context.catalog);
  const entries = await inBatches(images, async (image) => {
    const empty: Entry = {
      image,
      children: images.filter((child) => child.parent === image.id).map((child) => child.id),
      platforms: [],
      releases: [],
      findings: [],
      exceptions: [],
    };
    return collect(context, image, empty, join(target, image.name, image.tag)).catch((error: Error) => {
      say(`${image.id}: ${error.message}`);
      return { ...empty, error: "The published image could not be read." };
    });
  });

  const info: Site = {
    registry: context.registry,
    source: process.env.SOURCE_URL,
    generatedOn: new Date().toISOString(),
    identity: process.env.SIGNER_IDENTITY,
    issuer: process.env.SIGNER_ISSUER,
  };
  const sorted = entries.sort((a, b) => a.image.id.localeCompare(b.image.id, "en", { numeric: true }));
  writeFileSync(join(target, "index.html"), indexPage(info, sorted));
  for (const entry of sorted) {
    const path = join(target, folder(entry));
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "index.html"), imagePage(info, entry));
  }
  const data = sorted.map(({ image, digest, releasedOn, findings, releases }) => ({
    image: image.id,
    digest,
    releasedOn,
    eol: image.eol,
    releases,
    findings,
  }));
  writeFileSync(join(target, "images.json"), JSON.stringify({ ...info, images: data }));
  for (const file of ["style.css", "site.js"])
    copyFileSync(join(import.meta.dir, "..", "site", file), join(target, file));
}

async function collect(context: Context, image: Image, empty: Entry, path: string): Promise<Entry> {
  const { registry, catalog, today } = context;
  const repository = `${registry}/${image.name}`;
  const digest = await publishedDigest(`${repository}:${image.tag}`);
  if (!digest) return empty;
  mkdirSync(path, { recursive: true });

  const [platforms, record, allTags] = await Promise.all([
    publishedPlatforms(repository, digest),
    attestation<Provenance>(`${repository}@${digest}`, PROVENANCE),
    tags(repository),
  ]);
  const details = await Promise.all(
    Object.entries(platforms).map(async ([platform, manifest]) => {
      const document = await attestation(`${repository}@${manifest}`, SBOM);
      const sbom = `sbom-${slug(platform)}.spdx.json`;
      writeFileSync(join(path, sbom), JSON.stringify(document));
      const size = await compressedSize(`${repository}@${manifest}`);
      const entry: PlatformEntry = { platform, digest: manifest, size, packages: spdxPackages(document), sbom };
      return { entry, findings: await grype(join(path, sbom)) };
    }),
  );
  const releases = await Promise.all(
    releaseTags(image.tag, allTags)
      .slice(0, RELEASES_SHOWN)
      .map(async (tag) => ({ tag, digest: (await publishedDigest(`${repository}:${tag}`)) ?? "" })),
  );
  const exceptions = context.exceptions.filter(
    (entry) => entry.expires >= today && (!entry.image || entry.image === image.id || entry.image === image.name),
  );
  const findings = merge(details.map((detail) => detail.findings));
  const [source] = record.buildDefinition.resolvedDependencies;
  return {
    ...empty,
    digest,
    releasedOn: record.runDetails.metadata.finishedOn,
    reason: record.buildDefinition.externalParameters.reason,
    revision: source?.digest.gitCommit,
    source: source?.uri,
    platforms: details.map((detail) => detail.entry),
    releases,
    findings,
    gate: gate(image.id, findings, [], context.exceptions, catalog.severity, today),
    exceptions,
  };
}
