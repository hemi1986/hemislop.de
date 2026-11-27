// Sondertitel „Über HemiSlop“ und „coreslopper“. Texte aus References/profile-texte.md und dem coreslopper-README.
// Der Absatz „Wer steckt dahinter?“ ist ein Entwurf – bitte prüfen.
import type { Title } from './catalog';
import { PATHS, type Lang } from './i18n';
import { SITE } from './site';

const img = (src: string): Record<string, string> => ({ 800: src });
const base = (lang: Lang, slug: 'about' | 'coreslopper', thumb: string) => ({
  kind: 'special' as const, slug, subtitle: null, quote: null, germanOnly: false, songLanguage: null,
  releaseAt: '2026-11-01T00:00:00+01:00', youtube: null, spotify: null,
  thumb: img(thumb), poster: img(thumb), og: null, loop: { h: null, v: null },
  url: { de: PATHS.de[slug], en: PATHS.en[slug] }, shorts: [], related: [],
});

export const SPECIALS: Record<Lang, Title[]> = {
  de: [
    {
      ...base('de', 'about', '/brand/avatar.webp'),
      title: 'Über HemiSlop',
      teaser: 'Der Koch, der Kessel, die schlechte Laune.',
      quote: 'Doompop für Leute, die gleichzeitig lachen und verzweifeln wollen.',
      text: `Willkommen in der Slop-Küche! Hier rührt Hemi im Kessel aus Beats, Bits und schlechter Laune: **SlopCore auf (meist) Deutsch**. Songs über Krieg als Geschäftsmodell, Leben auf Pump, Tech-Hype, Social-Media-Wahnsinn und alles andere, was einem den Tag versaut, nur eben tanzbar.

Die Songs sind meine, die Bilder kommen frisch aus der KI-Pipeline: Motion Graphics, KI-Clips und viel grüner Schleim.

**Wer steckt dahinter?** Ein Mensch mit zu vielen Ideen und einer Grafikkarte. Idee, Texte und Konzept kommen von HemiSlop, die Musik entsteht mit KI (Suno), die Videos mit dem eigenen Open-Source-Workflow coreslopper. Der Cyborg-Koch am Kessel ist die Kunstfigur dazu.

Kommentare, Kritik und Songwünsche sind ausdrücklich erwünscht, am besten unter den Videos auf YouTube.`,
    },
    {
      ...base('de', 'coreslopper', '/brand/banner.webp'),
      title: 'coreslopper',
      teaser: 'Doku: Wie der Slop entsteht.',
      quote: 'Vom fertigen Song zum fertigen Video, mit Claude Code und viel Schleim.',
      text: `**coreslopper** ist der Open-Source-Workflow, mit dem jedes Video auf dieser Seite entsteht: von der Idee und einem fertigen Song (oder einem Drehbuch) bis zum gerenderten Musikvideo oder zur Serienfolge.

Agent-Skills in Claude Code übernehmen die kreative Arbeit: Brief, Treatment, Storyboard, Prompts. Getestete Skripte erledigen das Mechanische: Audio-Analyse, Validierung, Budget-Kontrolle, Caching und Rendering. Jede Einstellung kann Motion Graphics, ein KI-Clip, echtes Material oder eine Mischung sein.

Bilder, Stimmen, Geräusche und viele Clips laufen lokal in ComfyUI auf der eigenen Grafikkarte, einzelne Clips kommen aus der Cloud. Geschnitten und gerendert wird mit Remotion.

Status: work in progress. Ein Experiment, kein Produktionswerkzeug.`,
      links: [{ label: 'coreslopper auf npm', href: SITE.coreslopperNpm }],
    },
  ],
  en: [
    {
      ...base('en', 'about', '/brand/avatar.webp'),
      title: 'About HemiSlop',
      teaser: 'The cook, the cauldron, the bad mood.',
      quote: 'Doompop for people who want to laugh and despair at the same time.',
      text: `Welcome to the slop kitchen! Hemi stirs a cauldron of beats, bits and bad moods here: **Slopcore, (mostly) in German**. Songs about war as a business model, life on credit, tech hype, social-media madness and everything else that ruins your day, just danceable.

The songs are mine, the pictures come fresh out of the AI pipeline: motion graphics, AI clips and lots of green slime.

**Who is behind it?** One human with too many ideas and a graphics card. Ideas, lyrics and concept by HemiSlop, music made with AI (Suno), videos made with the open-source workflow coreslopper. The cyborg cook at the cauldron is the stage persona.

Comments, criticism and song requests are very welcome, ideally below the videos on YouTube.`,
    },
    {
      ...base('en', 'coreslopper', '/brand/banner.webp'),
      title: 'coreslopper',
      teaser: 'Documentary: how the slop gets made.',
      quote: 'From a finished song to a finished video, with Claude Code and lots of slime.',
      text: `**coreslopper** is the open-source workflow behind every video on this site: from an idea and a finished song (or a script) to a rendered music video or series episode.

Agent skills in Claude Code do the creative work: brief, treatment, storyboard, prompts. Tested scripts do the mechanical work: audio analysis, validation, budget checks, caching and rendering. Each shot can be motion graphics, an AI clip, real footage, or a mix.

Images, voices, sound effects and many clips run locally in ComfyUI on a home GPU, some clips come from the cloud. Editing and rendering happen in Remotion.

Status: work in progress. An experiment, not a production tool.`,
      links: [{ label: 'coreslopper on npm', href: SITE.coreslopperNpm }],
    },
  ],
};
