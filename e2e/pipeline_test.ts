import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grype } from "../cli/commands/scan.ts";
import { gate } from "../cli/lib/findings.ts";
import { type RunResult, run } from "../cli/lib/run.ts";
import type { Build } from "../cli/lib/state.ts";

setDefaultTimeout(300_000);

const source = join(import.meta.dir, "..");
const work = mkdtempSync(join(tmpdir(), "image-e2e-"));
const registry = `${process.env.IMAGE_REGISTRY}/e2e-${Date.now()}`;
const platform = process.arch === "arm64" ? "linux/arm64" : "linux/amd64";
const branch = ["alpine:3.24", "network-toolbox:stable", "nginx:1.30"];
const catalog = `platforms: [${platform}]
severity: high
sources: { registries: [], packages: ["https://dl-cdn.alpinelinux.org/alpine/"] }
images:
  static: { builder: apko, variants: { stable: {} } }
  alpine: { builder: apko, path: alpine/3.24, variants: { "3.24": {} } }
  nginx: { builder: buildkit, parent: "alpine:3.24", variants: { "1.30": { tests: [[nginx, -t]] } } }
  network-toolbox: { builder: apko, parent: "alpine:3.24", variants: { stable: {} } }
`;

async function ok(cmd: string, ...args: string[]): Promise<string> {
  const result = await run(cmd, args, { IMAGE_REGISTRY: registry });
  if (result.code !== 0) throw new Error(`${cmd} ${args.join(" ")}\n${result.stdout}${result.stderr}`);
  return result.stdout.trim();
}
const cli = (...args: string[]) => ok("bun", "run", join(work, "cli", "main.ts"), ...args);
const tryCli = (...args: string[]): Promise<RunResult> =>
  run("bun", ["run", join(work, "cli", "main.ts"), ...args], { IMAGE_REGISTRY: registry });
const git = (...args: string[]) =>
  ok(
    "git",
    "-C",
    work,
    "-c",
    "user.name=e2e",
    "-c",
    "user.email=e2e@example.com",
    "-c",
    "commit.gpgsign=false",
    ...args,
  );
const digest = (name: string) => ok("crane", "digest", `${registry}/${name}`);
const state = (name: string) =>
  JSON.parse(readFileSync(join(work, "out", ...name.split(":"), "build.json"), "utf8")) as Build;

async function release(names: string[]): Promise<void> {
  await cli("build", ...names, "--platform", platform);
  await cli("verify", "--platform", platform);
  await cli("publish", "--platform", platform, "--reason", "e2e");
  await cli("summary");
}

beforeAll(async () => {
  for (const path of ["cli", "images", "exceptions.yaml"]) {
    cpSync(join(source, path), join(work, path), { recursive: true });
  }
  writeFileSync(join(work, "catalog.yaml"), catalog);
  await git("init", "--quiet");
  await git("add", "cli", "images", "catalog.yaml", "exceptions.yaml");
  await git("commit", "--quiet", "--message", "start");
  await release(["static:stable", ...branch]);
});

afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("pipeline", () => {
  test("a run without changes releases nothing", async () => {
    await cli("build", ...branch, "--platform", platform);
    expect(branch.map((name) => state(name).status)).toEqual(["unchanged", "unchanged", "unchanged"]);
  });

  test("a change to alpine releases alpine and its children on the new parent, then rolls back", async () => {
    const before = await digest("alpine:3.24");
    const untouched = await digest("static:stable");
    const file = join(work, "images", "alpine", "3.24", "apko.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("    - tzdata\n", "    - tzdata\n    - tree\n"));
    await git("commit", "--quiet", "--all", "--message", "change");

    const planned = JSON.parse(await cli("plan", "--since", "HEAD~1")) as string[];
    expect(planned.sort()).toEqual(branch);
    await release(planned);

    const after = await digest("alpine:3.24");
    expect(after).not.toBe(before);
    expect(state("nginx:1.30").parent?.digest).toBe(after);
    expect(await digest("static:stable")).toBe(untouched);

    const first = (await ok("crane", "ls", `${registry}/alpine`)).split("\n").find((tag) => tag.endsWith(".1")) ?? "";
    await cli("rollback", "alpine:3.24", first);
    expect(await digest("alpine:3.24")).toBe(before);
  });

  test("an unsigned image is refused as rollback target", async () => {
    await ok("crane", "copy", `${registry}/static:stable`, `${registry}/foreign:1`);
    await ok(
      "crane",
      "mutate",
      "--platform",
      platform,
      `${registry}/foreign:1`,
      "--label",
      "changed=yes",
      "--tag",
      `${registry}/static:unsigned`,
    );
    const result = await tryCli("rollback", "static:stable", "unsigned");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("no signatures found");
  });
});

describe("inputs", () => {
  test("a child refuses a parent that is not signed", async () => {
    const parent = `${registry}/alpine:3.24`;
    await ok("crane", "mutate", "--platform", platform, parent, "--label", "changed=yes", "--tag", parent);
    rmSync(join(work, "out"), { recursive: true, force: true });
    const result = await tryCli("build", "nginx:1.30", "--platform", platform);
    expect(result.code).toBe(1);
    expect(state("nginx:1.30").detail).toContain("no signatures found");
  });
});

test("the scanner still finds a known vulnerability", async () => {
  const findings = await grype(join(import.meta.dir, "vulnerable.spdx.json"));
  expect(gate("canary", findings, [], [], "high", "2026-12-26").blocking.length).toBeGreaterThan(0);
});
