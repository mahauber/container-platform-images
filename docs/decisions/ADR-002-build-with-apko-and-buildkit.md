# ADR-002: Build with apko where Alpine has the package and with BuildKit otherwise

## Status
Accepted

## Date
2026-12-26

## Context
Images should be reproducible and small. Not all software exists as an Alpine package, and some packages need their
installation scripts.

## Decision
apko assembles images from Alpine packages. BuildKit builds Debian images, runtimes that Alpine does not carry or carries
too late, and packages that rely on triggers. Java is such a case: Alpine fills its trust store in a trigger, which apko
does not run.

## Alternatives Considered

### Only apko and melange
- Pros: declarative throughout; Chainguard works this way
- Cons: no Debian; software outside Alpine has to be packaged and maintained by us
- Rejected: worth it only when several packages need it

### Only Dockerfiles
- Pros: known to everyone, one way to build
- Cons: not tied to a package state
- Rejected: gives up reproducibility where it is free

## Consequences
- Two ways to build have to be understood. The catalogue names the builder per variant.
- arm64 parts of BuildKit images are emulated on amd64 runners, which is slow for `azure-cli`.
