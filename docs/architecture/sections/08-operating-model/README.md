# Betriebsmodell und Governance

## Rollen

Das Plattform-Team pflegt Katalog, Ausnahmen und Pipeline und reagiert auf rote Läufe und das Issue mit offenen Funden.
Produkt-Teams binden Images über den Digest ein, nutzen die Renovate-Voreinstellung und verantworten die Tests ihrer
Anwendung.

## Abläufe

Eine neue Variante ist ein Pull Request mit Katalogeintrag und Definition. Die Pipeline baut und prüft sie, bevor jemand
zustimmt. 90 Tage vor dem Support-Ende weist der Bericht auf eine Variante hin; Nachfolger und Ablösung werden dann
geplant. Ausnahmen haben immer eine Begründung und ein Ablaufdatum.

Upstream-Images und Werkzeuge aktualisiert Renovate im Blueprint selbst. Eine Wartezeit vor der Übernahme schützt vor
manipulierten Veröffentlichungen.

## Aufbewahrung

Die Registry behält feste Release-Tags so lange, wie ein Rollback möglich sein soll. Eine Aufräumregel darf Images samt
ihren Nachweisen nur gemeinsam löschen. Die Dauer legt der Kunde fest.

## Überwachung

Bleiben Zeitpläne unbemerkt aus, veralten die Images still. GitHub schaltet Zeitpläne in öffentlichen Repositories nach
60 Tagen ohne Aktivität ab. Zum Betrieb gehört daher eine Überwachung von außen, die das Alter des letzten Laufs prüft.
