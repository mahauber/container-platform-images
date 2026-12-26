import { type Context, say } from "../lib/context.ts";
import { publishedDigest, tags, verifySignature } from "../lib/registry.ts";
import { must } from "../lib/run.ts";

export async function rollback(context: Context, name: string, target: string, dryRun: boolean): Promise<void> {
  const image = context.catalog.images.get(name);
  if (!image) throw new Error(`${name} is not in catalog.yaml`);
  const repository = `${context.registry}/${image.name}`;
  const ref = target.startsWith("sha256:") ? `${repository}@${target}` : `${repository}:${target}`;
  const [digest, before] = await Promise.all([publishedDigest(ref), publishedDigest(`${repository}:${image.tag}`)]);
  if (!digest) {
    const releases = (await tags(repository)).filter((tag) => /^\d{8}\.\d+$/.test(tag.replace(`${image.tag}-`, "")));
    throw new Error(`${ref} does not exist; releases: ${releases.slice(-10).join(", ")}`);
  }
  await verifySignature(`${repository}@${digest}`);
  say(`${name}: ${before} -> ${digest}`);
  if (!image.hold) say(`${name} has no "hold" in catalog.yaml, the next run will release a new version again`);
  if (!dryRun) await must("crane", ["tag", `${repository}@${digest}`, image.tag]);
}
