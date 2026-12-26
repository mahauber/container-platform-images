# Container platform images

Blueprint for container base images that rebuild themselves: every night, when a CVE with a fix appears, and on demand.
Images built on top follow in the same run. Works with any Git platform and any OCI registry; GitHub Actions is the
reference.

## Images

`catalog.yaml` is the list of all images, versions and flavors.

| Flavor | Meaning |
|---|---|
| no suffix, `python:3.14` | small runtime on Alpine, runs as user 65532 |
| `-debian`, `python:3.14-debian` | same runtime on glibc, for software without musl builds |
| `-dev`, `python:3.14-dev` | package manager and compiler for build stages, runs as root |

`<variant>` moves with every release, `<variant>-<yyyymmdd>.<n>` stays. Pin the digest and let Renovate update it:

```dockerfile
FROM ghcr.io/mahauber/container-platform-images/python:3.14-dev@sha256:… AS build
FROM ghcr.io/mahauber/container-platform-images/python:3.14@sha256:…
```

Repositories that use the images extend the Renovate preset. It opens a pull request per new digest and merges it when
the tests pass:

```json
{ "extends": ["config:recommended", "github>mahauber/container-platform-images//renovate/consumers"] }
```

The [image overview](https://mahauber.github.io/container-platform-images/) shows every variant with its open findings,
packages, SBOMs and releases.

## How a release happens

1. `plan` selects the variants and everything that builds on them. Every variant then runs as a job chain of its own, all
   variants of a level in parallel, parents before children.
2. `build` creates candidates and SBOMs. A candidate with the same packages, definition and parent as the published image
   is dropped.
3. `verify` tests and scans on each architecture. A new finding at or above the configured severity blocks when a fix
   exists.
4. `publish` pushes by digest, signs, attaches SBOM, scan and provenance, and moves the tag last.

| Trigger | Selection |
|---|---|
| nightly | every variant |
| every 6 hours | published variants whose SBOM now has a fixable finding |
| push to `main` | changed variants |
| manual | a CVE, single images or all |

## In an emergency

```sh
gh workflow run images.yml -f reason="CVE-2026-1234" -f cve=CVE-2026-1234
gh workflow run rollback.yml -f variant=python:3.14 -f target=3.14-20261226.1
```

A rollback lasts until the next run. Set `hold: <reason>` on the variant in `catalog.yaml` to keep it. Findings that
cannot be fixed yet are listed in the issue "Open image findings"; accept one with an expiry date in `exceptions.yaml`.

## Where the content comes from

`mise run images check` enforces these rules, in CI on every change:

- Upstream images come from the registries in `catalog.yaml` and are pinned by digest.
- Alpine packages are verified with the keys in `images/alpine/keys`, Debian packages with the keyring of the pinned image.
- Python and npm packages are pinned by hash in a lockfile.
- Any other download uses the vendor's signature, or `ADD --checksum=sha256:…`. `curl` and `wget` in a `RUN` are rejected.

A child is only built on a parent whose signature is valid. The provenance names commit, parent and upstream image.

## Verify an image

```sh
cosign verify ghcr.io/mahauber/container-platform-images/python:3.14 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity https://github.com/mahauber/container-platform-images/.github/workflows/variant.yml@refs/heads/main
```

`examples/kyverno/verify-images.yaml` lets a cluster do the same check on every pod.

Signatures are keyless: GitHub's identity token replaces a key, and the workflow name becomes part of the public Rekor
log. Set `COSIGN_KEY` and `COSIGN_PUBLIC_KEY` to a file or a KMS URI to sign with a key of your own and without the log.

Why it is built this way: [docs/decisions](docs/decisions/README.md). The concept with diagrams, in German:
[docs/architecture](docs/architecture/README.md).

## Development

```sh
mise install
mise run lint
mise run test
mise run images --help
```

`mise run setup` creates a local builder, registry and key for `mise run test:e2e`; `mise run teardown` removes them.
