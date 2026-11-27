# coreslopper-Release-Pakete sind die Datenquelle der Microsite

Die Microsite pflegt keine eigenen Video-Daten. Ein Sync-Skript liest die Release-Pakete, die coreslopper pro Projekt erzeugt (`<projekt>/renders/release/microsite/<slug>.json` samt Thumbnails, Shorts-Thumbs und Preview-Clips), aus dem geteilten Ordner `D:\coreslopper_videos\` (WSL: `/mnt/d/coreslopper_videos/`) und kopiert sie in die Content Collections der Seite. Nur was coreslopper nicht kennt, steht als Overlay-Datei im Website-Repo (z.B. Highlight-Flag, Gruppierung in Serien und Staffeln, Reihenfolge). So gibt es eine einzige Wahrheit pro Release und kein doppeltes Abtippen. Die Seite ist dafür an das JSON-Format von coreslopper gebunden.

## Consequences

- Projekte ohne `microsite/*.json` (die älteren Songs) erscheinen erst, wenn der Release-Schritt in coreslopper für sie nachgeholt wurde.
- Ändert sich das Microsite-JSON-Format in coreslopper (`version`-Feld), muss das Sync-Skript mitziehen.
- Englische Texte entstehen ebenfalls in coreslopper (`<slug>.en.json`). Fehlt die englische Fassung, zeigt die englische Seite den deutschen Text mit Hinweis statt den Titel wegzulassen.
- Serien, Staffeln, verwandte Titel und Poster für Sondertitel sind Website-Overlays, weil `series.yaml` nicht im geteilten Ordner liegt.
- Der Build läuft nur auf einem Rechner, der den geteilten Ordner sieht. Die gesyncten Dateien werden deshalb ins Website-Repo committet, damit ein Build auch ohne D: funktioniert.
