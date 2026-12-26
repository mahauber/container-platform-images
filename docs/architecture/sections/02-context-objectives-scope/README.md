# Kontext, Ziele und Abgrenzung

## Ausgangslage

Das Repository enthielt Skripte, die eine Liste von Images der Reihe nach bauten. Die Pakete kamen aus dem
Entwicklungszweig von Alpine, ohne festgehaltene Versionen. Die Stückliste wurde erzeugt und wieder gelöscht, der Scan
warnte nur, und Abhängigkeiten zwischen Images waren nicht beschrieben. Das Azure-CLI-Image installierte die Azure CLI
erst beim Start des Containers, sodass sie in keiner Prüfung auftauchte.

## Ziele

Nach der Umsetzung gilt: Jedes Image ist höchstens einen Tag älter als seine Paketquellen. Für jedes veröffentlichte
Image ist nachweisbar, was darin steckt, woraus es entstand und wer es signiert hat. Eine behebbare Schwachstelle löst
ohne menschliches Zutun einen Neubau aus, der alle abhängigen Images erreicht. Für den Notfall gibt es je einen
Handgriff für Neubau und Rückkehr zum letzten Stand.

## Systemkontext

![Systemkontext des Image-Blueprints](../../diagrams/context.drawio.png)

Der Blueprint steht zwischen den Paketquellen und den Anwendungen. Die Registry ist die einzige Schnittstelle zu den
Abnehmern: Der Blueprint braucht keinen Zugriff auf deren Repositories.

## Abgrenzung

Nicht enthalten sind der Betrieb der Registry, die Bereitstellung in Kubernetes und das Bauen der Anwendungen selbst. Ob
ein Cluster nur signierte Images startet, entscheidet eine Richtlinie dort; der Blueprint liefert die Signatur dafür.
