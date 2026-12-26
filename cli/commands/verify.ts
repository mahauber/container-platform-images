import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Image } from "../lib/catalog.ts";
import { type Context, folderOf, say } from "../lib/context.ts";
import { gate } from "../lib/findings.ts";
import { dockerArchive, imageConfig } from "../lib/layout.ts";
import { publishedDigest } from "../lib/registry.ts";
import { inParallel, must, run } from "../lib/run.ts";
import { type Build, load, save, slug, type Verify } from "../lib/state.ts";
import { grype, publishedFindings } from "./scan.ts";

export async function verify(context: Context): Promise<boolean> {
  const results = await inParallel(context.catalog.images.values(), (image) => verifyImage(context, image));
  return results.every(Boolean);
}

async function verifyImage(context: Context, image: Image): Promise<boolean> {
  const folder = folderOf(context, image);
  const build = load<Build>(folder, "build");
  if (build?.status !== "changed" || !build.platforms) return true;
  let verified = true;
  for (const [platform, digest] of Object.entries(build.platforms)) {
    if (!context.catalog.platforms.includes(platform)) continue;
    const verdict = await verifyPlatform(context, image, folder, platform, digest);
    save(folder, `verify-${slug(platform)}`, verdict);
    const { passed, errors, gate } = verdict;
    verified &&= passed;
    say(`${image.id} ${platform}: ${passed ? "verified" : "rejected"}, ${gate.blocking.length} blocking findings`);
    for (const error of errors) say(`  ${error}`);
    for (const { cve, package: name, version, fix } of gate.blocking)
      say(`  ${cve} ${name} ${version}, fixed in ${fix}`);
  }
  return verified;
}

async function verifyPlatform(
  context: Context,
  image: Image,
  folder: string,
  platform: string,
  digest: string,
): Promise<Verify> {
  const { exceptions, catalog, registry, today } = context;
  const layout = join(folder, "layout");
  const errors: string[] = [];
  const user = imageConfig(layout, digest).config?.User ?? "";
  if (!sameUser(user, image.user)) errors.push(`runs as "${user}" instead of ${image.user}`);
  errors.push(...(await smoke(image, layout, platform, digest)));

  const findings = await grype(
    join(folder, `sbom-${slug(platform)}.spdx.json`),
    join(folder, `scan-${slug(platform)}.json`),
  ).catch((error: Error) => {
    errors.push(`scan failed, ${error.message}`);
    return [];
  });
  let result = gate(image.id, findings, [], exceptions, catalog.severity, today);
  if (result.blocking.length) {
    const repository = `${registry}/${image.name}`;
    const current = await publishedDigest(`${repository}:${image.tag}`);
    const published = current
      ? await publishedFindings(repository, current).catch((error: Error) => {
          say(`${image.id}: the published image cannot be compared, ${error.message.split("\n")[0]}`);
          return [];
        })
      : [];
    result = gate(image.id, findings, published, exceptions, catalog.severity, today);
  }
  const passed = !errors.length && !result.blocking.length;
  return { image: image.id, platform, digest, passed, errors, gate: result };
}

function sameUser(actual: string, expected: string): boolean {
  const user = actual.split(":")[0];
  return user === expected || (expected === "0" && (user === "" || user === "root"));
}

async function smoke(image: Image, layout: string, platform: string, manifest: string): Promise<string[]> {
  if (!image.tests.length) return [];
  const work = mkdtempSync(join(tmpdir(), "smoke-"));
  const name = `image-blueprint-test/${image.name}:${image.tag}-${slug(platform)}`;
  try {
    await must("docker", ["load", "--input", await dockerArchive(layout, manifest, name, work)]);
    const errors: string[] = [];
    for (const [command, ...args] of image.tests) {
      const result = await run("docker", [
        ...["run", "--rm", "--platform", platform, "--pull", "never", "--network", "none", "--read-only"],
        ...["--tmpfs", "/tmp", "--cap-drop", "ALL", "--security-opt", "no-new-privileges"],
        ...["--entrypoint", command, name, ...args],
      ]);
      if (result.code !== 0) {
        const detail = `${result.stdout}${result.stderr}`.trim().split("\n").slice(-3).join(" | ");
        errors.push(`test "${[command, ...args].join(" ")}" failed with ${result.code}: ${detail}`);
      }
    }
    return errors;
  } catch (error) {
    return [(error as Error).message];
  } finally {
    await run("docker", ["image", "rm", "--force", name]);
    rmSync(work, { recursive: true, force: true });
  }
}
