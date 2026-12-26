import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Gate } from "./findings.ts";
import { readJson } from "./layout.ts";
import { sha256 } from "./release.ts";

export type Build = {
  image: string;
  tag: string;
  status: "changed" | "unchanged" | "failed" | "skipped";
  detail?: string;
  digest?: string;
  platforms?: Record<string, string>;
  fingerprint?: string;
  parent?: { name: string; digest: string };
  startedOn: string;
  finishedOn: string;
};
export type Verify = { image: string; platform: string; digest: string; passed: boolean; errors: string[]; gate: Gate };
export type Publish = { image: string; status: "released" | "failed" | "skipped"; detail?: string; tag?: string };

export function save(folder: string, name: string, value: Build | Verify | Publish): void {
  writeFileSync(join(folder, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
}

export function load<T>(folder: string, name: string): T | undefined {
  const file = join(folder, `${name}.json`);
  return existsSync(file) ? readJson<T>(file) : undefined;
}

export function seal(folder: string): string {
  const files = readdirSync(folder).filter((name) => name === "build.json" || name.endsWith(".spdx.json"));
  return sha256(
    files
      .sort()
      .map((name) => `${name} ${sha256(readFileSync(join(folder, name)))}`)
      .join("\n"),
  );
}

export function slug(platform: string): string {
  return platform.replaceAll("/", "-");
}
