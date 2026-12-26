import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { Upstream } from "./sources.ts";

export type Trigger = { reason: string; revision: string; source: string; builder: string };

export function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function hashFolders(root: string, folders: string[]): string {
  const files = folders.flatMap((folder) => walk(join(root, folder))).sort();
  return sha256(files.map((file) => `${relative(root, file)} ${sha256(readFileSync(file))}`).join("\n"));
}

export function fingerprint(definition: string, parent: string | undefined, packages: string[]): string {
  return sha256([definition, parent ?? "", ...[...packages].sort()].join("\n"));
}

export function nextTag(tag: string, today: string, existing: string[]): string {
  const prefix = `${tag}-${today.replaceAll("-", "")}.`;
  const used = existing.filter((name) => name.startsWith(prefix)).map((name) => Number(name.slice(prefix.length)));
  return `${prefix}${Math.max(0, ...used.filter(Number.isInteger)) + 1}`;
}

export function provenance(input: {
  image: string;
  tag: string;
  fingerprint: string;
  parent?: { name: string; digest: string };
  upstreams: Upstream[];
  trigger: Trigger;
  startedOn: string;
  finishedOn: string;
}) {
  const { image, tag, trigger, parent } = input;
  return {
    buildDefinition: {
      buildType: "https://github.com/mahauber/container-platform-images/build/v1",
      externalParameters: { image, tag, reason: trigger.reason },
      internalParameters: { fingerprint: input.fingerprint },
      resolvedDependencies: [
        { uri: `git+${trigger.source}`, digest: { gitCommit: trigger.revision } },
        ...input.upstreams.map(({ uri, digest }) => ({ uri, digest: { sha256: digest.replace("sha256:", "") } })),
        ...(parent ? [{ uri: `oci:${parent.name}`, digest: { sha256: parent.digest.replace("sha256:", "") } }] : []),
      ],
    },
    runDetails: {
      builder: { id: trigger.builder },
      metadata: { startedOn: input.startedOn, finishedOn: input.finishedOn },
    },
  };
}

function walk(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
