# Instructions for agents

- `catalog.yaml` is the only list of images. A new image needs an entry and a folder below `images/`, nothing else.
- Image builds run in GitHub Actions. Do not build the catalogue on a workstation; `mise run lint` and `mise run test`
  are the local checks.
- Provider-specific logic stays in the workflow files. The CLI in `cli/` must run unchanged on GitLab and Azure DevOps.

- The pipeline runs one job chain per variant and one matrix per level. A fourth level of parents needs another
  `level` job in `.github/workflows/images.yml`; the plan job fails until it exists.

## Decisions

- Decisions live in `docs/decisions/`. Change one by adding a record that supersedes it, and update the affected section
  of `docs/architecture/` in the same change.

## Sources

- New content needs a pin in the repository: digest, lockfile hash or `ADD --checksum`. Do not loosen `cli/lib/sources.ts`
  to get a build through; extend `sources` in `catalog.yaml` and say why.
- Take a new signing key from two independent places and compare them before it goes into `images/*/keys`.

## Traps

- `kyverno apply` runs share a local Sigstore cache. In parallel they fail and report a valid signature as missing.

- Grype finds nothing in the SBOM apko writes, because it does not recognise the distribution in it, and reports
  success. Syft creates every SBOM, and a scan without a distribution counts as failed.
- apko runs no package triggers. Alpine fills the Java trust store in one, so Java images use a Dockerfile.
- Alpine keeps only the newest version of a package in its index. An old release cannot be rebuilt; roll back by digest.
- `nodejs-current` in Alpine lags behind upstream, `nodejs` (LTS) does not.
- A tool from Alpine that is written in Go carries its own modules. Fixes for them arrive only with a new package.
- The npm package of Alpine bundles outdated modules with known vulnerabilities, `node:*-dev` installs npm from the
  npm registry instead.
- Trivy recognises no distribution in the Debian SBOMs of Syft and reports nothing. Changing the scanner means changing
  the SBOM generator too.
- GitHub disables schedules in public repositories after 60 days without activity.
