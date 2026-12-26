# Anhang

## Katalog

| Image | Varianten auf Alpine | Varianten auf Debian |
|---|---|---|
| `static` | `stable` | – |
| `alpine` | `3.24`, `3.23` | – |
| `debian-slim` | – | `trixie` |
| `python` | `3.14`, `3.14-dev`, `3.13` | `3.14-debian` |
| `node` | `24`, `24-dev`, `26` | `26-debian` |
| `java` | `25`, `25-dev`, `21`, `21-dev` | `25-debian` |
| `dotnet` | `10.0`, `10.0-dev`, `11.0` | – |
| `nginx` | `1.30` | – |
| `network-toolbox` | `stable` | – |
| `azure-cli` | – | `2` |

## Quellen

- [apko](https://github.com/chainguard-dev/apko) und die öffentlichen
  [Image-Konfigurationen von Chainguard](https://github.com/chainguard-images/images)
- [Copa, Patchen fertiger Images](https://github.com/project-copacetic/copacetic)
- [Sicherheitsmeldung zum Trivy-Vorfall](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23)
- [Red Hat zur Unterstützung veränderter Images](https://access.redhat.com/articles/2726611)

## Begriffe

- **Digest**: Prüfsumme, die genau einen Image-Stand bezeichnet.
- **SBOM, Stückliste**: Verzeichnis aller Pakete in einem Image.
- **Provenance, Herkunftsnachweis**: signierte Angabe, woraus und wodurch ein Image entstand.
- **musl, glibc**: Implementierungen der C-Standardbibliothek; vorkompilierte Programme passen meist nur zu einer.
