# ADR-008: Accept only sources whose anchor lies in the repository

## Status
Accepted

## Date
2026-12-26

## Context
A signature on our image says nothing about what went into it. Without a key in the repository, apko fetches the Alpine
keys from the Alpine website on every build.

## Decision
Each source is checked against something stored in Git: Alpine packages against the keys in `images/alpine/keys`, upstream
images against a digest and a list of allowed registries, Python and npm packages against hashes in a lockfile, any other
download against a vendor signature or a SHA-256 checksum. A child is built only on a parent with a valid signature.
`check` rejects anything without an anchor before a build starts. New upstream versions wait three days.

## Alternatives Considered

### Rely on HTTPS and tags
- Pros: nothing to maintain
- Cons: whoever controls the source or a tag controls our images
- Rejected

### Verify Microsoft's signature with notation
- Pros: proves the origin of the .NET image
- Cons: a further tool for one image
- Rejected for now

## Consequences
- With a swapped Alpine key of the same name the build fails; this was tried. A new key under another name is still
  accepted from the Alpine website.
- No signatures were found for the official Docker images in use. Their digest prevents a later exchange, it does not
  prove that the original was good.
- Alpine still signs its index with SHA-1.
