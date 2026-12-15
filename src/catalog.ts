// Führt Release-Pakete (coreslopper) und Overlays zu Titeln zusammen – pro Sprache.
// Ergebnis wird serverseitig gerendert und als JSON an den Client gegeben.
import { getCollection } from 'astro:content';
import { PATHS, type Lang } from './i18n';
import { SITE } from './site';
import { SPECIALS } from './specials';

type Img = Record<string, string> | null;
export interface Short { kind: 'short'; slug: string; title: string; youtube: string | null; thumb: Img; releaseAt: string; origin: string; originTitle: string; url: Record<Lang, string> }
export interface Title {
  kind: 'musikvideo' | 'serie' | 'folge' | 'special';
  slug: string; title: string; subtitle: string | null; teaser: string; text: string; quote: string | null;
  germanOnly: boolean; songLanguage: string | null;
  releaseAt: string; youtube: string | null; spotify: string | null;
  thumb: Img; poster: Img; og: string | null; loop: { h: string | null; v: string | null };
  url: Record<Lang, string>;
  shorts: Short[]; related: string[];
  vertical?: boolean; seasons?: { n: number; episodes: Title[] }[];
  series?: { slug: string; title: string }; episode?: number; season?: number;
  links?: { label: string; href: string }[];
}

// "2026-11-27" + 18:00 Europe/Berlin → ISO mit korrektem Offset (Sommer-/Winterzeit)
export function releaseAt(date: string, time = SITE.releaseTime) {
  const guess = new Date(`${date}T${time}:00Z`);
  const off = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', timeZoneName: 'longOffset' }).formatToParts(guess).find((p) => p.type === 'timeZoneName')!.value.replace('GMT', '') || '+00:00';
  return `${date}T${time}:00${off}`;
}

