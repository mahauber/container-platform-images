# ADR-006: Release automatically and reach consumers through Renovate

## Status
Accepted

## Date
2026-12-26

## Context
A fix is worth little while it waits for a person. Consumers live in other repositories, possibly on other platforms.

## Decision
A variant that passes tests and scan is released without approval. A new finding with a fix blocks. A finding that the
published image has too does not, because the candidate is no worse. Consumers pin the digest and extend a Renovate
preset, which opens a pull request per digest and merges it when their tests pass.

## Alternatives Considered

### Approval of every rebuild
- Pros: a person sees every change
- Cons: slows patches down and becomes a reflex
- Rejected

### Starting the pipelines of consumers directly
- Pros: faster
- Cons: a separate integration per platform and rights in foreign repositories
- Rejected

## Consequences
- The tests of the consumer are the last check before production.
- A rollback lasts until the next run unless the variant is set to `hold`.
- Findings without a fix need a person. They are collected in one issue.
