# ADR-005: Run one job chain per variant and separate building from publishing

## Status
Accepted

## Date
2026-12-26

## Context
A single build job for all variants ran for more than 15 minutes without finishing, and would grow with every image. In
March 2026 malicious releases of the scanner Trivy stole credentials from the pipelines that ran it.

## Decision
Every variant runs `build`, `verify` and `publish` as a chain of its own. All variants of a dependency level run in
parallel, parents first. Only `publish` may write to the registry. It takes the candidate from `build` and nothing but the
verdict from `verify`; a seal over build data and SBOMs travels as job output, and any difference stops the release.
`verify` runs natively on amd64 and arm64.

The logic lives in the CLI. Workflow files only select, pass on and grant permissions.

## Alternatives Considered

### One job for everything
- Pros: simple, no artifacts between jobs
- Cons: duration grows with the catalogue; the scanner runs next to registry credentials
- Rejected

## Consequences
- Duration depends on the depth of the catalogue and the slowest image. The first full run took about 11 minutes for
  three levels, apart from `azure-cli`.
- A failing variant does not stop the others. Its children build on the last published state.
- A fourth level needs another job in the workflow.
- Locks apply per variant, so a scheduled run cannot displace a waiting emergency run of another image.
