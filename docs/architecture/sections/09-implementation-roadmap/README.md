# Umsetzungsplan

1. **Kern und Referenz.** Katalog, Werkzeug und GitHub-Actions-Pipeline. Abgenommen, wenn alle Varianten signiert in der
   Registry liegen und eine Änderung an der Basis genau deren Kinder erreicht.
2. **Erster Abnehmer.** Eine Anwendung bezieht ihre Images aus dem Katalog. Abgenommen, wenn ein neuer Digest ohne
   Handarbeit als Pull Request ankommt und zusammengeführt wird.
3. **Fremde Images.** Spiegelung mit Signaturprüfung und laufendem Scan, danach das befristete Patchen. Abgenommen, wenn
   ein Hersteller-Image gespiegelt, gescannt und einmal gepatcht wurde.
4. **Weitere Plattformen.** Pipeline-Dateien für GitLab und Azure DevOps auf demselben Kern. Abgenommen, wenn beide
   denselben Katalog ohne Änderung am Werkzeug bauen.

Die zweite und dritte Phase sind voneinander unabhängig. Die vierte lohnt sich, sobald ein Kunde feststeht, dessen
Plattform zum Testen bereitsteht.
