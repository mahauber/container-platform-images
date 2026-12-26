import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { build } from "./commands/build.ts";
import { plan } from "./commands/plan.ts";
import { publish } from "./commands/publish.ts";
import { rollback } from "./commands/rollback.ts";
import { scanPublished } from "./commands/scan.ts";
import { site } from "./commands/site.ts";
import { endOfLife, list, summary } from "./commands/summary.ts";
import { verify } from "./commands/verify.ts";
import { brokenDefinitions, jobs, parseCatalog } from "./lib/catalog.ts";
import type { Context } from "./lib/context.ts";
import { parseExceptions } from "./lib/findings.ts";
import { sourceErrors } from "./lib/sources.ts";

const HELP = `Usage: mise run images <command> [options]

Commands:
  check                    validate the catalogue, the exceptions and where sources come from
  plan <selection>         print the images to build, children included, as a JSON list
  build <image...|json>    build candidates into the output folder and print their seals as JSON
  verify                   test and scan the candidates
  publish                  push, sign, attest and tag the verified candidates
  summary                  print the result as Markdown, exit 1 when an image failed
  scan                     scan the published SBOMs and print open findings as Markdown
  site                     write the image overview as static pages to <out>/site
  rollback <variant> <to>  move the moving tag back to a release tag or digest

Selection for plan, can be combined:
  --all                    every image
  --image <name[:variant]> one image or variant, repeatable
  --since <git ref>        images changed since a commit
  --cve <id>               published images that contain this CVE
  --vulnerable             published images with a fixable finding at or above the severity

Options:
  --registry <prefix>      registry and path, default $IMAGE_REGISTRY
  --platform <os/arch>     build or verify only this platform, repeatable
  --out <folder>           output folder, default out
  --reason <text>          why this run was started, recorded in the provenance
  --jobs                   plan: print one list per level with what a pipeline job needs
  --seals <json>           publish: output of build, refuses candidates changed since
  --force                  build: release even when nothing changed
  --dry-run                publish, rollback: change nothing

Signing: COSIGN_KEY and COSIGN_PUBLIC_KEY (file or KMS URI), or keyless with
SIGNER_IDENTITY (regular expression) and SIGNER_ISSUER.`;

const root = resolve(import.meta.dir, "..");
const { values, positionals } = readArgs();
const [command, ...rest] = positionals;

function readArgs() {
  try {
    return parse();
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${HELP}`);
    process.exit(2);
  }
}

function parse() {
  return parseArgs({
    args: Bun.argv.slice(2),
    options: {
      all: { type: "boolean", default: false },
      image: { type: "string", multiple: true, default: [] },
      since: { type: "string" },
      cve: { type: "string" },
      vulnerable: { type: "boolean", default: false },
      registry: { type: "string", default: process.env.IMAGE_REGISTRY },
      platform: { type: "string", multiple: true, default: [] },
      out: { type: "string", default: "out" },
      reason: { type: "string", default: "manual" },
      jobs: { type: "boolean", default: false },
      seals: { type: "string" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: true,
    strict: true,
  });
}

function context(registryNeeded = true): Context {
  if (registryNeeded && !values.registry) throw new Error("--registry or IMAGE_REGISTRY is required");
  const catalog = parseCatalog(readFileSync(join(root, "catalog.yaml"), "utf8"));
  if (values.platform.length) catalog.platforms = values.platform;
  return {
    root,
    out: resolve(root, values.out),
    registry: values.registry ?? "",
    catalog,
    exceptions: parseExceptions(readFileSync(join(root, "exceptions.yaml"), "utf8")),
    today: new Date().toISOString().slice(0, 10),
  };
}

async function main(): Promise<number> {
  switch (command) {
    case "check": {
      const broken = brokenDefinitions(context(false).catalog, root);
      if (broken.length) throw new Error(broken.join("\n"));
      const errors = sourceErrors(context(false).catalog, root);
      if (errors.length) throw new Error(errors.join("\n"));
      return 0;
    }
    case "plan": {
      const { all, image, since, cve, vulnerable } = values;
      if (!all && !image.length && !since && !cve && !vulnerable) return usage();
      const registryNeeded = Boolean(cve || vulnerable);
      const current = context(registryNeeded);
      const selected = await plan(current, { all, images: image, since, cve, vulnerable });
      console.log(JSON.stringify(values.jobs ? jobs(current.catalog, selected) : selected.map(({ id }) => id)));
      return 0;
    }
    case "build": {
      const names = rest.length === 1 && rest[0].startsWith("[") ? (JSON.parse(rest[0]) as string[]) : rest;
      if (!names.length) return usage();
      const { seals, failed } = await build(context(), names, values.force);
      console.log(JSON.stringify(seals));
      return failed ? 1 : 0;
    }
    case "verify":
      return (await verify(context())) ? 0 : 1;
    case "publish": {
      const trigger = {
        reason: values.reason,
        revision: process.env.SOURCE_REVISION ?? "unknown",
        source: process.env.SOURCE_URL ?? "local",
        builder: process.env.BUILDER_ID ?? "local",
      };
      return (await publish(context(), trigger, values.seals ? JSON.parse(values.seals) : undefined)) ? 0 : 1;
    }
    case "summary": {
      const result = summary(context(false));
      console.log(result.text);
      return result.failed ? 1 : 0;
    }
    case "scan": {
      const scans = await scanPublished(context());
      const open = scans.flatMap(({ image, gate }) => [
        ...list(image, "is open", gate.blocking),
        ...list(image, "has no fix yet", gate.unfixed),
      ]);
      const known = new Set(scans.map(({ image }) => image));
      const missing = [...context().catalog.images.keys()].filter((id) => !known.has(id));
      const lines = [
        ...missing.map((id) => `- **${id}**: not published or not readable`),
        ...open,
        ...endOfLife(context()),
      ];
      console.log(lines.length ? lines.join("\n") : "No open findings.");
      return 0;
    }
    case "site":
      await site(context(), resolve(root, values.out, "site"));
      return 0;
    case "rollback":
      if (rest.length !== 2) return usage();
      await rollback(context(), rest[0], rest[1], values["dry-run"]);
      return 0;
    default:
      return usage();
  }
}

function usage(): number {
  if (values.help) console.log(HELP);
  else console.error(HELP);
  return values.help ? 0 : 2;
}

try {
  process.exitCode = values.help ? usage() : await main();
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
