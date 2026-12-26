import { SEVERITIES, type Severity } from "./catalog.ts";

export type Finding = { cve: string; severity: string; package: string; version: string; fix: string | null };
export type Exception = { cve: string; image?: string; reason: string; expires: string };
export type Gate = { blocking: Finding[]; inherited: Finding[]; unfixed: Finding[]; accepted: Finding[] };

type GrypeReport = {
  distro?: { name?: string; version?: string };
  matches: {
    vulnerability: { id: string; severity: string; fix: { state: string; versions: string[] } };
    relatedVulnerabilities?: { id: string }[];
    artifact: { name: string; version: string };
  }[];
};

export function parseGrype(text: string): Finding[] {
  const report = JSON.parse(text) as GrypeReport;
  if (!report.distro?.name) {
    throw new Error("the scanner recognised no distribution in the SBOM, so its result says nothing");
  }
  const findings = new Map<string, Finding>();
  for (const { vulnerability, relatedVulnerabilities, artifact } of report.matches) {
    const cve = vulnerability.id.startsWith("CVE-")
      ? vulnerability.id
      : (relatedVulnerabilities?.find((related) => related.id.startsWith("CVE-"))?.id ?? vulnerability.id);
    const finding = {
      cve,
      severity: vulnerability.severity.toLowerCase(),
      package: artifact.name,
      version: artifact.version,
      fix: vulnerability.fix.state === "fixed" ? (vulnerability.fix.versions[0] ?? "yes") : null,
    };
    findings.set(key(finding), finding);
  }
  return [...findings.values()].sort((a, b) => key(a).localeCompare(key(b)));
}

export function parseExceptions(text: string): Exception[] {
  const entries = ((Bun.YAML.parse(text) as { exceptions?: Exception[] })?.exceptions ?? []) as Exception[];
  const errors: string[] = [];
  for (const [index, entry] of entries.entries()) {
    const name = entry.cve ?? `entry ${index + 1}`;
    if (!entry.cve) errors.push(`${name}: cve is required`);
    if (!entry.reason) errors.push(`${name}: reason is required`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(entry.expires))) errors.push(`${name}: expires must be a quoted date`);
  }
  if (errors.length) throw new Error(`exceptions.yaml is invalid:\n- ${errors.join("\n- ")}`);
  return entries;
}

export function gate(
  image: string,
  candidate: Finding[],
  published: Finding[],
  exceptions: Exception[],
  minimum: Severity,
  today: string,
): Gate {
  const result: Gate = { blocking: [], inherited: [], unfixed: [], accepted: [] };
  const known = new Set(published.map((finding) => `${finding.cve} ${finding.package}`));
  for (const finding of candidate) {
    if (SEVERITIES.indexOf(finding.severity as Severity) < SEVERITIES.indexOf(minimum)) continue;
    const accepted = exceptions.some(
      (entry) =>
        entry.cve === finding.cve &&
        (!entry.image || entry.image === image || entry.image === image.split(":")[0]) &&
        entry.expires >= today,
    );
    if (accepted) result.accepted.push(finding);
    else if (!finding.fix) result.unfixed.push(finding);
    else if (known.has(`${finding.cve} ${finding.package}`)) result.inherited.push(finding);
    else result.blocking.push(finding);
  }
  return result;
}

function key(finding: Finding): string {
  return `${finding.cve} ${finding.package} ${finding.version}`;
}
