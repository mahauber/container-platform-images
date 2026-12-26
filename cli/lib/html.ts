import type { Exception, Finding } from "./findings.ts";
import { countBySeverity, type Entry, LEVELS } from "./inventory.ts";

export type Site = { registry: string; source?: string; generatedOn: string; identity?: string; issuer?: string };

const ICONS: Record<string, string> = { critical: "◆", high: "▲", medium: "●", low: "○" };

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string,
  );
}

const e = escapeHtml;

export function indexPage(site: Site, entries: Entry[]): string {
  const published = entries.filter((entry) => entry.digest);
  const open = countBySeverity(published.flatMap((entry) => entry.findings));
  const fixable = published.reduce((sum, entry) => sum + (entry.gate?.blocking.length ?? 0), 0);
  const rows = entries.map((entry) => {
    const { image, digest, platforms } = entry;
    const counts = countBySeverity(entry.findings);
    const score = counts.critical * 1e6 + counts.high * 1e3 + counts.medium;
    const size = platforms[0]?.size ?? 0;
    return `<tr data-search="${e(`${image.id} ${flavor(image.tag)} ${image.parent ?? ""}`.toLowerCase())}">
<th scope="row"><a href="${e(folder(entry))}/">${e(image.id)}</a>${image.hold ? ' <span class="note">on hold</span>' : ""}</th>
<td>${e(flavor(image.tag))}</td>
<td data-sort="${score}">${digest ? severities(counts) : `<span class="note">${e(entry.error ? "not readable" : "not published")}</span>`}</td>
<td class="number" data-sort="${size}">${size ? megabytes(size) : "–"}</td>
<td data-sort="${e(entry.releasedOn ?? "")}">${e(day(entry.releasedOn))}</td>
<td data-sort="${e(image.eol ?? "")}">${e(image.eol ?? "–")}</td>
</tr>`;
  });
  return layout(
    site,
    "",
    "Container images",
    `<p class="lead">Base images, runtimes and tools that rebuild themselves. Pull from <code>${e(site.registry)}</code>.</p>
<dl class="tiles">
<div><dt>Variants published</dt><dd>${published.length} <small>of ${entries.length}</small></dd></div>
<div><dt>Critical and high findings</dt><dd>${open.critical + open.high}</dd></div>
<div><dt>of these fixable now</dt><dd>${fixable}</dd></div>
</dl>
<label class="search">Filter <input type="search" id="filter" placeholder="python, dev, debian …" autocomplete="off"></label>
<div class="scroll"><table id="images" class="sortable">
<thead><tr><th>Image</th><th>Flavor</th><th>Open findings</th><th class="number">Size</th><th>Released</th><th>Support until</th></tr></thead>
<tbody>
${rows.join("\n")}
</tbody></table></div>
<p class="legend">${LEVELS.map((level) => `<span class="severity ${level}">${ICONS[level]}</span> ${level}`).join(" · ")}. Size is the compressed download for one architecture.</p>`,
  );
}

export function imagePage(site: Site, entry: Entry): string {
  const { image, digest } = entry;
  const ref = `${site.registry}/${image.name}`;
  const facts = [
    ["Flavor", e(flavor(image.tag))],
    ["Runs as user", e(image.user)],
    ["Built with", e(image.builder)],
    ["Builds on", image.parent ? link(image.parent) : "–"],
    ["Used by", entry.children.length ? entry.children.map(link).join(", ") : "–"],
    ["Support until", e(image.eol ?? "–")],
    ["Released", `${e(day(entry.releasedOn))}${entry.reason ? `, ${e(entry.reason)}` : ""}`],
    ["Source", entry.source && entry.revision ? commit(entry.source, entry.revision) : "–"],
  ];
  const body = digest
    ? `${code("Use it", `FROM ${ref}:${image.tag}@${digest}`)}
${verifyCommand(site, `${ref}@${digest}`)}
${findings(entry)}
${contents(entry)}
${releases(entry)}`
    : `<p class="note">${e(entry.error ?? "This variant is not published yet.")}</p>`;
  return layout(
    site,
    "../../",
    image.id,
    `${image.hold ? `<p class="note">On hold: ${e(image.hold)}</p>` : ""}
<dl class="facts">${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join("")}</dl>
${body}`,
  );
}

export function folder(entry: Entry): string {
  return `${entry.image.name}/${entry.image.tag}`;
}

function flavor(tag: string): string {
  if (tag.endsWith("-dev")) return "dev";
  if (tag.endsWith("-debian") || tag === "trixie") return "debian";
  return "runtime";
}

