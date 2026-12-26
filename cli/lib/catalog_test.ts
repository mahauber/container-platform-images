import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  brokenDefinitions,
  changedEntries,
  changedImages,
  jobs,
  levels,
  order,
  parseCatalog,
  pastEol,
  withDescendants,
} from "./catalog.ts";

const root = join(import.meta.dir, "..", "..");
const text = readFileSync(join(root, "catalog.yaml"), "utf8");
const catalog = parseCatalog(text);
const ids = (images: { id: string }[]) => images.map((image) => image.id).sort();
const minimal = (images: string) => `platforms: [linux/amd64]\nseverity: high\nimages:\n${images}`;

describe("catalogue of this repository", () => {
  test("has a readable definition for every image", () => {
    expect(brokenDefinitions(catalog, root)).toEqual([]);
  });

  test("a change to debian-slim reaches grandchildren and nothing on Alpine", () => {
    expect(ids(withDescendants(catalog, ["debian-slim"]))).toEqual([
      "azure-cli:2",
      "debian-slim:trixie",
      "java:25-debian",
      "node:26-debian",
      "python:3.14-debian",
    ]);
  });

  test("a change to one Alpine version leaves the other one alone", () => {
    expect(ids(withDescendants(catalog, ["alpine:3.23"]))).toEqual(["alpine:3.23"]);
    expect(ids(withDescendants(catalog, ["alpine:3.24"]))).not.toContain("alpine:3.23");
  });

  test("a name without variant selects every variant", () => {
    expect(ids(withDescendants(catalog, ["node"]))).toEqual(["node:24", "node:24-dev", "node:26", "node:26-debian"]);
    expect(() => withDescendants(catalog, ["nope"])).toThrow("not in catalog.yaml");
  });

  test("every level only depends on earlier ones", () => {
    const seen = new Set<string>();
    for (const level of levels(order(catalog))) {
      for (const image of level) if (image.parent) expect(seen.has(image.parent)).toBe(true);
      for (const image of level) seen.add(image.id);
    }
    expect(seen.size).toBe(catalog.images.size);
  });

  test("parents come before children", () => {
    const sorted = order(catalog).map((image) => image.id);
    for (const image of catalog.images.values()) {
      if (image.parent) expect(sorted.indexOf(image.parent)).toBeLessThan(sorted.indexOf(image.id));
    }
  });
});

describe("parseCatalog", () => {
  test("rejects cycles", () => {
    const text = minimal(`  a: { builder: buildkit, parent: "b:1", variants: { "1": {} } }
  b: { builder: buildkit, parent: "a:1", variants: { "1": {} } }`);
    expect(() => parseCatalog(text)).toThrow("cycle");
  });

  test("rejects unknown parents, unknown keys and args for apko", () => {
    const one = (keys: string) => minimal(`  a: { builder: apko, variants: { "1": { ${keys} } } }`);
    expect(() => parseCatalog(one("parent: x"))).toThrow("does not exist");
    expect(() => parseCatalog(one("parnet: x"))).toThrow("unknown key parnet");
    expect(() => parseCatalog(one("args: { A: b }"))).toThrow("apko takes no args");
  });

  test("variants override defaults and add tests", () => {
    const text = minimal(`  a:
    builder: buildkit
    tests: [[one]]
    variants:
      "1": {}
      "1-dev": { user: "0", tests: [[two]] }`);
    const { images } = parseCatalog(text);
    expect(images.get("a:1")).toMatchObject({ user: "65532", tests: [["one"]] });
    expect(images.get("a:1-dev")).toMatchObject({ user: "0", tests: [["one"], ["two"]] });
  });
});

describe("selection", () => {
  test("maps changed files to variants", () => {
    expect(changedImages(catalog, ["images/nginx/nginx.conf", "README.md"])).toEqual(["nginx:1.30"]);
    expect(changedImages(catalog, ["images/node/24/apko.yaml"])).toEqual(["node:24"]);
    expect(changedImages(catalog, ["images/java/alpine/Dockerfile"])).toHaveLength(4);
    expect(changedImages(catalog, ["docs/x.md"])).toEqual([]);
    expect(changedImages(catalog, ["cli/main.ts"])).toHaveLength(catalog.images.size);
  });

  test("ignores tests of the tool and the overview pages", () => {
    expect(changedImages(catalog, ["cli/lib/catalog_test.ts", "cli/site/style.css", "cli/lib/html.ts"])).toEqual([]);
  });

  test("groups jobs by level and names the parent only when it is part of the run", () => {
    const [first, second, third, ...rest] = jobs(catalog, withDescendants(catalog, ["debian-slim"]));
    expect(first.map(({ id }) => id)).toEqual(["debian-slim:trixie"]);
    expect(second).toHaveLength(3);
    expect(third).toEqual([
      {
        id: "azure-cli:2",
        builder: "buildkit",
        folder: "azure-cli/2",
        artifact: "azure-cli-2",
        parentFolder: "python/3.14-debian",
        parentArtifact: "python-3.14-debian",
      },
    ]);
    expect(rest).toEqual([]);
    expect(jobs(catalog, withDescendants(catalog, ["azure-cli"]))[0][0].parentArtifact).toBe("");
  });

  test("finds changed catalogue entries", () => {
    const after = parseCatalog(text.replace("node:26.15.1-alpine3.24", "node:26.15.2-alpine3.24"));
    expect(changedEntries(catalog, after)).toEqual(["node:26"]);
  });

  test("reports variants past their end of life", () => {
    expect(ids(pastEol(catalog, "2027-11-01"))).toEqual(["alpine:3.23"]);
    expect(pastEol(catalog, "2027-01-01")).toEqual([]);
  });
});
