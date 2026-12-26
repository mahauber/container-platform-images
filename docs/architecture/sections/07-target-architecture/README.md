# Zielarchitektur

Der Blueprint besteht aus einem Repository, einer Pipeline und einer Registry; ein eigener Dienst läuft nicht. Der
Zustand liegt vollständig in der Registry, sodass die Pipeline jederzeit auf eine andere Plattform umziehen kann.

![Kontext der Zielarchitektur](../../diagrams/context.drawio.png)

Entschieden ist die Kombination aus apko und BuildKit, Alpine als Standard mit Debian als Variante, die automatische
Freigabe bei bestandener Prüfung und Renovate als Weg zu den Abnehmern. Verworfen wurden ein reiner apko-Ansatz, reine
Dockerfiles, die Freigabe jedes Neubaus durch Menschen und der direkte Start fremder Pipelines.

Damit verbunden sind drei Folgen. Aktualisierungen erreichen Anwendungen ohne Freigabe im Blueprint, weshalb deren eigene
Tests die letzte Instanz sind. Die Registry wird zum kritischen System, denn mit ihr gingen Nachweise und
Rückkehrpunkte verloren. Und musl bleibt eine bewusste Entscheidung je Anwendung: Wer glibc braucht, wählt die
Debian-Variante.
