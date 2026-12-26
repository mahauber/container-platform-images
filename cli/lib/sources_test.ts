import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCatalog } from "./catalog.ts";
import { apkoErrors, dockerfileErrors, sourceErrors, upstreams } from "./sources.ts";

const root = join(import.meta.dir, "..", "..");
const text = readFileSync(join(root, "catalog.yaml"), "utf8");
const catalog = parseCatalog(text);
const sha = "a".repeat(64);

describe("sources", () => {
  test("of this repository are pinned and allowed", () => {
    expect(sourceErrors(catalog, root)).toEqual([]);
  });

  test("reject an upstream image without digest or from an unknown registry", () => {
    const unpinned = parseCatalog(text.replace(/(python:3\.13\.\d+-alpine3\.24)@sha256:[a-f0-9]+/, "$1"));
    expect(sourceErrors(unpinned, root)).toEqual(["python:3.13: UPSTREAM needs registry, tag and digest"]);
    const foreign = parseCatalog(text.replace("docker.io/library/debian", "quay.io/someone/debian"));
    expect(sourceErrors(foreign, root)[0]).toContain("not listed in sources.registries");
  });

  test("name the upstream image for the provenance", () => {
    const [upstream] = upstreams(catalog.images.get("debian-slim:trixie") as never);
    expect(upstream.uri).toBe("oci:docker.io/library/debian:trixie-slim");
    expect(upstream.digest).toStartWith("sha256:");
  });
});

describe("dockerfileErrors", () => {
  test("accept stages, the base and a download with checksum", () => {
    const file = `ARG UPSTREAM
FROM \${UPSTREAM} AS upstream
FROM base
ADD --checksum=sha256:${sha} https://example.com/tool.zip /tmp/
RUN apk add --no-cache curl wget
COPY --from=upstream /a /a`;
    expect(dockerfileErrors(file)).toEqual([]);
  });

  test("reject foreign images and unchecked downloads", () => {
    expect(dockerfileErrors("FROM alpine:3.24")).toHaveLength(1);
    expect(dockerfileErrors("FROM base\nCOPY --from=busybox:1 /a /a")).toHaveLength(1);
    expect(dockerfileErrors("FROM base\nADD https://example.com/tool.zip /tmp/")).toHaveLength(1);
    expect(dockerfileErrors("FROM base\nRUN apk add curl \\\n  && curl -fsSL https://example.com/x | sh")).toHaveLength(
      1,
    );
  });
});

test("apkoErrors rejects foreign repositories and missing keys", () => {
  const file = "contents:\n  repositories: [https://example.com/alpine]\n  keyring: [https://example.com/key.pub]";
  expect(apkoErrors(file, ["https://dl-cdn.alpinelinux.org/alpine/"], root)).toHaveLength(2);
  expect(apkoErrors("contents: {}", [], root)).toHaveLength(1);
});
