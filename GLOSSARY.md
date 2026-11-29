# HemiSlop Microsite

Statische, zweisprachige (DE/EN) Microsite von **HemiSlop**, auf der Besucher die Musikvideos, Serien und Shorts im Stil einer Streaming-Plattform durchstöbern und anschauen und etwas über HemiSlop und **coreslopper** erfahren.

## Language

### Marke

**HemiSlop**:
Das Künstlerprojekt: eigene satirische Songs mit KI-produzierten Musikvideos. Steht auch für die Person dahinter ("Hemi").
_Avoid_: Hemi Slop, Hemislop (außer in URLs/Handles)

**SlopCore**:
Das selbst benannte Genre von **HemiSlop**: Satire-Songs auf (meist) Deutsch mit KI-Bildern im Schleim-Look. Tagline: "SlopCore auf (meist) Deutsch!" / "Slopcore, (mostly) in German!"

**Doompop**:
Beschreibung der Stimmung der Songs: tanzbar, zum Lachen und Verzweifeln zugleich. Ergänzt **SlopCore**, ersetzt es nicht.

**coreslopper**:
Der Open-Source-Workflow (npm-Paket) von **HemiSlop**, mit dem die Musikvideos produziert werden. Immer kleingeschrieben.
_Avoid_: CoreSlopper, Coreslopper

### Katalog

**Titel**:
Alles, was man auf der Seite anschauen kann: ein **Musikvideo**, eine **Serie** oder ein **Short**.
_Avoid_: Content, Item, Video (als Oberbegriff)

**Musikvideo**:
Ein **Titel** zu genau einem Song von **HemiSlop**, als ein einzelnes Video.
_Avoid_: Clip, Song-Video

**Serie**:
Ein **Titel** aus mehreren **Folgen**, gegliedert in eine oder mehrere **Staffeln**. Das Format (Seitenverhältnis, Länge) ist frei und kann je Serie verschieden sein.
_Avoid_: Show, Reihe, Miniserie (als Typ)

**Staffel**:
Eine nummerierte Gruppe von **Folgen** innerhalb einer **Serie**. Jede **Serie** hat mindestens eine.
_Avoid_: Season (im deutschen Text)

**Folge**:
Ein einzelnes Video einer **Serie**, nummeriert innerhalb seiner **Staffel**.
_Avoid_: Episode (im deutschen Text), Part, Teil

**Vertical Story**:
Eine **Serie** im Hochformat (9:16) mit kurzen **Folgen**, fürs Handy erzählt. Eine Unterart der **Serie**, kein eigener **Titel**-Typ. Hat keine **Shorts**: Die **Folgen** sind selbst schon kurze Hochkant-Clips.
_Avoid_: Vertical Drama, Microdrama

**Short**:
Ein einzelner kurzer Hochkant-Clip als eigener **Titel**.
_Avoid_: Reel, Clip, TikTok

**Ursprungstitel**:
Das **Musikvideo** oder die **Folge** (nur bei Querformat-**Serien**, nie bei einer **Vertical Story**), aus dem ein **Short** geschnitten wurde. Ein **Short** hat höchstens einen, eigenständige **Shorts** haben keinen.
_Avoid_: Parent, Hauptvideo

**Demnächst**:
Zustand eines **Titels** oder einer **Folge**, deren Release-Datum noch in der Zukunft liegt. Er wird angekündigt, aber noch nicht abgespielt.
_Avoid_: Coming Soon, Upcoming, Vorschau

**Release-Paket**:
Das, was **coreslopper** pro Projekt für die Veröffentlichung erzeugt: Texte, Bilder, Clips und Links eines **Musikvideos** oder einer **Folge**. Die Microsite liest daraus ihre Inhalte.

### Seite

**Lane**:
Eine horizontal scrollbare Reihe von Karten auf der Startseite, die Inhalte einer Art bündelt.
_Avoid_: Row, Reihe, Carousel, Slider

**Highlight**:
Der große Banner ganz oben auf der Startseite, der einen einzelnen Inhalt hervorhebt.
_Avoid_: Hero, Billboard, Featured
