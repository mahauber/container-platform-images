# Lösungsoptionen

## Bauwerkzeug

apko setzt Images aus fertigen Paketen zusammen. Es kennt keine frei ausführbaren Schritte, weshalb der Inhalt
vollständig beschrieben und das Ergebnis reproduzierbar ist. BuildKit verarbeitet Dockerfiles und kann alles, legt sich
aber auf keinen Paketstand fest. Nur apko zu verwenden hieße, jede Software ohne Alpine-Paket selbst zu paketieren; nur
Dockerfiles zu verwenden hieße, auf die Reproduzierbarkeit zu verzichten.

Empfohlen ist die Kombination: apko, wo Alpine die Software als Paket führt, BuildKit für alles andere. apko führt keine
Installationsskripte der Pakete aus. Alpine erzeugt damit den Zertifikatsspeicher für Java, deshalb entstehen die
Java-Images mit BuildKit. Chainguard, der Hersteller von apko, umgeht das mit einem eigenen Paket, das den Speicher
bereits enthält. Ein eigenes Paket-Repository lohnt sich erst, wenn mehrere solcher Fälle zusammenkommen.

## Basisdistribution

Alpine ist klein und führt Python 3.14, Node 24, Java 21 und 25 sowie .NET 10 in aktuellen Versionen. Es verwendet musl
statt glibc, womit manche vorkompilierte Software nicht läuft. Debian deckt diesen Fall ab. Wolfi böte glibc zusammen mit
apko, hängt aber an einem einzelnen Anbieter. Empfohlen ist Alpine als Standard und Debian als benannte Variante.

## Reaktion der Abnehmer

Der Blueprint könnte die Pipelines der Anwendungen direkt starten. Dafür bräuchte er je Plattform eine eigene Anbindung
und Rechte in fremden Repositories. Empfohlen ist Renovate: Es erkennt den neuen Digest, öffnet einen Pull Request und
führt ihn bei grünen Tests zusammen. Das funktioniert auf allen genannten Plattformen gleich und bleibt in der Historie
der Anwendung sichtbar.

## Fremde Images

Eine Regel, nach der jedes Image selbst gebaut werden muss, scheitert an Datenbanken, Operatoren und Hersteller-Images:
Der Nachbau übernimmt deren Build und Tests, oft auch deren Support-Risiko. Empfohlen ist stattdessen die Regel, dass
jedes Image durch die eigene Pipeline und Registry kommt, in einem von drei Modi.

| Modus | Einsatz | Behandlung |
|---|---|---|
| Selbst gebaut | Basis, Laufzeiten, Werkzeuge | vollständige Pipeline |
| Gespiegelt | Standard für fremde Images | unveränderte Kopie, Signatur geprüft, laufend gescannt |
| Gespiegelt und gepatcht | vorübergehend, solange ein Upstream-Release mit Korrektur fehlt | Pakete der Distribution mit Copa aktualisiert, mit Ablaufdatum |

Images auf einer abgekündigten Distribution oder ohne aktive Pflege werden nicht zugelassen. Im Versuch mit
`nginx:1.25.3` senkte Copa die behebbaren Funde ab Schweregrad „hoch“ von 150 auf 0, bei der Alpine-Variante von 20
auf 0. Die Anwendung selbst blieb unverändert, und ein in Go geschriebenes Hilfsprogramm im Redis-Image behielt alle 64
Funde. Die Hersteller-Signatur gilt für ein gepatchtes Image nicht mehr, und mancher Hersteller schließt Support für
veränderte Images aus.
