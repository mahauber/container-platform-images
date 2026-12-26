# Fachliches Konzept

## Katalog

Der Katalog ist die einzige Liste aller Images. Jede Variante ist eine eigene Einheit mit eigenem Parent, eigenem
Support-Ende und eigenem Release. Eine Schwachstelle in Java 21 betrifft Java 25 daher nicht.

Die Benennung folgt einem Muster: `python:3.14` ist die schlanke Laufzeit auf Alpine, `python:3.14-debian` dieselbe auf
glibc, `python:3.14-dev` enthält zusätzlich Paketmanager und Compiler für Build-Stufen. Aufgenommen wird, was jemand
braucht und pflegt; Varianten entstehen nicht automatisch aus Kombinationen.

![Kaskade im Katalog](../../diagrams/cascade.drawio.png)

Ändert sich `alpine:3.24`, folgen alle Images der oberen Hälfte. Das Azure-CLI-Image zeigt die Kaskade über drei Stufen.

## Normalbetrieb

| Anlass | Umfang |
|---|---|
| jede Nacht | alle Varianten; veröffentlicht wird nur, was sich geändert hat |
| alle sechs Stunden | Varianten, deren Stückliste eine neue behebbare Schwachstelle enthält |
| Änderung im Repository | geänderte Varianten und ihre Kinder |
| Start von Hand | Varianten mit einer bestimmten Schwachstelle, einzelne oder alle |

## Beispiel: neue Schwachstelle in OpenSSL

![Ablauf bei einer neuen CVE mit verfügbarem Fix](../../diagrams/cveFlow.drawio.png)

Der Abgleich nutzt die gespeicherten Stücklisten und braucht die Images selbst nicht. Enthält der Neubau die Korrektur,
folgen alle abhängigen Images im selben Lauf. Anwendungen erhalten danach ihren Pull Request.

Fehlt eine Korrektur, hilft kein Neubau. Der Fund erscheint in einem Issue, das die Pipeline aktuell hält. Wer ihn
begründet akzeptiert, trägt eine Ausnahme mit Ablaufdatum ein; danach zählt er wieder.

## Übersicht

Eine statische Seite zeigt jede Variante mit offenen Funden, Paketen, Stücklisten zum Herunterladen und bisherigen
Releases. Sie entsteht nach jedem Lauf aus der Registry und braucht keinen eigenen Dienst. Bei internen Images gehört sie
in ein internes Netz, weil sie offene Schwachstellen nennt.

## Notfall

![Rollback und Sperre im Notfall](../../diagrams/emergency.drawio.png)

Ein Rollback setzt den beweglichen Tag auf ein früheres Release und prüft vorher dessen Signatur. Er wirkt sofort, würde
aber vom nächsten Lauf überholt. Der Eintrag `hold` im Katalog nimmt die Variante deshalb aus dem Betrieb, bis jemand die
Ursache behoben hat.
