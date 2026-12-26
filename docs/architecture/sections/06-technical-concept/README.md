# Technisches Konzept

## Pipeline

![Pipeline mit getrennten Rechten](../../diagrams/pipeline.drawio.png)

Jede Variante durchläuft ihre eigene Kette aus `build`, `verify` und `publish`. Alle Varianten einer Ebene laufen
parallel, Parents vor ihren Kindern. Die Dauer hängt damit vor allem von der Tiefe des Katalogs und dem langsamsten Image
ab, nicht von der Anzahl. Scheitert eine Variante, erscheinen die übrigen trotzdem; ihre Kinder bauen dann auf dem zuletzt
veröffentlichten Stand. Hat sich nichts geändert, entfallen Prüfung und Veröffentlichung.

`publish` erhält den Kandidaten von `build` und von `verify` nur das Urteil. Ein manipulierter Scanner könnte also einen
Fund verschweigen, aber kein Image verändern: Ein Siegel über Build-Daten und Stücklisten wandert als Ausgabe des
Build-Jobs an `publish`, das jede Abweichung ablehnt. Anlass für diese Trennung ist der Angriff auf den Scanner Trivy im
März 2026.

## Änderungen erkennen

Aus Definition, Parent und allen Paketversionen entsteht ein Fingerabdruck. Er steht im signierten Herkunftsnachweis des
veröffentlichten Images. Stimmt der Fingerabdruck des neuen Kandidaten damit überein, wird der Kandidat verworfen. So
entsteht nachts kein neues Release ohne Anlass, und die Abnehmer bleiben von leeren Pull Requests verschont.

## Stückliste und Scan

Syft erzeugt alle Stücklisten, auch für apko-Images. Der Grund ist ein Befund aus dem Versuch: In den Stücklisten von
apko erkannte der Scanner Grype die Distribution nicht und meldete null Funde, obwohl 19 bekannte Schwachstellen
enthalten waren. Ein Scan ohne erkannte Distribution gilt deshalb als Fehler, und ein Test prüft dauerhaft, ob der
Scanner eine bekannte Schwachstelle findet.

Trivy wurde verglichen und verworfen: In den Debian-Stücklisten von Syft erkannte es die Distribution nicht und meldete null
statt 216 Funde. Beim direkten Scan von vier Images fand es keine behebbare Lücke ab „hoch“, die Grype nicht kannte,
übersah aber 57 in Node und Python, die als Programm und nicht als Paket im Image lagen.

Blockiert wird ein Fund, der neu ist und für den es eine Korrektur gibt. Enthält das veröffentlichte Image denselben Fund
bereits, wird der Kandidat trotzdem veröffentlicht, denn er ist nicht schlechter und behebt womöglich anderes.

## Signatur und Nachweise

Jedes Release trägt eine Signatur, einen Herkunftsnachweis nach SLSA sowie je Architektur Stückliste und Scan-Ergebnis.
Auf GitHub signiert die Pipeline ohne Schlüssel über ihre OIDC-Identität. Auf Azure DevOps steht dieses Verfahren mit dem
öffentlichen Sigstore-Dienst nicht zur Verfügung, dort liegt der Schlüssel in einem Key Vault. Der Tag wird erst gesetzt,
wenn die Signatur geprüft ist.

## Vertrauen in fremde Quellen

Eine Signatur auf dem fertigen Image sagt nichts über das, was hineinging. Jede Quelle wird deshalb vor der Verwendung
geprüft, und der dafür nötige Anker liegt im Repository.

| Quelle | Prüfung | Anker |
|---|---|---|
| Alpine-Pakete | Signatur des Paketindex | Schlüssel im Repository |
| Debian-Pakete | Signatur der Paketliste | Schlüsselbund im festgeschriebenen Image |
| Upstream-Images | Digest, erlaubte Registry | Katalog |
| Python- und npm-Pakete | Prüfsumme je Paket | Lockfile |
| Sonstige Downloads, etwa ZIP-Archive | Signatur des Herstellers, sonst SHA-256 | Dockerfile |
| Eigene Parents | Signatur unserer Pipeline | Identität des Workflows |

Liegt der Alpine-Schlüssel nicht im Repository, bezieht apko ihn bei jedem Build von der Alpine-Website. Im Versuch brach
der Build mit einem ausgetauschten Schlüssel ab. Eine automatische Prüfung lehnt Quellen ohne Anker ab, bevor gebaut wird.

Drei Grenzen bleiben. Für die geprüften offiziellen Docker-Images von Debian, Python, Node und Temurin war keine Signatur
auffindbar; ihr Digest schützt vor einem späteren Austausch, nicht vor einem manipulierten Original. Microsoft signiert
seine Images, die Prüfung erfordert mit notation ein weiteres Werkzeug und ist nicht umgesetzt. Alpine signiert seinen
Index noch mit SHA-1. Gegen manipulierte Veröffentlichungen hilft Abstand, weshalb neue Upstream-Versionen drei Tage
warten.

Wirksam wird die eigene Signatur erst, wenn jemand sie prüft. Eine Kyverno-Regel für den Cluster liegt als Beispiel bei.
Sie ließ das signierte Image zu und lehnte ein unsigniertes sowie eines mit fremder Workflow-Identität ab.

## Härtung

Laufzeit-Images enthalten keine Compiler und starten als Benutzer 65532. Die Tests laufen ohne Netz, ohne Capabilities
und mit schreibgeschütztem Dateisystem, also unter Bedingungen, wie sie ein gehärteter Cluster vorgibt.

## Werkzeuge

Alle Werkzeuge sind mit Version und Prüfsumme festgeschrieben, Aktionen und Upstream-Images über ihren Digest.
