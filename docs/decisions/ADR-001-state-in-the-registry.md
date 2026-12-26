# ADR-001: Keep the intent in Git and the result in the registry

## Status
Accepted

## Date
2026-12-26

## Context
Images are rebuilt without a person involved. Something has to record which package versions a release contains, where it
came from and whether it changed. The blueprint must run on GitHub, GitLab and Azure DevOps, which differ in how a bot
may write to a protected branch.

## Decision
Git holds the catalogue, the definitions and the exceptions. SBOM, scan result, provenance and signature are attached to
the image digest. The provenance carries a fingerprint of definition, parent and package versions; a candidate with the
same fingerprint is dropped. The pipeline never writes to the repository. A rollback moves the tag to an older digest.

## Alternatives Considered

### Lockfiles committed by a bot
- Pros: package versions are visible in the Git history
- Cons: needs write access to the main branch, solved differently on every platform; adds a commit per update
- Rejected: also of little use for a rebuild, because Alpine keeps only the newest version of a package in its index

## Consequences
- The registry becomes critical: without it, evidence and rollback targets are gone.
- Every variant is built at night to find out whether it changed. That costs runner time, but needs no second logic.
- An old release cannot be rebuilt reliably, only reactivated.
