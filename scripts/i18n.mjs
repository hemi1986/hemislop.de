// Übersetzungs-Status: welche Release-Pakete haben noch keine englische Fassung (<slug>.en.json)?
//
//   npm run i18n              listet fehlende und veraltete Übersetzungen
//   npm run i18n -- --json    dasselbe als JSON (für Skills/Skripte)
//
// "Veraltet" heißt: das deutsche Paket ist neuer als die englische Datei, Texte könnten sich geändert haben.
// Die Übersetzung selbst macht der Skill /translate-en (.claude/skills/translate-en).
import fs from 'node:fs';
import path from 'node:path';

const SRC = process.env.CORESLOPPER_VIDEOS ?? '/mnt/d/coreslopper_videos';
if (!fs.existsSync(SRC)) { console.error(`i18n: Quellordner fehlt: ${SRC}`); process.exit(1); }

const rows = [];
for (const dir of fs.readdirSync(SRC).sort()) {
  const mdir = path.join(SRC, dir, 'renders', 'release', 'microsite');
  const de = path.join(mdir, `${dir}.json`);
  if (!fs.existsSync(de)) continue;
  const j = JSON.parse(fs.readFileSync(de, 'utf8'));
  const en = path.join(mdir, `${dir}.en.json`);
  let status = 'ok';
  if (!fs.existsSync(en)) status = 'fehlt';
  else if (fs.statSync(de).mtimeMs > fs.statSync(en).mtimeMs) status = 'veraltet';
  rows.push({ slug: j.slug, language: j.language, status, de, en });
}

if (process.argv.includes('--json')) { console.log(JSON.stringify(rows.filter((r) => r.status !== 'ok'), null, 2)); process.exit(0); }
const todo = rows.filter((r) => r.status !== 'ok');
for (const r of rows) console.log(`${r.status === 'ok' ? '✓' : '✗'} ${r.slug.padEnd(32)} ${r.status}`);
console.log(`\ni18n: ${rows.length - todo.length}/${rows.length} übersetzt.${todo.length ? ' Übersetzen mit /translate-en, danach npm run sync.' : ''}`);
