// Sync: coreslopper-Release-Pakete → Content Collection + optimierte Medien (siehe ADR 0001).
//
//   npm run sync                      liest aus $CORESLOPPER_VIDEOS (Standard: /mnt/d/coreslopper_videos)
//   npm run sync -- --force           baut alle Bilder und Clips neu
//
// Projekte mit `distribution: internal` in coreslopper (project.yaml unter $CORESLOPPER_PROJECTS,
// Standard: ~/development/ai_videos/coreslopper/projects) sind nicht öffentlich und werden übersprungen,
// auch wenn im Quellordner noch ein altes Release-Paket liegt.
//
// Schreibt:
//   src/content/releases/<slug>.json  normalisiertes Release-Paket (DE + optional EN)
//   public/media/<slug>/…             WebP-Bilder in mehreren Größen, Loop-Clips (mp4, stumm)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import ffmpeg from 'ffmpeg-static';

const SRC = process.env.CORESLOPPER_VIDEOS ?? '/mnt/d/coreslopper_videos';
const FORCE = process.argv.includes('--force');
const OUT_JSON = 'src/content/releases';
const OUT_MEDIA = 'public/media';
const SUPPORTED_VERSION = 1;
const PROJECTS = process.env.CORESLOPPER_PROJECTS ?? path.join(os.homedir(), 'development/ai_videos/coreslopper/projects');
if (!fs.existsSync(PROJECTS)) console.warn(`sync: Projektordner fehlt: ${PROJECTS} – „nicht öffentlich“ (distribution: internal) kann nicht geprüft werden.`);
const internal = (dir) => {
  const f = path.join(PROJECTS, dir, 'project.yaml');
  return fs.existsSync(f) && /^distribution:\s*internal\s*(#.*)?$/m.test(fs.readFileSync(f, 'utf8'));
};

if (!fs.existsSync(SRC)) {
  console.error(`sync: Quellordner fehlt: ${SRC}\n      Setze CORESLOPPER_VIDEOS oder hänge das Laufwerk ein.`);
  process.exit(1);
}
fs.mkdirSync(OUT_JSON, { recursive: true });

const ytId = (url) => url?.match(/(?:youtu\.be\/|shorts\/|embed\/|v=)([\w-]{11})/)?.[1] ?? null;
const fresh = (src, dest) => !FORCE && fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs;
const rel = (p) => '/' + path.relative('public', p).split(path.sep).join('/');

async function image(src, destBase, widths, { height } = {}) {
  if (!src || !fs.existsSync(src)) return null;
  const out = {};
  for (const w of widths) {
    const dest = `${destBase}-${w}.webp`;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!fresh(src, dest)) {
      await sharp(src).resize({ width: w, height: height ? Math.round((w * height[1]) / height[0]) : undefined, fit: 'cover', withoutEnlargement: true }).webp({ quality: 78 }).toFile(dest);
    }
    out[w] = rel(dest);
  }
  return out;
}

async function og(src, dest) {
  if (!src || !fs.existsSync(src)) return null;
  if (!fresh(src, dest)) await sharp(src).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 82 }).toFile(dest);
  return rel(dest);
}

function duration(file) {
  try { execFileSync(ffmpeg, ['-i', file], { stdio: 'pipe' }); } catch (e) {
    const m = String(e.stderr).match(/Duration: (\d+):(\d+):([\d.]+)/);
    if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  }
  return 0;
}

// 8 s stummer Loop ab ca. 20 % der Laufzeit, H.264, faststart – fürs Highlight.
function loop(src, dest, { width }) {
  if (!src || !fs.existsSync(src)) return null;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!fresh(src, dest)) {
    const d = duration(src);
    const start = Math.max(0, Math.min(d * 0.2, d - 9));
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-ss', start.toFixed(2), '-i', src, '-t', '8', '-an',
      '-vf', `scale='min(${width},iw)':-2,fps=25`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', dest]);
  }
  return rel(dest);
}

// Release-Kalender (calendar.ics) → { uid: Zeitpunkt }. Die Microsite liest daraus, wann die Song-Seite
// (UID <slug>-microsite) und jeder Short (<slug>-short-<name>-youtube) freigeschaltet wird.
function calendar(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const ev of fs.readFileSync(file, 'utf8').split('BEGIN:VEVENT').slice(1)) {
    const uid = ev.match(/^UID:(.+?)@/m)?.[1];
    const m = ev.match(/^DTSTART:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z\s*$/m);
    if (uid && m) out[uid] = berlin(new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])));
    else if (uid) console.warn(`sync: ${path.basename(path.dirname(path.dirname(file)))}: ${uid} ohne UTC-DTSTART, ignoriert`);
  }
  return out;
}

