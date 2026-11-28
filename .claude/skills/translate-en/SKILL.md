---
name: translate-en
description: Übersetzt die deutschen Texte der coreslopper-Release-Pakete ins Englische (<slug>.en.json) für die /en/-Seite der Microsite. Nutzen, wenn Titel auf /en/ noch deutsch sind, nach einem neuen Release, oder wenn der User "übersetzen", "translate" oder "englische Texte" sagt.
---

# Release-Pakete ins Englische übersetzen

Englische Texte entstehen neben dem deutschen Paket im geteilten coreslopper-Ordner (ADR 0001), nie in `src/content/releases/*.json`: Die Dateien dort erzeugt der Sync und überschreibt sie.

## Ablauf

1. `npm run i18n -- --json` listet, was fehlt (`fehlt`) oder veraltet ist (`veraltet`), mit den Pfaden `de` (Quelle) und `en` (Ziel).
   Hat der User bestimmte Slugs genannt, nur diese übersetzen.
2. Pro Paket die deutsche Quelle lesen und die englische Datei unter dem `en`-Pfad schreiben (Format unten).
   Bei `veraltet` zuerst die bestehende englische Datei lesen und nur geänderte Stellen nachziehen.
   Viele Pakete auf einmal dürfen parallel an Subagents gehen (je ein paar Pakete, diese Datei als Brief).
3. `npm run sync`, danach `npm run i18n` (alles ✓?) und `npm run build`.
4. Dem User auflisten, was übersetzt wurde, mit den englischen Titeln und Zitaten zum Gegenlesen.

## Format von `<slug>.en.json`

Nur diese Felder liest der Sync (`scripts/sync.mjs`). Alles andere (Bilder, Links, Lyrics) kommt aus dem deutschen Paket.

```json
{
  "version": 1,
  "slug": "<gleich wie im deutschen Paket>",
  "title": "…",
  "teaser": "…",
  "text": "…",
  "quote": "…",
  "shorts": [{ "name": "<gleich wie im deutschen Paket>", "title": "…" }]
}
```

`quote` bleibt `null`, wenn es im deutschen Paket `null` ist. `shorts` in gleicher Reihenfolge und mit gleichem `name`. Sauberes UTF-8 und gültiges JSON, Absätze im `text` als `\n\n`, Markdown (`**…**`) übernehmen.

## Übersetzungsregeln

- **Songtitel bleiben im Original.** Ein deutscher Song heißt auch auf /en/ „Kriegsrendite“. Fehlt in `src/content/overlay.yaml` unter `subtitleEn` eine englische Unterzeile für den Titel, dort eine ergänzen (kurz, wörtlich-witzig, z.B. `kriegsrendite: War Dividend`).
- **Folgentitel von Serien** (Restlaufzeit, Seite B) werden übersetzt, außer Eigennamen (Halvorsen, Lohd Stern). Serientitel selbst nie.
- **Zitate** (`quote`) sind Songzeilen oder Dialog: sinngemäß und mit Rhythmus übersetzen, nicht Wort für Wort. Wenn der Song englisch ist, steht das Zitat schon auf Englisch, dann unverändert lassen.
- **Ton:** trocken, satirisch, knapp, wie das Original. Kein Marketing-Englisch, keine Ausrufezeichen, die das Original nicht hat. Britisch oder amerikanisch egal, aber innerhalb einer Datei einheitlich.
- **Wortspiele** nicht erklären, sondern ein englisches Gegenstück suchen. Geht das nicht, die deutsche Wendung stehen lassen und kurz in Klammern übersetzen.
- **Eigennamen und Begriffe:** HemiSlop, coreslopper (immer klein), SlopCore, Doompop, Tool-Namen (Suno, Kling, FLUX.2 Pro, Nano Banana, fal.ai, Remotion, Claude Code) unverändert. Erfundene Firmen bekommen eine englische Fassung nur, wenn das Original ein deutsches Wortspiel ist (z.B. „Kriegsrendite AG“ bleibt, ist ja der Songtitel).
- **Zahlen und Geld:** `6,25 $` → `$6.25`, Tausenderpunkte → Kommas (`Tag 109.573` → `Day 109,573`).
- **Shorts-Titel:** übersetzen, Emojis behalten, Hashtags behalten. Deutsche Hashtags, die ein Songtitel sind (`#kriegsrendite`), bleiben.
- **Disclaimer-Sätze** („KI-generiert und frei erfunden, keine echten …“) vollständig und genau übersetzen, die sind rechtlich gemeint.
- Begriffe aus `GLOSSARY.md` beachten (Musikvideo → music video, Serie → series, Folge → episode, Staffel → season, Short → short).
