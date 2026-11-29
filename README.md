# hemislop.de

Statische Microsite von HemiSlop im Stil einer Streaming-Plattform (Astro, DE/EN). Fachbegriffe stehen in [GLOSSARY.md](GLOSSARY.md), Architekturentscheidungen in [docs/adr/](docs/adr/).

## Ablauf

```bash
npm install
npm run sync     # Release-Pakete aus D:\coreslopper_videos übernehmen (Bilder + Loop-Clips)
npm run dev      # lokal ansehen: http://localhost:4321
npm run deploy   # bauen und per SFTP hochladen (Zugangsdaten: .env, Vorlage .env.example)
```

## Inhalte pflegen

| Was | Wo |
|---|---|
| Neues Musikvideo / neue Folge | in coreslopper das Release-Paket erzeugen (`renders/release/microsite/<slug>.json`), dann `npm run sync` |
| Englische Texte | in coreslopper als `<slug>.en.json` neben dem deutschen Paket. `npm run i18n` zeigt, was fehlt oder veraltet ist; in Claude Code übersetzt `/translate-en` (Regeln in `.claude/skills/translate-en/SKILL.md`), danach `npm run sync`. Fehlt es, zeigt `/en/` den deutschen Text |
| YouTube-Links (auch für Shorts) | im Release-Paket unter `links.youtube`. Shorts ohne Link erscheinen nicht auf der Seite |
| Highlight, ausgeblendete Titel, „Gehört zusammen“, englische Unterzeilen | `src/content/overlay.yaml` |
| Serien, Staffeln, Folgen-Reihenfolge | `src/content/series/<serie>.yaml` |
| Social-Links, Spotify-Profil, Release-Uhrzeit | `src/site.ts` |
| Über HemiSlop, coreslopper-Doku | `src/specials.ts` |
| Impressum, Datenschutz | `src/pages/impressum.astro`, `src/pages/datenschutz.astro` |

Titel mit Release-Datum in der Zukunft erscheinen als „Demnächst“ mit Countdown und schalten sich zum Termin aus dem Release-Kalender des Pakets (`calendar.ics`: Song-Seite auf der Microsite, Shorts auf YouTube) im Browser selbst frei, ohne Kalender am Release-Tag um 18:00 (vorausgesetzt, die YouTube-ID steht schon im Paket). Ein Rebuild ist dafür nicht nötig.

Loop-Clips (`public/media/**/*.mp4`) sind nicht im Git, sie entstehen beim Sync neu.