// Zeitpunkt → "2026-11-30T09:00:00+01:00" (Europe/Berlin), im selben Format wie releaseAt() in src/catalog.ts
function berlin(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${p.timeZoneName.replace('GMT', '') || '+00:00'}`;
}

const texts = (j) => ({ title: j.title, teaser: j.teaser ?? '', text: j.text ?? '', quote: j.quote ?? null });

let n = 0;
const seen = new Set();
for (const dir of fs.readdirSync(SRC).sort()) {
  const base = path.join(SRC, dir, 'renders');
  const relDir = path.join(base, 'release');
  const jf = path.join(relDir, 'microsite', `${dir}.json`);
  if (!fs.existsSync(jf)) continue;
  const j = JSON.parse(fs.readFileSync(jf, 'utf8'));
  if (j.version !== SUPPORTED_VERSION) { console.warn(`sync: ${dir}: Microsite-Version ${j.version} unbekannt, übersprungen`); continue; }
  const enFile = path.join(relDir, 'microsite', `${dir}.en.json`);
  const en = fs.existsSync(enFile) ? JSON.parse(fs.readFileSync(enFile, 'utf8')) : null;
  const slug = j.slug;
  const media = path.join(OUT_MEDIA, slug);
  if (internal(dir)) {
    if (fs.existsSync(media)) fs.rmSync(media, { recursive: true });
    console.log(`sync: ${slug} übersprungen (coreslopper: nicht öffentlich)`);
    continue;
  }
  seen.add(slug);
  const cal = calendar(path.join(relDir, 'calendar.ics'));

  const thumbSrc = j.images?.thumbnail && path.join(relDir, j.images.thumbnail);
  const posterSrc = [path.join(base, 'cover-1080x1920.jpg')].find((f) => fs.existsSync(f));
  const loop16 = [path.join(base, 'preview-16x9.mp4'), path.join(relDir, 'video', `${slug}-16x9.mp4`)].find((f) => fs.existsSync(f));
  const loop9 = [path.join(base, 'preview-9x16.mp4'), path.join(relDir, 'video', `${slug}-9x16.mp4`)].find((f) => fs.existsSync(f));

  const shorts = [];
  for (const [i, s] of (j.shorts ?? []).entries()) {
    const thumb = j.images?.shorts?.[i] && path.join(relDir, j.images.shorts[i]);
    const enShort = en?.shorts?.find((x) => x.name === s.name);
    shorts.push({
      slug: `${slug}-${s.name}`.toLowerCase(),
      name: s.name,
      title: { de: s.title, en: enShort?.title ?? null },
      youtube: ytId(s.links?.youtube),
      releaseAt: cal[`${slug}-short-${s.name}-youtube`] ?? null,
      thumb: await image(thumb, path.join(media, `short-${s.name}`), [270, 540]),
    });
  }

  const out = {
    slug,
    language: j.language,
    releaseDate: j.release_date,
    releaseAt: cal[`${slug}-microsite`] ?? null,
    youtube: ytId(j.links?.youtube),
    spotify: j.links?.spotify ?? null,
    de: texts(j),
    en: en ? texts(en) : null,
    thumb: await image(thumbSrc, path.join(media, 'thumb'), [480, 960, 1600], { height: [16, 9] }),
    og: await og(thumbSrc, path.join(media, 'og.jpg')),
    poster: await image(posterSrc, path.join(media, 'poster'), [360, 720]),
    loop: {
      h: loop(loop16, path.join(media, 'loop-16x9.mp4'), { width: 1280 }),
      v: loop(loop9, path.join(media, 'loop-9x16.mp4'), { width: 720 }),
    },
    shorts,
  };
  fs.writeFileSync(path.join(OUT_JSON, `${slug}.json`), JSON.stringify(out, null, 2) + '\n');
  n++;
  console.log(`sync: ${slug}${en ? ' (+EN)' : ''}  shorts=${shorts.length}  loop=${out.loop.h ? '16:9 ' : ''}${out.loop.v ? '9:16' : ''}`);
}

// Pakete, die es im Quellordner nicht mehr gibt, aus der Collection entfernen
for (const f of fs.readdirSync(OUT_JSON)) {
  if (f.endsWith('.json') && !seen.has(f.slice(0, -5))) { fs.rmSync(path.join(OUT_JSON, f)); console.log(`sync: ${f} entfernt (nicht mehr im Quellordner)`); }
}
console.log(`sync: ${n} Release-Pakete übernommen.`);
