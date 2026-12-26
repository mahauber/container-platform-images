# ADR-007: Sign keyless on GitHub and with a KMS key elsewhere

## Status
Accepted

## Date
2026-12-26

## Context
Consumers and clusters must be able to check that an image comes from this pipeline. A stored signing key can be stolen
and has to be rotated.

## Decision
On GitHub cosign signs with the identity token of the workflow. Sigstore issues a certificate for the workflow
`variant.yml` on `main` that is valid for ten minutes, and records the signature in its public log. Where that is not
possible, `COSIGN_KEY` names a key file or a KMS key, and nothing goes into the public log.

## Alternatives Considered

### A key for every platform
- Pros: one way for all; nothing public
- Cons: a secret to store, protect and rotate
- Rejected as default

## Consequences
- Repository and workflow name are public in the log. Customers who do not want that use a key.
- Renaming the workflow or the branch changes the identity, and existing policies reject new images.
- Azure DevOps needs the key, because the public Sigstore does not trust its tokens.
- The way with a key file is covered by the end-to-end test; a KMS key has not been tried yet.
