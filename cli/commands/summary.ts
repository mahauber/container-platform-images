import { order, pastEol } from "../lib/catalog.ts";
import { type Context, folderOf } from "../lib/context.ts";
import type { Finding } from "../lib/findings.ts";
import { type Build, load, type Publish, slug, type Verify } from "../lib/state.ts";
import { merge } from "./scan.ts";

export function summary(context: Context): { text: string; failed: boolean } {
  const rows: string[] = [];
  const findings: string[] = [];
  let failed = false;
  for (const image of order(context.catalog)) {
    const folder = folderOf(context, image);
    const build = load<Build>(folder, "build");
    if (!build) continue;
    const verdicts = Object.keys(build.platforms ?? {}).flatMap(
      (platform) => load<Verify>(folder, `verify-${slug(platform)}`) ?? [],
    );
    const passed = verdicts.every((verdict) => verdict.passed);
    const released = load<Publish>(folder, "publish");
    if (build.status === "failed" || build.status === "skipped" || !passed) failed = true;
    if (released && released.status !== "released") failed = true;
    const check = verdicts.length ? (passed ? "passed" : "rejected") : "–";
    rows.push(`| ${image.id} | ${build.status} | ${check} | ${released?.tag ?? released?.status ?? "–"} |`);
    const errors = verdicts.flatMap(({ platform, errors }) => errors.map((error) => `${platform}: ${error}`));
    for (const line of [build.detail, ...errors, released?.detail].filter(Boolean)) {
      findings.push(`- **${image.id}**: ${String(line).split("\n").slice(0, 6).join(" | ")}`);
    }
    const all = (part: "blocking" | "inherited" | "unfixed") => merge(verdicts.map(({ gate }) => gate[part]));
    findings.push(...list(image.id, "blocks the release", all("blocking")));
    findings.push(...list(image.id, "is still open, as in the published image", all("inherited")));
    findings.push(...list(image.id, "has no fix yet", all("unfixed")));
  }
  const text = [
    "| Image | Build | Verify | Release |",
    "|---|---|---|---|",
    ...rows,
    ...(findings.length ? ["", "### Findings", "", ...findings] : []),
    ...endOfLife(context),
  ].join("\n");
  return { text, failed };
}

export function endOfLife(context: Context): string[] {
  const images = pastEol(context.catalog, context.today, 90);
  if (!images.length) return [];
  const lines = images.map((image) => `- **${image.id}**: security support ends on ${image.eol}`);
  return ["", "### End of life within 90 days", "", ...lines];
}

export function list(image: string, state: string, findings: Finding[]): string[] {
  return findings.map(
    ({ cve, severity, package: name, version, fix }) =>
      `- **${image}**: ${cve} (${severity}) in ${name} ${version} ${state}${fix ? `, fixed in ${fix}` : ""}`,
  );
}
