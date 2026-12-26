# Zusammenfassung

Container-Images veralten, ohne dass sich an ihnen etwas ändert. Ein Image, das heute sauber ist, enthält in wenigen
Wochen bekannte Schwachstellen, und mit ihm jede Anwendung, die darauf aufbaut. In vielen Umgebungen fällt das erst bei
einem Audit oder einem Vorfall auf. Dann fehlt die Antwort auf zwei Fragen: Welche Images sind betroffen, und wie kommt
die Korrektur in alle Anwendungen?

Der Blueprint beantwortet beide automatisch. Ein Katalog beschreibt alle Images, ihre Versionen und ihre Abhängigkeiten.
Eine Pipeline baut sie jede Nacht und gleicht alle sechs Stunden die gespeicherten Stücklisten mit neuen Schwachstellen
ab. Gibt es eine Korrektur, entsteht ein neues Image, danach alles, was darauf aufbaut. Anwendungen in anderen
Repositories erhalten den neuen Stand als Pull Request. Veröffentlicht wird nur, was Tests und Scan besteht und signiert
ist. Ein Mensch greift ein, wenn etwas scheitert, wenn es noch keine Korrektur gibt oder wenn es schneller gehen muss.

Die Images basieren überwiegend auf Alpine, weil kleine Images weniger Angriffsfläche haben und Alpine die gängigen
Laufzeiten aktuell hält. Debian gibt es als Variante für Software, die glibc voraussetzt. Fremde Images werden nicht
nachgebaut, sondern durch dieselbe Pipeline und dieselbe Registry geführt.

Die Logik liegt vollständig im Repository und nicht in der Pipeline-Sprache eines Anbieters. GitHub Actions ist die
Referenz; GitLab und Azure DevOps benötigen jeweils nur eine dünne Pipeline-Datei.

Offen sind die Anbindung fremder Images und die beiden weiteren Plattformen. Nächster Schritt ist ein Pilot mit einer
Anwendung, die ihre Images aus dem Katalog bezieht.