function findings(entry: Entry): string {
  if (!entry.findings.length) return "<h2>Findings</h2><p>No known vulnerabilities.</p>";
  const accepted = new Map(entry.exceptions.map((exception) => [exception.cve, exception]));
  const rank = (finding: Finding) => {
    const index = LEVELS.indexOf(finding.severity as (typeof LEVELS)[number]);
    return index < 0 ? LEVELS.length : index;
  };
  const rows = [...entry.findings]
    .sort((a, b) => rank(a) - rank(b) || Number(!a.fix) - Number(!b.fix) || a.cve.localeCompare(b.cve))
    .map(
      (finding) => `<tr><th scope="row">${cve(finding.cve)}</th>
<td data-sort="${rank(finding)}"><span class="severity ${e(finding.severity)}">${ICONS[finding.severity] ?? "○"}</span> ${e(finding.severity)}</td>
<td>${e(finding.package)}</td><td>${e(finding.version)}</td><td>${status(finding, accepted.get(finding.cve))}</td></tr>`,
    );
  return `<h2>Findings</h2>
<p>${severities(countBySeverity(entry.findings))}</p>
<div class="scroll"><table class="sortable"><thead><tr><th>Vulnerability</th><th>Severity</th><th>Package</th><th>Installed</th><th>Status</th></tr></thead>
<tbody>${rows.join("\n")}</tbody></table></div>`;
}

function status(finding: Finding, exception?: Exception): string {
  if (exception) return `accepted until ${e(exception.expires)}: ${e(exception.reason)}`;
  return finding.fix ? `fixed in ${e(finding.fix)}` : '<span class="note">no fix yet</span>';
}

function contents(entry: Entry): string {
  const [first] = entry.platforms;
  if (!first) return "";
  const downloads = entry.platforms.map(
    ({ platform, size, sbom }) =>
      `<li><a href="${e(sbom)}" download>SBOM ${e(platform)}</a>, SPDX, image ${megabytes(size)}</li>`,
  );
  const rows = first.packages.map(
    ({ name, version, type }) => `<tr><th scope="row">${e(name)}</th><td>${e(version)}</td><td>${e(type)}</td></tr>`,
  );
  return `<h2>Contents</h2>
<ul>${downloads.join("")}</ul>
<details><summary>${first.packages.length} packages on ${e(first.platform)}</summary>
<div class="scroll"><table class="sortable"><thead><tr><th>Package</th><th>Version</th><th>Type</th></tr></thead><tbody>${rows.join("\n")}</tbody></table></div></details>`;
}

function releases(entry: Entry): string {
  const rows = entry.releases.map(
    ({ tag, digest }) =>
      `<tr><th scope="row">${e(tag)}</th><td><code>${e(digest)}</code></td><td>${digest === entry.digest ? "current" : ""}</td></tr>`,
  );
  return `<h2>Releases</h2>
<div class="scroll"><table><thead><tr><th>Tag</th><th>Digest</th><th></th></tr></thead><tbody>${rows.join("\n")}</tbody></table></div>`;
}

function verifyCommand(site: Site, ref: string): string {
  if (!site.identity || !site.issuer) return "";
  return code(
    "Verify the signature",
    `cosign verify ${ref} \\
  --certificate-oidc-issuer '${site.issuer}' \\
  --certificate-identity-regexp '${site.identity}'`,
  );
}

function code(title: string, text: string): string {
  return `<h2>${title}</h2><div class="code"><pre><code>${e(text)}</code></pre><button type="button" class="copy">Copy</button></div>`;
}

function severities(counts: Record<string, number>): string {
  const shown = LEVELS.filter((level) => counts[level]);
  if (!shown.length) return '<span class="severity good">✓</span> none';
  return shown
    .map(
      (level) =>
        `<span class="count" title="${level}"><span class="severity ${level}">${ICONS[level]}</span> ${counts[level]}<span class="sr"> ${level}</span></span>`,
    )
    .join(" ");
}

function cve(id: string): string {
  const url = id.startsWith("CVE-") ? `https://nvd.nist.gov/vuln/detail/${id}` : `https://github.com/advisories/${id}`;
  return /^(CVE|GHSA)-/.test(id) ? `<a href="${e(url)}">${e(id)}</a>` : e(id);
}

function link(id: string): string {
  return `<a href="../../${e(id.replace(":", "/"))}/">${e(id)}</a>`;
}

function commit(source: string, revision: string): string {
  const url = source.replace(/^git\+/, "");
  if (!url.startsWith("https://")) return e(revision.slice(0, 7));
  return `<a href="${e(`${url}/commit/${revision}`)}">${e(revision.slice(0, 7))}</a>`;
}

function day(date?: string): string {
  return date?.slice(0, 10) ?? "–";
}

function megabytes(bytes: number): string {
  return `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;
}

function layout(site: Site, base: string, title: string, content: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<link rel="stylesheet" href="${base}style.css">
<script src="${base}site.js" defer></script>
</head>
<body>
<header><nav><a href="${base || "./"}">All images</a>${site.source ? `<a href="${e(site.source)}">Source</a>` : ""}</nav></header>
<main>
<h1>${e(title)}</h1>
${content}
</main>
<footer>Scanned with Grype on ${e(site.generatedOn.slice(0, 16).replace("T", " "))} UTC. Data: <a href="${base}images.json">images.json</a></footer>
</body>
</html>
`;
}
