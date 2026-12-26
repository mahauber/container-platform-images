# ADR-004: Create SBOMs with Syft and scan them with Grype

## Status
Accepted

## Date
2026-12-26

## Context
New vulnerabilities are found by scanning stored SBOMs, not images. Scanner and SBOM generator therefore have to
understand each other. In our tests they often did not, and reported success:

| SBOM | Grype | Trivy |
|---|---|---|
| apko, Alpine with 19 known vulnerabilities | 0 | 19 |
| Syft, `debian-slim` | 216 | 0 |

Scanning four images directly, Trivy found no fixable vulnerability rated high or critical that Grype did not know. Grype
found 57 that Trivy missed, all in Node and Python copied in as a binary.

## Decision
Syft creates every SBOM, also for apko images. Grype scans them. A scan that recognises no distribution counts as failed,
and a test scans an SBOM with a known vulnerability.

## Alternatives Considered

### Trivy
- Pros: also finds misconfigurations and secrets; already used in other projects
- Cons: blind on Syft's Debian SBOMs; misses runtimes installed as a binary
- Rejected: would also mean changing the SBOM generator

### Both scanners
- Pros: a second opinion
- Cons: differing numbers that someone has to reconcile
- Rejected until a customer asks for it

## Consequences
- Changing one of the two tools means testing the pair again.
- The comparison is a sample. No scanner finds vulnerabilities nobody has recorded yet.