export async function getCatalog(lang: Lang) {
  const [releases, seriesCol, overlayCol] = await Promise.all([getCollection('releases'), getCollection('series'), getCollection('overlay')]);
  const ov = overlayCol.find((o) => o.id === 'site')?.data ?? { highlight: undefined, hidden: [], related: {}, subtitleEn: {}, links: {} };
  const hidden = new Set(ov.hidden);
  const rel = new Map(releases.filter((r) => !hidden.has(r.data.slug)).map((r) => [r.data.slug, r.data]));
  const P = PATHS;

  const relatedOf = (slug: string, extra: string[] = []) => {
    const out = new Set([...(ov.related[slug] ?? []), ...extra]);
    for (const [k, v] of Object.entries(ov.related)) if (v.includes(slug)) out.add(k);
    out.delete(slug);
    return [...out];
  };

  const episodeOf = new Map<string, { series: string; season: number; episode: number }>();
  for (const s of seriesCol) for (const se of s.data.seasons) se.episodes.forEach((e, i) => episodeOf.set(e, { series: s.id, season: se.n, episode: i + 1 }));

  const fromRelease = (r: NonNullable<ReturnType<typeof rel.get>>, kind: Title['kind']): Title => {
    const t = lang === 'en' && r.en ? r.en : r.de;
    const ep = episodeOf.get(r.slug);
    const url = kind === 'musikvideo'
      ? { de: P.de.musikvideo + r.slug, en: P.en.musikvideo + r.slug }
      : { de: P.de.serie + ep!.series, en: P.en.serie + ep!.series };
    const at = r.releaseAt ?? releaseAt(r.releaseDate);
    return {
      kind, slug: r.slug, title: t.title,
      subtitle: lang === 'en' ? ov.subtitleEn[r.slug] ?? null : null,
      teaser: t.teaser, text: t.text, quote: t.quote,
      germanOnly: lang === 'en' && !r.en && r.language === 'de',
      songLanguage: r.language,
      releaseAt: at, youtube: r.youtube, spotify: r.spotify,
      thumb: r.thumb, poster: r.poster, og: r.og, loop: r.loop, url,
      shorts: r.shorts.map((s) => ({
        kind: 'short', slug: s.slug, title: (lang === 'en' && s.title.en) || s.title.de, youtube: s.youtube, thumb: s.thumb,
        releaseAt: s.releaseAt ?? at, origin: r.slug, originTitle: t.title, url: { de: P.de.short + s.slug, en: P.en.short + s.slug },
      })),
      related: relatedOf(r.slug),
      ...(ov.links[r.slug] ? { links: ov.links[r.slug].map((l) => ({ label: l[lang], href: l.href[lang] })) } : {}),
      ...(ep ? { episode: ep.episode, season: ep.season } : {}),
    };
  };

  // Sicherung: Ein Slug wie "<serie>-08" ohne Eintrag in src/content/series/*.yaml würde sonst still als Musikvideo erscheinen.
  const stray = [...rel.keys()].filter((s) => /-\d{2}$/.test(s) && !episodeOf.has(s));
  if (stray.length) throw new Error(`Folgen ohne Serie (in src/content/series/*.yaml eintragen): ${stray.join(', ')}`);

  const musicVideos = [...rel.values()].filter((r) => !episodeOf.has(r.slug)).map((r) => fromRelease(r, 'musikvideo'));

  const series: Title[] = seriesCol.map((s) => {
    const seasons = s.data.seasons.map((se) => ({
      n: se.n,
      episodes: se.episodes.filter((e) => rel.has(e)).map((e) => ({ ...fromRelease(rel.get(e)!, 'folge'), series: { slug: s.id, title: s.data.title } })),
    })).filter((se) => se.episodes.length);
    const eps = seasons.flatMap((se) => se.episodes);
    const first = eps[0];
    const texts = (lang === 'en' && s.data.en) || s.data.de;
    return {
      kind: 'serie', slug: s.id, title: s.data.title, subtitle: null, teaser: texts.teaser, text: texts.teaser, quote: null,
      germanOnly: lang === 'en' && !s.data.en, songLanguage: null, vertical: s.data.vertical,
      releaseAt: first?.releaseAt ?? '', youtube: null, spotify: null,
      thumb: first?.thumb ?? null, poster: eps.find((e) => e.poster)?.poster ?? first?.thumb ?? null, og: first?.og ?? null,
      loop: { h: null, v: first?.loop.v ?? null },
      url: { de: P.de.serie + s.id, en: P.en.serie + s.id },
      shorts: eps.flatMap((e) => e.shorts), related: relatedOf(s.id, s.data.related), seasons,
    } satisfies Title;
  }).filter((s) => s.seasons!.length);

  // Sortierung: Veröffentlichtes zuerst (Neuestes vorne), Unveröffentlichtes ans Ende (nächstes Release zuerst).
  const now = Date.now();
  const sort = <T extends { releaseAt: string }>(xs: T[]) => {
    const up = xs.filter((x) => Date.parse(x.releaseAt) > now).sort((a, b) => a.releaseAt.localeCompare(b.releaseAt));
    const out = xs.filter((x) => Date.parse(x.releaseAt) <= now).sort((a, b) => b.releaseAt.localeCompare(a.releaseAt));
    return [...out, ...up];
  };

  const allShorts = [...musicVideos, ...series].flatMap((t) => t.shorts);
  // Nur Shorts mit YouTube-Link erscheinen in der Lane (Entscheidung aus dem Grilling).
  const shorts = sort(allShorts.filter((s) => s.youtube));

  const specials = SPECIALS[lang];
  const released = (t: Title) => Date.parse(t.releaseAt) <= now;
  const pool = [...musicVideos, ...series];
  const highlight = pool.find((t) => t.slug === ov.highlight) ?? sort(pool.filter(released))[0] ?? pool[0];

  const bySlug = new Map<string, Title | Short>();
  for (const t of [...pool, ...series.flatMap((s) => s.seasons!.flatMap((se) => se.episodes)), ...specials]) bySlug.set(t.slug, t);
  for (const s of allShorts) bySlug.set(s.slug, s);

  return { lang, highlight, musicVideos: sort(musicVideos), series: sort(series), shorts, allShorts, specials, bySlug };
}

export type Catalog = Awaited<ReturnType<typeof getCatalog>>;

// Spaßwerte für die Laborbefund-Optik, stabil pro Slug
export const tox = (s: string) => 61 + ([...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 38);
export const charge = (s: string) => '#' + [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9999, 7).toString().padStart(4, '0');
