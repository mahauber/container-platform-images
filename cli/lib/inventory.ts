import type { Image } from "./catalog.ts";
import type { Exception, Finding, Gate } from "./findings.ts";

export type Package = { name: string; version: string; type: string };
export type PlatformEntry = { platform: string; digest: string; size: number; packages: Package[]; sbom: string };
export type Release = { tag: string; digest: string };
export type Entry = {
  image: Image;
  children: string[];
  digest?: string;
  releasedOn?: string;
  reason?: string;
  revision?: string;
  source?: string;
  platforms: PlatformEntry[];
  releases: Release[];
  findings: Finding[];
  gate?: Gate;
  exceptions: Exception[];
  error?: string;
};

export const LEVELS = ["critical", "high", "medium", "low"] as const;

export function countBySeverity(findings: Finding[]): Record<string, number> {
  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const { severity } of findings) counts[severity in counts ? severity : "low"]++;
  return counts;
}

export function releaseTags(tag: string, all: string[]): string[] {
  const pattern = /^(\d{8})\.(\d+)$/;
  const parts = (name: string) => pattern.exec(name.slice(tag.length + 1));
  return all
    .filter((name) => name.startsWith(`${tag}-`) && parts(name))
    .sort((a, b) => {
      const [, dayA, runA] = parts(a) as RegExpExecArray;
      const [, dayB, runB] = parts(b) as RegExpExecArray;
      return dayB.localeCompare(dayA) || Number(runB) - Number(runA);
    });
}

export function spdxPackages(document: unknown): Package[] {
  const { packages = [] } = document as {
    packages?: {
      name: string;
      versionInfo?: string;
      externalRefs?: { referenceType: string; referenceLocator: string }[];
    }[];
  };
  return packages
    .flatMap(({ name, versionInfo, externalRefs }) => {
      const purl = externalRefs?.find((ref) => ref.referenceType === "purl")?.referenceLocator;
      const type = purl && /^pkg:([^/]+)\//.exec(purl)?.[1];
      return type ? [{ name, version: versionInfo ?? "", type }] : [];
    })
    .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
}
