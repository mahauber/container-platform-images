# ADR-009: Bring third-party images through the same pipeline

## Status
Proposed

## Date
2026-12-26

## Context
Databases, operators and vendor images cannot all be built by us, but their vulnerabilities count just as much. Patching
finished images with Copa was tried on `nginx:1.25.3`: fixable critical and high findings, counted by Trivy, went from 150
to 0 on Debian and from 20 to 0 on Alpine. nginx itself stayed old, and a Go program in a Redis image kept all 64 findings.

## Decision
Proposed rule: every image comes through our pipeline and registry, in one of three modes.

- Built by us: bases, runtimes, tools.
- Mirrored, the default for third-party images: copied unchanged by digest, upstream signature checked, SBOM rescanned.
- Mirrored and patched: only while upstream has no release with the fix, with an expiry date and a smoke test.

Images on a distribution past its end of support, or without a maintained upstream, are not accepted.

## Alternatives Considered

### Build everything ourselves
- Pros: one way for all images
- Cons: takes over build, tests and support risk of every vendor
- Not recommended

## Consequences
- A patched image loses the vendor's signature, and some vendors exclude support for modified images.
- Trademark and licence terms have to be checked per image before a patched one is shared outside the company.
