import { describe, expect, test } from "bun:test";
import { type Finding, gate, parseExceptions, parseGrype } from "./findings.ts";

const finding = (cve: string, severity = "high", fix: string | null = "2"): Finding => ({
  cve,
  severity,
  package: "openssl",
  version: "1",
  fix,
});
const accept = (cve: string, expires: string, image?: string) => ({ cve, expires, image, reason: "not reachable" });
const run = (candidate: Finding[], published: Finding[] = [], exceptions: ReturnType<typeof accept>[] = []) =>
  gate("python", candidate, published, exceptions, "high", "2026-12-26");

describe("parseGrype", () => {
  test("refuses a report without a distribution", () => {
    expect(() => parseGrype(JSON.stringify({ distro: { name: "" }, matches: [] }))).toThrow("no distribution");
  });

  test("prefers the CVE over the advisory id", () => {
    const match = {
      vulnerability: { id: "GHSA-x", severity: "High", fix: { state: "fixed", versions: ["2"] } },
      relatedVulnerabilities: [{ id: "CVE-2026-1" }],
      artifact: { name: "openssl", version: "1" },
    };
    const report = { distro: { name: "alpine" }, matches: [match, match] };
    expect(parseGrype(JSON.stringify(report))).toEqual([finding("CVE-2026-1")]);
  });
});

describe("gate", () => {
  test("blocks a new finding that has a fix", () => {
    expect(run([finding("CVE-1")]).blocking).toHaveLength(1);
  });

  test("lets a finding pass that the published image has too", () => {
    const result = run([finding("CVE-1")], [finding("CVE-1")]);
    expect(result.blocking).toEqual([]);
    expect(result.inherited).toHaveLength(1);
  });

  test("reports findings without a fix and ignores lower severities", () => {
    const result = run([finding("CVE-1", "critical", null), finding("CVE-2", "medium")]);
    expect(result.blocking).toEqual([]);
    expect(result.unfixed.map(({ cve }) => cve)).toEqual(["CVE-1"]);
  });

  test("an exception counts until its expiry date and for its image only", () => {
    expect(run([finding("CVE-1")], [], [accept("CVE-1", "2026-12-26")]).accepted).toHaveLength(1);
    expect(run([finding("CVE-1")], [], [accept("CVE-1", "2026-12-25")]).blocking).toHaveLength(1);
    expect(run([finding("CVE-1")], [], [accept("CVE-1", "2027-01-31", "node")]).blocking).toHaveLength(1);
  });
});

test("parseExceptions requires a reason and an expiry date", () => {
  expect(() => parseExceptions("exceptions:\n  - cve: CVE-1")).toThrow("reason is required");
  expect(parseExceptions("exceptions: []")).toEqual([]);
});
