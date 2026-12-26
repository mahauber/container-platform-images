import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { must, run } from "./run.ts";

export const SBOM = "spdxjson";
export const PROVENANCE = "slsaprovenance1";
export const SCAN = "vuln";

export async function publishedDigest(ref: string): Promise<string | undefined> {
  const result = await run("crane", ["digest", ref]);
  if (result.code === 0) return result.stdout.trim();
  if (/MANIFEST_UNKNOWN|NAME_UNKNOWN|NOT_FOUND|404|DENIED: requested access/i.test(result.stderr)) return undefined;
  throw new Error(`cannot read ${ref}:\n${result.stderr.trim()}`);
}

export async function publishedPlatforms(repository: string, digest: string): Promise<Record<string, string>> {
  const index = JSON.parse(await must("crane", ["manifest", `${repository}@${digest}`])) as {
    manifests: { digest: string; platform: { os: string; architecture: string } }[];
  };
  return Object.fromEntries(
    index.manifests.map((entry) => [`${entry.platform.os}/${entry.platform.architecture}`, entry.digest]),
  );
}

export async function compressedSize(ref: string): Promise<number> {
  const { layers } = JSON.parse(await must("crane", ["manifest", ref])) as { layers: { size: number }[] };
  return layers.reduce((sum, layer) => sum + layer.size, 0);
}

export async function tags(repository: string): Promise<string[]> {
  return (await must("crane", ["ls", repository])).split("\n").filter(Boolean);
}

export async function sign(ref: string): Promise<void> {
  await must("cosign", ["sign", "--yes", ...(await signArgs()), ref]);
}

export async function attest(ref: string, type: string, predicate: string): Promise<void> {
  await must("cosign", ["attest", "--yes", ...(await signArgs()), "--type", type, "--predicate", predicate, ref]);
}

export async function verifySignature(ref: string): Promise<void> {
  await must("cosign", ["verify", ...verifyArgs(), ref]);
}

export async function attestation<T>(ref: string, type: string): Promise<T> {
  const output = await must("cosign", ["verify-attestation", ...verifyArgs(), "--type", type, ref]);
  const envelopes = output.trim().split("\n").filter(Boolean);
  const statement = JSON.parse(
    Buffer.from((JSON.parse(envelopes[envelopes.length - 1]) as { payload: string }).payload, "base64").toString(),
  ) as { predicate: T };
  return statement.predicate;
}

async function signArgs(): Promise<string[]> {
  const key = process.env.COSIGN_KEY;
  if (!key) return [];
  offline ??= offlineConfig();
  return ["--key", key, "--signing-config", await offline];
}

function verifyArgs(): string[] {
  const { COSIGN_KEY, COSIGN_PUBLIC_KEY, SIGNER_IDENTITY, SIGNER_ISSUER } = process.env;
  const key = COSIGN_PUBLIC_KEY ?? COSIGN_KEY;
  if (key) return ["--key", key, "--insecure-ignore-tlog", "--private-infrastructure"];
  if (!SIGNER_IDENTITY || !SIGNER_ISSUER) {
    throw new Error("set COSIGN_PUBLIC_KEY, or SIGNER_IDENTITY and SIGNER_ISSUER for keyless signatures");
  }
  return ["--certificate-identity-regexp", SIGNER_IDENTITY, "--certificate-oidc-issuer", SIGNER_ISSUER];
}

let offline: Promise<string> | undefined;

async function offlineConfig(): Promise<string> {
  const file = join(mkdtempSync(join(tmpdir(), "cosign-")), "signing-config.json");
  writeFileSync(file, await must("cosign", ["signing-config", "create"]));
  return file;
}
