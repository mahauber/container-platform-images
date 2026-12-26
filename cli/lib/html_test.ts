import { describe, expect, test } from "bun:test";
import type { Image } from "./catalog.ts";
import { escapeHtml, imagePage, indexPage } from "./html.ts";
import { countBySeverity, type Entry, releaseTags, spdxPackages } from "./inventory.ts";

const image: Image = {
  id: "python:3.14",
  name: "python",
  tag: "3.14",
  path: "python/3.14",
  builder: "apko",
  parent: "alpine:3.24",
  args: {},
  user: "65532",
  tests: [],
};
const site = { registry: "ghcr.io/example", generatedOn: "2026-12-26T12:00:00Z", identity: "^x$", issuer: "https://i" };
const entry: Entry = {
  image,
  children: [],
  digest: "sha256:abc",
  releasedOn: "2026-12-26T10:00:00Z",
  reason: "<script>alert(1)</script>",
  platforms: [{ platform: "linux/amd64", digest: "sha256:def", size: 20_000_000, packages: [], sbom: "sbom.json" }],
  releases: [{ tag: "3.14-20261226.1", digest: "sha256:abc" }],
  findings: [
    { cve: "CVE-2026-1", severity: "high", package: "openssl", version: "1", fix: "2" },
    { cve: "CVE-2026-2", severity: "critical", package: "zlib", version: "1", fix: null },
  ],
  exceptions: [{ cve: "CVE-2026-1", reason: "not reachable", expires: "2027-01-31" }],
};

describe("pages", () => {
  test("escape values from outside", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
    expect(imagePage(site, entry)).not.toContain("<script>alert");
  });

  test("show the pinned reference, the most severe finding first and the exception", () => {
    const page = imagePage(site, entry);
    expect(page).toContain("FROM ghcr.io/example/python:3.14@sha256:abc");
    expect(page.indexOf("CVE-2026-2")).toBeLessThan(page.indexOf("CVE-2026-1"));
    expect(page).toContain("accepted until 2027-01-31: not reachable");
    expect(page).toContain("no fix yet");
  });

  test("an unpublished variant is listed as such and not as clean", () => {
    const missing = { ...entry, digest: undefined, findings: [], platforms: [] };
    expect(indexPage(site, [missing])).toContain("not published");
    expect(indexPage(site, [missing])).not.toContain("none</");
  });
});

describe("inventory", () => {
  test("keeps the releases of one variant, newest first", () => {
    const all = ["3.14", "3.14-20261225.2", "3.14-20261226.9", "3.14-20261226.10", "3.14-dev-20261226.1", "sha256-x"];
    expect(releaseTags("3.14", all)).toEqual(["3.14-20261226.10", "3.14-20261226.9", "3.14-20261225.2"]);
  });

  test("counts unknown severities as low", () => {
    expect(countBySeverity([{ ...entry.findings[0], severity: "negligible" }]).low).toBe(1);
  });

  test("reads packages with a package URL only", () => {
    const refs = [{ referenceType: "purl", referenceLocator: "pkg:apk/alpine/zlib@1" }];
    const document = { packages: [{ name: "zlib", versionInfo: "1", externalRefs: refs }, { name: "rootfs" }] };
    expect(spdxPackages(document)).toEqual([{ name: "zlib", version: "1", type: "apk" }]);
  });
});
