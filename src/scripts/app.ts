// Client-Logik der Startseite: Freischaltung (Demnächst/Countdown), Akte (Detail-Modal), Wisch-Player
// für 9:16, YouTube Click-to-load, Browser-Verlauf, Lane-Pfeile, Sprachhinweis und Schmiere im Highlight.
type Img = Record<string, string> | null;
type Item = Record<string, any> & { kind: string; slug: string; title: string; releaseAt: string; url: Record<string, string>; thumb: Img };
const D = JSON.parse(document.getElementById('catalog')!.textContent!);
const ui = D.ui;
const items: Record<string, Item> = D.items;
const lang: string = D.lang;

// ---------- Helfer ----------
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const md = (s: string) => esc(s).split(/\n{2,}/).map((p) => `<p>${p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')}</p>`).join('');
const pick = (img: Img, pref = 0) => {
  if (!img) return '';
  const ws = Object.keys(img).map(Number).sort((a, b) => a - b);
  return img[String(ws.find((w) => w >= pref) ?? ws[ws.length - 1])];
};
const upcoming = (x: { releaseAt: string }) => Date.parse(x.releaseAt) > Date.now();
const playable = (x: Item) => !!x.youtube && !upcoming(x);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(ui.dateLocale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Europe/Berlin' });
function countdown(iso: string) {
  let s = Math.max(0, (Date.parse(iso) - Date.now()) / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  return d > 0 ? `${d} ${ui.days} ${String(h).padStart(2, '0')} h` : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} h`;
}
const kindLabel = (x: Item) => x.kind === 'serie' ? (x.vertical ? ui.kind.vertical : ui.kind.serie) : ui.kind[x.kind];

// ---------- Freischaltung: Demnächst → abspielbar, ohne Rebuild ----------
// Gleiche Regel wie sort() in src/catalog.ts: Veröffentlichtes zuerst (Neuestes vorne), dann Unveröffentlichtes
// (nächstes Release zuerst). Stabil, damit Gleichstände ihre Build-Reihenfolge behalten.
const byRelease = (a: string, b: string) => {
  const ua = upcoming({ releaseAt: a }), ub = upcoming({ releaseAt: b });
  return ua !== ub ? (ua ? 1 : -1) : ua ? a.localeCompare(b) : b.localeCompare(a);
};
function resort() {
  document.querySelectorAll<HTMLElement>('.lane-track').forEach((track) => {
    const cards = [...track.children] as HTMLElement[];
    const sorted = [...cards].sort((a, b) => byRelease(a.dataset.release!, b.dataset.release!));
    if (sorted.some((c, i) => c !== cards[i])) track.append(...sorted);
  });
  D.shorts.sort((a: string, b: string) => byRelease(items[a].releaseAt, items[b].releaseAt));
}
function tick() {
  document.querySelectorAll<HTMLElement>('[data-release]').forEach((el) => el.classList.toggle('is-upcoming', upcoming({ releaseAt: el.dataset.release! })));
  document.querySelectorAll<HTMLElement>('[data-countdown]').forEach((el) => { el.textContent = upcoming({ releaseAt: el.dataset.countdown! }) ? countdown(el.dataset.countdown!) : ''; });
  resort();
}
tick(); setInterval(tick, 30_000);

// ---------- YouTube Click-to-load ----------
const ytFrame = (id: string) => `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="YouTube"></iframe>`;
function playerSlot(x: Item, vertical: boolean) {
  const img = vertical ? pick(x.poster ?? x.thumb, 720) : pick(x.thumb, 1600);
  const cls = `yt ${vertical ? 'yt-v' : ''}`;
  if (!playable(x)) {
    const msg = upcoming(x) ? `${ui.soon} · <span data-countdown="${x.releaseAt}">${countdown(x.releaseAt)}</span>` : ui.notOnYt;
    return `<div class="${cls}"><img src="${img}" alt=""><div class="yt-off">${msg}</div></div>`;
  }
  return `<div class="${cls}" data-yt="${x.youtube}"><img src="${img}" alt=""><button class="yt-play" aria-label="${esc(ui.play)}: ${esc(x.title)}"><span>▶</span></button><div class="yt-note">${esc(ui.ytNote)} <a href="/datenschutz#youtube">${esc(ui.ytNoteLink)} →</a></div></div>`;
}
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('a')) return; // Link zur Datenschutzerklärung lädt kein Video
  const slot = (e.target as HTMLElement).closest<HTMLElement>('[data-yt]');
  if (slot && !slot.querySelector('iframe')) slot.innerHTML = ytFrame(slot.dataset.yt!);
});

// ---------- Akte & Wisch-Player ----------
let lastFocus: Element | null = null;
let pushed = false;
const layer = () => document.querySelector('.akte-layer, .sw');

function closeAll({ fromHistory = false } = {}) {
  const had = layer();
  document.querySelectorAll('.akte-layer, .sw').forEach((el) => el.remove());
  document.documentElement.classList.remove('no-scroll');
  if (!had) return;
  (lastFocus as HTMLElement | null)?.focus?.({ preventScroll: true });
  if (!fromHistory) {
    if (pushed) { pushed = false; history.back(); }
    else history.replaceState(null, '', D.home + location.hash);
  }
  setLangSwitch(null);
}

function setUrl(x: Item | null, push: boolean) {
  if (!x) return;
  const url = x.url[lang];
  if (location.pathname === url) return;
  if (push) { history.pushState({ hs: x.slug }, '', url); pushed = true; }
  else history.replaceState({ hs: x.slug }, '', url);
  setLangSwitch(x);
}
function setLangSwitch(x: Item | null) {
  const a = document.querySelector<HTMLAnchorElement>('[data-lang-switch]');
  if (a) a.href = x ? x.url[D.other] : D.otherHome;
}

function openAkte(slug: string, { push = true } = {}) {
  const x = items[slug]; if (!x) return;
  if (x.kind === 'short' || x.kind === 'folge') return openSwipe(slug, { push });
  if (!layer()) lastFocus = document.activeElement;
  document.querySelectorAll('.akte-layer, .sw').forEach((el) => el.remove());
  const isSerie = x.kind === 'serie', isSpecial = x.kind === 'special';
  const shorts = (x.shorts ?? []).filter((s: Item) => s.youtube);
  const related = (x.related ?? []).map((r: string) => items[r]).filter(Boolean);
  const hero = isSerie || isSpecial ? `<img src="${pick(x.thumb, 1600)}" alt="">` : playerSlot(x, false);
  const html = `
  <div class="akte-layer" data-close-backdrop>
    <article class="akte-panel" role="dialog" aria-modal="true" aria-labelledby="akte-title" data-file="${esc(x.title)}">
      <div class="akte-bar"><span>${esc(ui.kind.special)} · ${esc(x.title)}</span><button class="akte-close" data-close aria-label="${esc(ui.close)}">✕</button></div>
      <div class="akte-hero">${hero}</div>
      <div class="akte-body">
        <div class="akte-kicker">${esc(kindLabel(x))}${isSpecial ? '' : ` · ${fmtDate(x.releaseAt)}`}${x.songLanguage === 'en' && lang === 'de' ? ` · ${esc(ui.songEn)}` : ''}</div>
        <h2 class="akte-title" id="akte-title">${esc(x.title)}</h2>
        ${x.subtitle ? `<p class="akte-sub">${esc(x.subtitle)}</p>` : ''}
        ${upcoming(x) && !isSpecial ? `<div class="akte-soon">${esc(ui.soon)} · <span data-countdown="${x.releaseAt}">${countdown(x.releaseAt)}</span></div>` : ''}
        <div class="actions">
          ${isSerie && x.seasons?.[0]?.episodes?.[0] ? `<button class="btn btn-p" data-swipe="${x.seasons[0].episodes[0].slug}">▶ ${esc(ui.watchFirst)}</button>` : ''}
          ${x.youtube && playable(x) ? `<a class="btn" href="https://www.youtube.com/watch?v=${x.youtube}" target="_blank" rel="noopener">${esc(ui.openYt)}</a>` : ''}
          ${x.spotify ? `<a class="btn" href="${esc(x.spotify)}" target="_blank" rel="noopener">${esc(ui.spotify)}</a>` : ''}
          ${(upcoming(x) ? [] : x.links ?? []).map((l: any) => `<a class="btn" href="${esc(l.href)}"${String(l.href).startsWith('/') ? '' : ' target="_blank" rel="noopener"'}>${esc(l.label)}</a>`).join('')}
        </div>
        ${x.quote ? `<blockquote class="akte-quote">„${esc(x.quote)}“</blockquote>` : ''}
        ${x.germanOnly && ui.germanOnly ? `<p class="akte-note">${esc(ui.germanOnly)}</p>` : ''}
        <div class="akte-text">${md(x.text || x.teaser)}</div>
        ${isSerie ? (x.seasons ?? []).map((se: any) => `
          <h3 class="akte-h">${esc(ui.season)} ${se.n}</h3>
          <ol class="akte-eps">${se.episodes.map((e: Item) => `
            <li><button class="akte-ep" data-swipe="${e.slug}" data-release="${e.releaseAt}">
              <img src="${pick(e.thumb, 480)}" alt="" loading="lazy">
              <span><b>${e.episode}. ${esc(e.title)}</b><span class="akte-ep-teaser">${esc(String(e.teaser).replace(/^[^:]*:\s/, ''))}</span>
              <em>${esc(ui.locked)} · <span data-countdown="${e.releaseAt}">${countdown(e.releaseAt)}</span></em></span>
            </button></li>`).join('')}</ol>`).join('') : ''}
        ${related.length ? `<h3 class="akte-h">${esc(ui.related)}</h3><div class="akte-rel">${related.map((r: Item) => `<a href="${r.url[lang]}" data-open="${r.slug}"><img src="${pick(r.thumb, 480)}" alt="" loading="lazy"><span>${esc(r.title)}</span></a>`).join('')}</div>` : ''}
        ${shorts.length ? `<h3 class="akte-h">${esc(ui.shortsFrom)}</h3><div class="akte-shorts">${shorts.map((s: Item) => `<a href="${s.url[lang]}" data-open="${s.slug}" aria-label="${esc(s.title)}"><img src="${pick(s.thumb, 270)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
        ${isSpecial ? '' : `<p class="akte-disclosure">${esc(ui.disclosure)}</p>`}
      </div>
    </article>
  </div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  document.documentElement.classList.add('no-scroll');
  tick();
  setUrl(x, push);
  document.querySelector<HTMLElement>('.akte-close')?.focus({ preventScroll: true });
}

function openSwipe(slug: string, { push = true } = {}) {
  const x = items[slug]; if (!x) return;
  if (!layer()) lastFocus = document.activeElement;
  document.querySelectorAll('.akte-layer, .sw').forEach((el) => el.remove());
  const list: Item[] = x.kind === 'folge'
    ? items[x.series.slug].seasons.flatMap((s: any) => s.episodes.map((e: Item) => items[e.slug]))
    : (D.shorts.includes(slug) ? D.shorts : [slug]).map((s: string) => items[s]);
  const start = Math.max(0, list.findIndex((i) => i.slug === slug));
  const html = `
  <div class="sw" role="dialog" aria-modal="true" aria-label="${esc(x.kind === 'folge' ? x.series.title : ui.kind.short)}">
    <button class="sw-close" data-close aria-label="${esc(ui.close)}">✕</button>
    ${list.length > 1 ? `<button class="sw-nav sw-up" data-swnav="-1" aria-label="${esc(ui.prev)}">▲</button><button class="sw-nav sw-down" data-swnav="1" aria-label="${esc(ui.next)}">▼</button>` : ''}
    <div class="sw-track">${list.map((i) => `
      <section class="sw-item" data-slug="${i.slug}">
        <div class="sw-frame">${playerSlot(i, true)}</div>
        <div class="sw-info">
          <div class="sw-kicker">${i.kind === 'folge' ? `${esc(i.series.title)} · ${esc(ui.kind.folge)} ${i.episode}` : esc(ui.kind.short)}</div>
          <h3>${esc(i.title)}</h3>
          ${i.kind === 'short' ? `<a class="btn btn-small" href="${items[i.origin]?.url[lang] ?? '#'}" data-open="${i.origin}">${esc(ui.fullVideo)} · ${esc(i.originTitle)}</a>` : `<p>${esc(String(i.teaser).replace(/^[^:]*:\s/, ''))}</p>`}
        </div>
      </section>`).join('')}</div>
  </div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  document.documentElement.classList.add('no-scroll');
  const track = document.querySelector<HTMLElement>('.sw-track')!;
  const els = [...track.children] as HTMLElement[];
  els[start]?.scrollIntoView({ block: 'start' });
  // iframe entladen, sobald ein Clip aus dem Bild gewischt ist
  const io = new IntersectionObserver((es) => es.forEach((en) => {
    const slot = en.target.querySelector<HTMLElement>('[data-yt]');
    if (!en.isIntersecting && slot?.querySelector('iframe')) slot.outerHTML = playerSlot(items[(en.target as HTMLElement).dataset.slug!], true);
    if (en.isIntersecting && en.intersectionRatio > .6) {
      const it = items[(en.target as HTMLElement).dataset.slug!];
      if (it.kind === 'short') setUrl(it, false);
    }
  }), { root: track, threshold: [0, .6] });
  els.forEach((el) => io.observe(el));
  tick();
  setUrl(x.kind === 'folge' ? items[x.series.slug] : x, push);
  document.querySelector<HTMLElement>('.sw-close')?.focus({ preventScroll: true });
}

// ---------- Klicks ----------
document.addEventListener('click', (e) => {
  const me = e as MouseEvent;
  if (me.defaultPrevented || me.button !== 0 || me.metaKey || me.ctrlKey || me.shiftKey || me.altKey) return;
  const t = e.target as HTMLElement;
  const nav = t.closest<HTMLElement>('[data-swnav]');
  if (nav) { const tr = document.querySelector('.sw-track')!; tr.scrollBy({ top: Number(nav.dataset.swnav) * tr.clientHeight, behavior: 'smooth' }); return; }
  if (t.closest('[data-close]') || t.matches('[data-close-backdrop]')) { closeAll(); return; }
  const sw = t.closest<HTMLElement>('[data-swipe]'); if (sw) { openSwipe(sw.dataset.swipe!, { push: !layer() }); return; }
  const op = t.closest<HTMLElement>('[data-open]');
  if (op && items[op.dataset.open!]) { e.preventDefault(); openAkte(op.dataset.open!, { push: !layer() }); return; }
  const lane = t.closest<HTMLElement>('[data-lane-scroll]');
  if (lane) { const row = lane.closest('.lane')!.querySelector<HTMLElement>('.lane-track')!; row.scrollBy({ left: Number(lane.dataset.laneScroll) * row.clientWidth * .85, behavior: 'smooth' }); }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && layer()) closeAll(); });

// ---------- Verlauf ----------
const byUrl = new Map<string, string>();
for (const x of Object.values(items)) if (x.url?.[lang] && x.kind !== 'folge') byUrl.set(x.url[lang], x.slug);
addEventListener('popstate', () => {
  pushed = false;
  const slug = byUrl.get(location.pathname);
  if (slug) openAkte(slug, { push: false });
  else closeAll({ fromHistory: true });
});
if (D.open && items[D.open]) openAkte(D.open, { push: false });

// ---------- Highlight: Loop-Clip passend zum Format, Schmiere ----------
const hl = document.querySelector<HTMLElement>('.hl');
const vid = hl?.querySelector<HTMLVideoElement>('.hl-vid');
if (hl && vid) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const narrow = matchMedia('(max-width: 800px)').matches;
  const srcV = vid.dataset.srcV, srcH = vid.dataset.srcH;
  const chosen = (narrow ? srcV || srcH : srcH || srcV) ?? '';
  if (!reduce && chosen) { vid.src = chosen; vid.play().catch(() => {}); }
  if (reduce) hl.querySelectorAll('video').forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
  // Schmiere nur auf 16:9-Clips; für ein Hochkant-Highlight auf dem Desktop bleibt es beim Spiegel-Hintergrund.
  const canSmear = !reduce && chosen && (narrow || !!srcH);
  if (canSmear) {
    const start = () => import('./smear').then(({ mountSmear }) => mountSmear(hl.querySelector<HTMLElement>('.hl-fx')!, vid, hl));
    vid.readyState >= 2 ? start() : vid.addEventListener('loadeddata', start, { once: true });
  }
}

// ---------- Sprachhinweis ----------
(() => {
  const el = document.querySelector<HTMLElement>('[data-lang-hint]');
  if (!el) return;
  try {
    if (localStorage.getItem('hs-lang')) return;
    const pref = (navigator.languages?.[0] ?? navigator.language ?? '').slice(0, 2);
    if (pref === D.other) el.hidden = false;
    const remember = () => localStorage.setItem('hs-lang', '1');
    el.querySelector('[data-lang-hint-close]')?.addEventListener('click', () => { el.hidden = true; remember(); });
    el.querySelector('a')?.addEventListener('click', remember);
    document.querySelectorAll('[data-lang-switch]').forEach((a) => a.addEventListener('click', remember));
  } catch { /* privater Modus */ }
})();
