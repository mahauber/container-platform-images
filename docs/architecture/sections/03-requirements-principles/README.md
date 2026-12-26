# Anforderungen und Gestaltungsprinzipien

## Fachliche Anforderungen

Images werden regelmäßig und ohne Eingriff neu gebaut. Ein Neubau lässt sich zusätzlich von Hand anstoßen, für eine
bestimmte Schwachstelle, ein einzelnes Image oder alle. Baut ein Image auf einem anderen auf, folgt es automatisch. Zu
jedem Image gibt es eine Stückliste. Ein Image kann in mehreren Versionen und Ausprägungen vorliegen.

## Qualitätsanforderungen

- Neue Schwachstellen werden spätestens nach sechs Stunden erkannt.
- Behebbare Funde ab Schweregrad „hoch“ blockieren die Veröffentlichung.
- Schlägt ein Schritt fehl, bleibt der veröffentlichte Stand unverändert.
- Jedes Image läuft auf amd64 und arm64 und wird auf beiden Architekturen getestet.
- Eine Laufzeit startet ohne Root-Rechte und mit schreibgeschütztem Dateisystem.

## Rahmenbedingungen

Der Blueprint muss mit GitHub, GitLab, Azure DevOps und vergleichbaren Plattformen funktionieren und mit jeder Registry,
die den OCI-Standard erfüllt.

## Prinzipien

**Git enthält die Absicht, die Registry das Ergebnis.** Im Repository stehen Katalog, Definitionen und Ausnahmen.
Stückliste, Scan, Herkunftsnachweis und Signatur hängen am Image. Die Pipeline schreibt deshalb nie in das Repository
und braucht dafür keine Rechte. Der Preis: Welche Paketversion wann ausgeliefert wurde, zeigt die Registry und nicht die
Git-Historie.

**Logik im Repository, nicht in der Pipeline-Datei.** Die Pipeline ruft Befehle auf, die auf jedem Rechner gleich
laufen. Der Preis ist ein eigenes kleines Werkzeug, das gepflegt werden muss.

**Rechte nach Aufgabe getrennt.** Wer baut oder scannt, darf nicht veröffentlichen.

**Zurück geht es über den Digest.** Alpine führt im Index nur die neueste Version eines Pakets. Ein alter Stand lässt
sich daher nicht verlässlich nachbauen, wohl aber wieder aktivieren, solange er in der Registry liegt.
