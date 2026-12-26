# ADR-003: Alpine is the default, Debian a named flavor

## Status
Accepted

## Date
2026-12-26

## Context
Most workloads want a small image with few findings. Some software exists only for glibc: vendor binaries, some Python
wheels and native Node modules.

## Decision
A variant without suffix is based on Alpine. `-debian` is the same runtime on Debian, `-dev` adds package manager and
compiler and runs as root. Every version and flavor is an explicit entry with its own parent, end of support and release.

## Alternatives Considered

### Debian as default
- Pros: no compatibility questions
- Cons: on the day of this decision `debian-slim` had 66 critical and high findings, none with a fix, and Alpine none
- Rejected: glibc is needed by a minority

### Wolfi
- Pros: glibc together with apko
- Cons: depends on a single vendor
- Rejected: may return if glibc variants become common

### A matrix that generates versions times flavors
- Pros: short catalogue
- Cons: creates variants nobody uses, which still have to be scanned and fixed
- Rejected

## Consequences
- Teams choose musl or glibc deliberately.
- End of support of an Alpine variant is that of the Alpine branch or of the runtime, whichever comes first.
