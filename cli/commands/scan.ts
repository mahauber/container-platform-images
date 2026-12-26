import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Context, say } from "../lib/context.ts";
import { type Finding, type Gate, gate, parseGrype } from "../lib/findings.ts";
import { spdxPackages } from "../lib/inventory.ts";
import { attestation, publishedDigest, publishedPlatforms, SBOM } from "../lib/registry.ts";
import { inParallel, must } from "../lib/run.ts";

export type PublishedScan = { image: string; digest: string; findings: Finding[]; gate: Gate };

export async function grype(sbom: string, report?: string): Promise<Finding[]> {
  const output = await must("grype", [`sbom:${sbom}`, "--output", "json", "--quiet"], {
    GRYPE_CHECK_FOR_APP_UPDATE: "false",
  });
  if (report) writeFileSync(report, output);
  return parseGrype(output);
}

export async function scanDocuments(documents: { file: string; content: unknown }[]): Promise<Finding[]> {
  const scans = new Map<string, Promise<Finding[]>>();
  for (const { file, content } of documents) {
    const contents = JSON.stringify(spdxPackages(content));
    if (!scans.has(contents)) scans.set(contents, grype(file));
  }
  return merge(await Promise.all(scans.values()));
}

export async function publishedFindings(repository: string, digest: string): Promise<Finding[]> {
  const work = mkdtempSync(join(tmpdir(), "sbom-"));
  try {
    const platforms = await publishedPlatforms(repository, digest);
    const documents = await Promise.all(
      Object.values(platforms).map(async (platform, index) => {
        const file = join(work, `${index}.spdx.json`);
        const content = await attestation(`${repository}@${platform}`, SBOM);
        writeFileSync(file, JSON.stringify(content));
        return { file, content };
      }),
    );
    return await scanDocuments(documents);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export async function scanPublished(context: Context): Promise<PublishedScan[]> {
  const { catalog, registry, exceptions, today } = context;
  const scans = await inParallel(catalog.images.values(), async (image) => {
    const repository = `${registry}/${image.name}`;
    const digest = await publishedDigest(`${repository}:${image.tag}`);
    if (!digest) {
      say(`${image.id}: not published`);
      return undefined;
    }
    const findings = await publishedFindings(repository, digest);
    return {
      image: image.id,
      digest,
      findings,
      gate: gate(image.id, findings, [], exceptions, catalog.severity, today),
    };
  });
  return scans.filter((scan) => scan !== undefined);
}

export function merge(results: Finding[][]): Finding[] {
  return [
    ...new Map(results.flat().map((entry) => [`${entry.cve} ${entry.package} ${entry.version}`, entry])).values(),
  ];
}
