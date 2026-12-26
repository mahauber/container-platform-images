# Offene Fragen

## Wie lange bleiben alte Releases in der Registry?
- Zuständig: Betrieb der Registry

Bestimmt, wie weit ein Rollback zurückreicht und wie viel Speicher anfällt.

## Erzwingt der Cluster signierte Images?
- Zuständig: Kubernetes-Plattform

Kyverno oder der Sigstore Policy Controller können die Signatur prüfen. Ohne Richtlinie bleibt sie ein Nachweis ohne Wirkung.

## Welche fremden Images sind im Einsatz, und was sagt der Support dazu?
- Zuständig: Produkt-Teams, Einkauf

Entscheidet je Image zwischen Spiegeln und Patchen.
