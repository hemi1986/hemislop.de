import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

const img = z.record(z.string(), z.string()).nullable();
const texts = z.object({ title: z.string(), teaser: z.string(), text: z.string(), quote: z.string().nullable() });

// Vom Sync-Skript erzeugt (ADR 0001) – nicht von Hand bearbeiten.
const releases = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/releases' }),
  schema: z.object({
    slug: z.string(),
    language: z.string(),
    releaseDate: z.string(),
    // Zeitpunkt aus dem Release-Kalender; fehlt er, gilt releaseDate + SITE.releaseTime
    releaseAt: z.string().nullable().default(null),
    youtube: z.string().nullable(),
    spotify: z.string().nullable(),
    de: texts,
    en: texts.nullable(),
    thumb: img,
    og: z.string().nullable(),
    poster: img,
    loop: z.object({ h: z.string().nullable(), v: z.string().nullable() }),
    shorts: z.array(z.object({
      slug: z.string(),
      name: z.string(),
      title: z.object({ de: z.string(), en: z.string().nullable() }),
      youtube: z.string().nullable(),
      // fehlt er, gilt der Zeitpunkt des Titels
      releaseAt: z.string().nullable().default(null),
      thumb: img,
    })),
  }),
});

// Overlay: Serien mit Staffeln und Folgen (von Hand gepflegt)
const series = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/series' }),
  schema: z.object({
    title: z.string(),
    vertical: z.boolean().default(true),
    de: z.object({ teaser: z.string() }),
    en: z.object({ teaser: z.string() }).optional(),
    seasons: z.array(z.object({ n: z.number(), episodes: z.array(z.string()) })),
    related: z.array(z.string()).default([]),
  }),
});

// Overlay: alles, was coreslopper nicht weiß (von Hand gepflegt)
const overlay = defineCollection({
  loader: file('./src/content/overlay.yaml'),
  schema: z.object({
    highlight: z.string().optional(),
    hidden: z.array(z.string()).default([]),
    related: z.record(z.string(), z.array(z.string())).default({}),
    subtitleEn: z.record(z.string(), z.string()).default({}),
    // Zusätzliche Buttons in der Akte, z. B. ein Spiel zum Video. href mit / am Anfang bleibt im selben Tab.
    links: z.record(z.string(), z.array(z.object({ de: z.string(), en: z.string(), href: z.object({ de: z.string(), en: z.string() }) }))).default({}),
  }),
});

export const collections = { releases, series, overlay };
