// Spielbarer DOOM-Flipper aus „P(doom) = 1“: kleine eigene 2D-Physik (Kugel gegen Kapseln und Kreise,
// feste Unterschritte), Canvas-Rendering und elektromechanische Glocken per WebAudio. Keine Abhängigkeiten.
//
// Spielfeld in logischen Einheiten (W × H), y zeigt nach unten. Thema aus dem Video:
//  · A-G-I-Rollover oben, Drop-Targets V-R-A-M links („OUT OF MEMORY“), Spinner „RENDER“ rechts,
//  · Kickout-Loch „VIEWS“ in der Mitte (jeder View bist du selbst),
//  · P(doom) steigt mit jedem Treffer; bei 1 geht die Welt unter (Multiball, doppelte Punkte),
//  · zu viel Schubsen gibt TILT, am Ende immer GAME OVER und MATCH 00.

type V = { x: number; y: number };
type SegKind = 'wall' | 'rubber' | 'sling' | 'drop' | 'gate';
interface Seg { a: V; b: V; r: number; e: number; kind: SegKind; id?: number; on?: boolean; n?: V; hit?: number }
interface Circ { x: number; y: number; r: number; e: number; kind: 'post' | 'bumper'; label?: string; hit?: number }
interface Ball { x: number; y: number; vx: number; vy: number; cap: number; still: number; inside: Set<string>; trail: V[] }
interface Flipper { p: V; len: number; rp: number; rt: number; rest: number; up: number; a: number; w: number; on: boolean }
interface Txt {
  pressStart: string; ball: string; launch: string;
  bumper: string[]; agi: string; agiDone: string; vram: string; oom: string; render: string; views: string; viewsAgain: string;
  drain: string[]; tilt: string; danger: string; doom: string; band: string; bonus: string; over: string; high: string; newHigh: string;
  stuck: string; apron: [string, string];
}

const W = 540, H = 1000, BR = 10;
const G = 1250;                 // Gravitation entlang der geneigten Platte
const STEP = 1 / 600;           // Physik-Unterschritt
const VMAX = 2600;
const LANE_X = 498;             // Trennwand Abschussgasse
const RIGHT = 529, LEFT = 11;
const SAUCER: V = { x: 255, y: 566 };
const SPIN = { x0: 444, x1: 494, y: 520 };

const root = document.querySelector<HTMLElement>('[data-pinball]')!;
const T: Txt = JSON.parse(root.dataset.text!);
const canvas = root.querySelector<HTMLCanvasElement>('.pb-canvas')!;
const ctx = canvas.getContext('2d')!;
const $ = <E extends Element = HTMLElement>(s: string) => root.querySelector<E>(s)!;
const elScore = $('[data-score]'), elBall = $('[data-ballno]'), elP = $('[data-pdoom]'), elViews = $('[data-views]');
const elTicker = $('[data-ticker]'), elMute = $<HTMLButtonElement>('[data-mute]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- Spielfeld

const segs: Seg[] = [];
const circs: Circ[] = [];
const wall = (a: V, b: V, r = 4, e = 0.45, kind: SegKind = 'wall') => { const s: Seg = { a, b, r, e, kind }; segs.push(s); return s; };
const poly = (pts: [number, number][], r = 4, e = 0.45, kind: SegKind = 'wall') => {
  for (let i = 0; i < pts.length - 1; i++) wall({ x: pts[i][0], y: pts[i][1] }, { x: pts[i + 1][0], y: pts[i + 1][1] }, r, e, kind);
};

// Bogen oben (Kreis um 270/262), Außenwände, Abschussgasse
const ARC_C = { x: 270, y: 262 }, ARC_R = 259;
const arcPts: [number, number][] = [];
for (let i = 0; i <= 32; i++) { const t = (i / 32) * Math.PI; arcPts.push([ARC_C.x + ARC_R * Math.cos(t), ARC_C.y - ARC_R * Math.sin(t)]); }
poly(arcPts, 5, 0.35);
wall({ x: RIGHT, y: 262 }, { x: RIGHT, y: 1040 }, 5);
wall({ x: LEFT, y: 262 }, { x: LEFT, y: 1040 }, 5);
wall({ x: LANE_X, y: 342 }, { x: LANE_X, y: 1040 }, 4);
const plungerSeg = wall({ x: LANE_X, y: 972 }, { x: RIGHT, y: 972 }, 3, 0.15);
// Einweg-Klappe über der Gasse: lässt die Kugel hinaus, aber nicht zurück
const gate = wall({ x: LANE_X, y: 342 }, { x: RIGHT, y: 300 }, 3, 0.4, 'gate');
{ const dx = gate.b.x - gate.a.x, dy = gate.b.y - gate.a.y, l = Math.hypot(dx, dy); gate.n = { x: dy / l, y: -dx / l }; if (gate.n.y > 0) gate.n = { x: -gate.n.x, y: -gate.n.y }; }

// Rollover-Gassen A G I
const LANES = [195, 255, 315];
for (const x of [165, 225, 285, 345]) wall({ x, y: 92 }, { x, y: 142 }, 4, 0.5, 'rubber');

// Inlane-/Outlane-Führungen, Slingshots
const mx = (x: number) => 509 - x; // Spiegelachse der Spielfläche
// Die Führung endet knapp über dem Drehpunkt, damit die Kugel auf den Flipper rollt statt davor zu klemmen
const SL: [number, number][] = [[112, 716], [112, 796], [152, 830]];
poly([[54, 700], [54, 802], [171, 886]], 4);
poly([[mx(54), 700], [mx(54), 802], [mx(171), 886]], 4);
poly(SL, 5, 0.5);
wall({ x: SL[0][0], y: SL[0][1] }, { x: SL[2][0], y: SL[2][1] }, 5, 0.6, 'sling').id = 0;
poly(SL.map(([x, y]) => [mx(x), y] as [number, number]), 5, 0.5);
wall({ x: mx(SL[0][0]), y: SL[0][1] }, { x: mx(SL[2][0]), y: SL[2][1] }, 5, 0.6, 'sling').id = 1;

// Drop-Targets V R A M an der linken Wand
const drops: Seg[] = [];
for (let i = 0; i < 4; i++) {
  const y0 = 418 + i * 38;
  const s = wall({ x: 24, y: y0 }, { x: 24, y: y0 + 30 }, 4, 0.3, 'drop'); s.id = i; s.on = true; drops.push(s);
}
wall({ x: 15, y: 412 }, { x: 15, y: 570 }, 4); // Rückwand hinter den Targets

// Gasse RENDER rechts
wall({ x: 440, y: 420 }, { x: 440, y: 640 }, 4);
// Einweg-Abweiser unter der Gasse: von unten frei, von oben lenkt er zurück ins Spiel statt ins Outlane
const deflect = wall({ x: LANE_X, y: 652 }, { x: 446, y: 694 }, 3, 0.4, 'gate');
deflect.n = { x: -0.63, y: -0.78 };
circs.push({ x: 440, y: 420, r: 7, e: 0.7, kind: 'post' }, { x: 440, y: 640, r: 7, e: 0.7, kind: 'post' });

// Pop-Bumper und Gummi-Posts
const BUMPERS: [number, number, string][] = [[175, 322, 'SLOP'], [335, 322, 'HYPE'], [255, 420, 'GPU']];
for (const [x, y, label] of BUMPERS) circs.push({ x, y, r: 25, e: 0.5, kind: 'bumper', label });
for (const [x, y] of [[54, 700], [mx(54), 700], [118, 238], [mx(118), 238]] as [number, number][]) circs.push({ x, y, r: 6, e: 0.75, kind: 'post' });
wall({ x: 118, y: 238 }, { x: 96, y: 300 }, 4, 0.7, 'rubber');
wall({ x: mx(118), y: 238 }, { x: mx(96), y: 300 }, 4, 0.7, 'rubber');

const flippers: Flipper[] = [
  { p: { x: 168, y: 900 }, len: 72, rp: 11, rt: 6, rest: 0.5, up: -0.45, a: 0.5, w: 0, on: false },
  { p: { x: 341, y: 900 }, len: 72, rp: 11, rt: 6, rest: Math.PI - 0.5, up: Math.PI + 0.45, a: Math.PI - 0.5, w: 0, on: false },
];

// ---------------------------------------------------------------- Zustand

type Mode = 'attract' | 'play' | 'bonus' | 'over';
const S = {
  mode: 'attract' as Mode, score: 0, ballNo: 0, p: 0.05, views: 0, high: 0,
  agi: [false, false, false], bonus: 0, mult: 1, tilt: 0, tilted: false, doomed: false, doomMul: 1,
  charge: 0, charging: false, shake: 0, flash: 0, spin: 0, spinA: 0, spinQueue: 0, time: 0,
};
let balls: Ball[] = [];
try { S.high = Number(localStorage.getItem('hs-pinball-high') || 0); } catch {}

const newBall = (x: number, y: number, vx = 0, vy = 0): Ball => ({ x, y, vx, vy, cap: 0, still: 0, inside: new Set(), trail: [] });

// ---------------------------------------------------------------- Ton (WebAudio, alles synthetisch)

let ac: AudioContext | null = null, master: GainNode | null = null;
let muted = false;
try { muted = localStorage.getItem('hs-pinball-mute') === '1'; } catch {}
function audio() {
  if (!ac) {
    const AC = window.AudioContext || (window as any).webkitAudioContext; if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function setMute(m: boolean) {
  muted = m; if (master) master.gain.value = m ? 0 : 0.5;
  elMute.setAttribute('aria-pressed', String(!m)); elMute.textContent = m ? '🔇' : '🔊';
  try { localStorage.setItem('hs-pinball-mute', m ? '1' : '0'); } catch {}
}
setMute(muted);
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, glide = 0, delay = 0) {
  const a = ac; if (!a || !master) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, freq: number, vol = 0.3, q = 1, delay = 0, sweepTo = 0) {
  const a = ac; if (!a || !master) return;
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + delay, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05);
}
// Drei Glocken wie bei alten EM-Automaten: 10er hell, 100er mittel, 1000er tief
const CHIME = [1318, 880, 587];
let lastChime = [0, 0, 0];
function chime(unit: 0 | 1 | 2, delay = 0) {
  if (!ac) return; const now = performance.now(); if (!delay && now - lastChime[unit] < 55) return; lastChime[unit] = now;
  const f = CHIME[unit]; tone(f, 1.1, 'sine', 0.16, 0, delay); tone(f * 2.76, 0.35, 'sine', 0.05, 0, delay); tone(f * 5.4, 0.12, 'sine', 0.025, 0, delay);
}
const sfx = {
  flipper: () => { noise(0.05, 900, 0.18, 0.8); tone(95, 0.07, 'triangle', 0.25, 50); },
  bumper: () => { noise(0.07, 300, 0.4, 1.2); tone(70, 0.12, 'sine', 0.45, 40); },
  sling: () => { noise(0.05, 600, 0.3, 1); tone(110, 0.06, 'square', 0.08, 60); },
  drop: () => { noise(0.05, 1400, 0.2, 2); tone(220, 0.05, 'square', 0.06); },
  wall: (v: number) => { if (v > 250) noise(0.03, 2500, Math.min(0.12, v / 9000), 3); },
  launch: (c: number) => { noise(0.18, 400, 0.15 + c * 0.2, 0.7, 0, 120); },
  drain: () => { tone(330, 0.9, 'sawtooth', 0.07, 70); },
  tilt: () => { tone(110, 0.9, 'square', 0.12); tone(116, 0.9, 'square', 0.1); },
  knock: () => { noise(0.12, 120, 0.7, 0.6); tone(55, 0.2, 'sine', 0.6, 30); },
  saucer: () => { noise(0.08, 200, 0.3, 1); tone(160, 0.2, 'triangle', 0.2, 60); },
  doom: () => { noise(3, 900, 0.6, 0.4, 0, 40); tone(48, 2.5, 'sine', 0.5, 25); tone(600, 1.6, 'sawtooth', 0.05, 900, 0.2); },
  siren: () => { for (let i = 0; i < 4; i++) tone(520, 0.45, 'sawtooth', 0.035, 840, i * 0.5); },
};

// ---------------------------------------------------------------- Anzeige

let tickerTimer = 0, tickerIdle = '', tickerLock = 0;
// wichtige Meldungen (TILT, P(doom) = 1, …) werden nicht von Kleinkram überschrieben
function say(msg: string, ms = 2200, important = false) {
  if (!important && performance.now() < tickerLock) return;
  if (important) tickerLock = performance.now() + ms;
  elTicker.textContent = msg; tickerTimer = ms;
}
const pick = (xs: string[]) => xs[(Math.random() * xs.length) | 0];
const fmt = (n: number) => String(Math.floor(n)).padStart(6, '0');
function hud() {
  elScore.textContent = fmt(S.score);
  elBall.textContent = S.mode === 'attract' ? '-' : S.mode === 'over' ? '0' : String(S.ballNo);
  elP.textContent = S.p >= 1 ? '1' : S.p.toFixed(2);
  elViews.textContent = String(S.views);
  root.style.setProperty('--p', String(Math.min(1, S.p)));
  root.classList.toggle('is-tilt', S.tilted);
  root.classList.toggle('is-over', S.mode === 'over');
  root.classList.toggle('is-doom', S.doomed);
  root.classList.toggle('is-attract', S.mode === 'attract' || S.mode === 'over');
}

function add(points: number, p = 0) {
  if (S.tilted || S.mode !== 'play') return;
  const pts = points * S.doomMul;
  S.score += pts;
  chime(pts >= 1000 ? 2 : pts >= 100 ? 1 : 0);
  if (p) doom(p);
}
function doom(dp: number) {
  if (S.doomed) return;
  const before = S.p; S.p = Math.min(1, S.p + dp * 1.6);
  if (Math.floor(before * 4) < Math.floor(S.p * 4) && S.p < 1) sfx.siren();
  if (S.p >= 1) apocalypse();
}
function apocalypse() {
  S.doomed = true; S.doomMul = 2; S.flash = 1; S.shake = 1;
  sfx.doom(); sfx.knock();
  say(T.doom, 3500, true);
  setTimeout(() => { if (S.mode === 'play' && !S.tilted) { say(T.band, 3000, true); for (const x of [195, 315]) balls.push(newBall(x, 150, (Math.random() - 0.5) * 200, 120)); } }, 1400);
}

// ---------------------------------------------------------------- Spielablauf

function startGame() {
  audio();
  Object.assign(S, { mode: 'play', score: 0, ballNo: 1, p: 0.05, views: 0, doomed: false, doomMul: 1, flash: 0 });
  sfx.knock();
  serve();
}
function serve() {
  Object.assign(S, { agi: [false, false, false], bonus: 0, mult: 1, tilt: 0, tilted: false, charge: 0 });
  for (const d of drops) d.on = true;
  balls = [newBall((LANE_X + RIGHT) / 2, 972 - BR - 4)];
  say(`${T.ball} ${S.ballNo} · ${T.launch}`, 3000);
  hud();
}
function lost() {
  // alle Kugeln weg: Bonus zählen (nicht nach TILT), dann nächste Kugel oder Ende
  sfx.drain();
  if (!S.tilted) say(pick(T.drain), 1800);
  S.mode = 'bonus';
  let n = S.tilted ? 0 : S.bonus;
  const tick = () => {
    if (n > 0) {
      S.score += 1000 * S.mult * S.doomMul; chime(2); n--; S.bonus = n;
      say(`${T.bonus} ${(n * 1000).toLocaleString()} × ${S.mult}`, 400);
      hud(); setTimeout(tick, 140); return;
    }
    setTimeout(() => {
      S.mode = 'play';
      if (S.ballNo >= 3) return gameOver();
      S.ballNo++; S.doomMul = S.doomed ? 2 : 1; serve();
    }, S.tilted ? 1400 : 700);
  };
  setTimeout(tick, 600);
}
function gameOver() {
  S.mode = 'over'; S.tilted = false; balls = [];
  const isHigh = S.score > S.high;
  if (isHigh) { S.high = S.score; try { localStorage.setItem('hs-pinball-high', String(S.high)); } catch {} sfx.knock(); }
  say(isHigh ? `${T.newHigh} ${S.score.toLocaleString()}` : T.over, 6000);
  tickerIdle = `${T.high} ${S.high.toLocaleString()} · ${T.pressStart}`;
  hud();
}
function nudge(dir = Math.random() < 0.5 ? -1 : 1) {
  if (S.mode !== 'play' || S.tilted) return;
  S.shake = 0.5;
  for (const b of balls) if (!b.cap) { b.vx += dir * 110; b.vy -= 90; }
  S.tilt += 1;
  if (S.tilt > 2.6) {
    S.tilted = true; flippers.forEach((f) => (f.on = false)); sfx.tilt(); say(T.tilt, 4000, true);
  } else if (S.tilt > 1.6) { say(T.danger, 1200); tone(880, 0.15, 'square', 0.05); }
  hud();
}

// ---------------------------------------------------------------- Physik

function closest(p: V, a: V, b: V) {
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / (abx * abx + aby * aby)));
  return { x: a.x + abx * t, y: a.y + aby * t, t };
}
function bounce(b: Ball, nx: number, ny: number, e: number, cvx = 0, cvy = 0) {
  const rvx = b.vx - cvx, rvy = b.vy - cvy, vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
  // etwas Reibung entlang der Fläche
  const tx = -ny, ty = nx, vt = (b.vx - cvx) * tx + (b.vy - cvy) * ty;
  b.vx -= vt * tx * 0.015; b.vy -= vt * ty * 0.015;
  return -vn;
}
function hitSeg(b: Ball, s: Seg) {
  if (s.kind === 'drop' && !s.on) return;
  const q = closest(b, s.a, s.b);
  let dx = b.x - q.x, dy = b.y - q.y; const min = BR + s.r, d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return;
  if (s.kind === 'gate' && ((b.x - s.a.x) * s.n!.x + (b.y - s.a.y) * s.n!.y) < 0) return;
  const d = Math.sqrt(d2) || 1e-4; dx /= d; dy /= d;
  b.x += dx * (min - d); b.y += dy * (min - d);
  const v = bounce(b, dx, dy, s.e);
  if (!v) return;
  if (s.kind === 'sling' && v > 60 && !S.tilted) {
    b.vx += dx * 650; b.vy += dy * 650; s.hit = S.time; sfx.sling(); add(10, 0.004);
  } else if (s.kind === 'drop' && v > 40) {
    s.on = false; s.hit = S.time; sfx.drop(); dropHit(s.id!);
  } else if (s === plungerSeg) {
    // ruht auf dem Abzug
  } else sfx.wall(v);
}
function hitCirc(b: Ball, c: Circ) {
  let dx = b.x - c.x, dy = b.y - c.y; const min = BR + c.r, d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return;
  const d = Math.sqrt(d2) || 1e-4; dx /= d; dy /= d;
  b.x = c.x + dx * min; b.y = c.y + dy * min;
  const v = bounce(b, dx, dy, c.e);
  if (c.kind === 'bumper' && !S.tilted && (v > 15 || S.time - (c.hit ?? -9) > 0.25)) {
    const vn = b.vx * dx + b.vy * dy; const kick = Math.max(0, 820 - vn);
    b.vx += dx * kick; b.vy += dy * kick; c.hit = S.time; sfx.bumper(); add(100, 0.008);
    if (Math.random() < 0.18) say(pick(T.bumper), 1400);
  } else if (v) sfx.wall(v);
}
function hitFlipper(b: Ball, f: Flipper) {
  const tip = { x: f.p.x + Math.cos(f.a) * f.len, y: f.p.y + Math.sin(f.a) * f.len };
  const q = closest(b, f.p, tip);
  const rad = f.rp + (f.rt - f.rp) * q.t, min = BR + rad;
  let dx = b.x - q.x, dy = b.y - q.y; const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return;
  const d = Math.sqrt(d2) || 1e-4; dx /= d; dy /= d;
  b.x += dx * (min - d); b.y += dy * (min - d);
  const cvx = -f.w * (q.y - f.p.y), cvy = f.w * (q.x - f.p.x);
  const v = bounce(b, dx, dy, 0.3, cvx, cvy);
  if (v > 300) sfx.wall(v / 3);
}
function ballBall(a: Ball, b: Ball) {
  let dx = b.x - a.x, dy = b.y - a.y; const d2 = dx * dx + dy * dy, min = BR * 2;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2); dx /= d; dy /= d; const o = (min - d) / 2;
  a.x -= dx * o; a.y -= dy * o; b.x += dx * o; b.y += dy * o;
  const vn = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy; if (vn >= 0) return;
  const j = -vn * 0.95; a.vx -= dx * j; a.vy -= dy * j; b.vx += dx * j; b.vy += dy * j;
  sfx.wall(-vn);
}

// Sensoren: einmal beim Hineinrollen auslösen
function sensors(b: Ball) {
  const enter = (id: string, inside: boolean) => {
    if (inside && !b.inside.has(id)) { b.inside.add(id); return true; }
    if (!inside) b.inside.delete(id); return false;
  };
  LANES.forEach((x, i) => { if (enter('lane' + i, Math.abs(b.x - x) < 16 && Math.abs(b.y - 120) < 14)) laneHit(i); });
  if (enter('spin', b.x > SPIN.x0 && b.x < SPIN.x1 && Math.abs(b.y - SPIN.y) < 10)) spinHit(Math.abs(b.vy));
  const sd = Math.hypot(b.x - SAUCER.x, b.y - SAUCER.y);
  if (sd < 12 && Math.hypot(b.vx, b.vy) < 700 && !S.tilted) saucerHit(b);
  // in die Mulde ziehen
  if (sd < 22 && !b.cap) { b.vx += (SAUCER.x - b.x) * 6 * STEP * 60; b.vy += (SAUCER.y - b.y) * 6 * STEP * 60; }
}
function laneHit(i: number) {
  if (S.tilted) return;
  S.agi[i] = true; add(500, 0.02); bonusUp();
  if (S.agi.every(Boolean)) {
    S.agi = [false, false, false]; S.mult = S.mult === 1 ? 2 : S.mult === 2 ? 3 : 5;
    add(5000, 0.08); say(`${T.agiDone} · ${S.mult}×`, 2500, true); sfx.knock();
  } else say(T.agi.replace('%', 'AGI'.split('').map((c, j) => (S.agi[j] ? c : '·')).join('')), 1200);
}
function dropHit(i: number) {
  add(500, 0.02); bonusUp();
  if (drops.every((d) => !d.on)) {
    add(10000, 0.1); say(T.oom, 2500, true); sfx.knock(); S.flash = 0.5;
    setTimeout(() => drops.forEach((d) => (d.on = true)), 1200);
  } else say(T.vram.replace('%', 'VRAM'.split('').map((c, j) => (drops[j].on ? '·' : c)).join('')), 1200);
}
function spinHit(speed: number) {
  if (S.tilted) return;
  const n = Math.max(2, Math.min(24, Math.round(speed / 90)));
  S.spinQueue += n; S.spin = Math.min(60, speed / 18); doom(0.002 * n);
  if (n > 10) say(T.render, 1200);
}
function saucerHit(b: Ball) {
  b.cap = 1.3; b.vx = b.vy = 0; b.x = SAUCER.x; b.y = SAUCER.y; sfx.saucer();
  S.views++; add(3000, 0.05); bonusUp();
  say(S.views === 1 ? T.views : T.viewsAgain.replace('%', String(S.views)), 2600);
}
function bonusUp() { S.bonus = Math.min(10, S.bonus + 1); }

function physics(dt: number) {
  for (const f of flippers) {
    const target = f.on ? f.up : f.rest, diff = target - f.a, max = (f.on ? 32 : 20) * dt;
    const step = Math.max(-max, Math.min(max, diff)); f.a += step; f.w = step / dt;
  }
  for (const b of balls) {
    if (b.cap > 0) {
      b.cap -= dt;
      if (b.cap <= 0) { b.vx = (Math.random() - 0.5) * 420; b.vy = -980; b.y -= 4; sfx.knock(); b.inside.add('saucer-out'); }
      continue;
    }
    b.vy += G * dt;
    const damp = 1 - 0.06 * dt; b.vx *= damp; b.vy *= damp;
    const sp = Math.hypot(b.vx, b.vy); if (sp > VMAX) { b.vx *= VMAX / sp; b.vy *= VMAX / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    for (const s of segs) hitSeg(b, s);
    for (const c of circs) hitCirc(b, c);
    for (const f of flippers) hitFlipper(b, f);
    if (Math.hypot(b.x - SAUCER.x, b.y - SAUCER.y) > 30) b.inside.delete('saucer-out');
    if (!b.inside.has('saucer-out')) sensors(b);
    else LANES.forEach((_, i) => b.inside.delete('lane' + i));
  }
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) ballBall(balls[i], balls[j]);
}

function inLane(b: Ball) { return b.x > LANE_X && b.y > 330; }

function update(dt: number) {
  S.time += dt;
  if (tickerTimer > 0) { tickerTimer -= dt * 1000; if (tickerTimer <= 0) elTicker.textContent = idleText(); }
  S.shake = Math.max(0, S.shake - dt * 2.5); S.flash = Math.max(0, S.flash - dt * 0.7);
  S.tilt = Math.max(0, S.tilt - dt * 0.45);
  S.spinA += S.spin * dt; S.spin *= Math.pow(0.15, dt);
  if (S.spinQueue > 0 && S.mode === 'play') { const k = Math.min(S.spinQueue, Math.ceil(dt * 30)); S.spinQueue -= k; for (let i = 0; i < k; i++) add(50); }

  if (S.charging) S.charge = Math.min(1, S.charge + dt * 1.25);

  let acc = dt;
  while (acc > 1e-9) { const h = Math.min(STEP, acc); physics(h); acc -= h; }

  // Kugeln im Aus, festhängende Kugeln
  if (S.mode === 'play') {
    for (const b of balls) {
      const held = flippers.some((f) => f.on);
      const slow = Math.hypot(b.vx, b.vy) < 12 && !b.cap && !inLane(b) && (b.y < 850 || !held);
      b.still = slow ? b.still + dt : 0;
      if (b.still > 2.5) { b.vx = (Math.random() - 0.5) * 300; b.vy = -350; b.still = 0; say(T.stuck, 1500); }
      b.trail.push({ x: b.x, y: b.y }); if (b.trail.length > 6) b.trail.shift();
    }
    const before = balls.length;
    balls = balls.filter((b) => b.y < H + 30);
    if (balls.length < before && balls.length > 0) sfx.drain();
    if (before && !balls.length) lost();
  }
  hud();
}

function idleText() {
  if (S.mode === 'play') return S.tilted ? T.tilt : S.doomed ? T.doom : `${T.ball} ${S.ballNo}`;
  return tickerIdle || `${T.high} ${S.high.toLocaleString()} · ${T.pressStart}`;
}

// ---------------------------------------------------------------- Eingabe

function flip(i: number, on: boolean) {
  if (on && (S.tilted || S.mode !== 'play')) return;
  const f = flippers[i]; if (f.on === on) return;
  f.on = on; if (on) sfx.flipper();
}
function plunge(on: boolean) {
  if (S.mode !== 'play' || S.tilted) { S.charging = false; return; }
  const lane = balls.filter((b) => inLane(b) && b.y > 900);
  if (on) { if (lane.length) S.charging = true; return; }
  if (!S.charging) return;
  S.charging = false;
  for (const b of lane) { b.vy = -(950 + 1250 * S.charge) * (0.97 + Math.random() * 0.06); }
  sfx.launch(S.charge); S.charge = 0;
}
function startOrNot() { if (S.mode === 'attract' || S.mode === 'over') { startGame(); return true; } return false; }

const KEYS_L = ['ArrowLeft', 'KeyA', 'ShiftLeft', 'KeyY', 'KeyZ'];
const KEYS_R = ['ArrowRight', 'KeyD', 'ShiftRight', 'KeyL', 'KeyM'];
const KEYS_P = ['Space', 'ArrowDown', 'KeyS'];
const KEYS_N = ['ArrowUp', 'KeyT', 'KeyN', 'KeyW'];
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  if ([...KEYS_L, ...KEYS_R, ...KEYS_P, ...KEYS_N, 'Enter'].includes(c)) e.preventDefault(); else return;
  audio();
  if (e.repeat) return;
  if (c === 'Enter' || (c === 'Space' && S.mode !== 'play' && S.mode !== 'bonus')) { startOrNot(); return; }
  if (KEYS_L.includes(c)) flip(0, true);
  else if (KEYS_R.includes(c)) flip(1, true);
  else if (KEYS_P.includes(c)) plunge(true);
  else if (KEYS_N.includes(c)) nudge(c === 'KeyW' || c === 'ArrowUp' ? 0 : undefined);
});
addEventListener('keyup', (e) => {
  const c = e.code;
  if (KEYS_L.includes(c)) flip(0, false);
  else if (KEYS_R.includes(c)) flip(1, false);
  else if (KEYS_P.includes(c)) plunge(false);
});

// Touch/Maus: linke Hälfte linker Flipper, rechte Hälfte rechter Flipper; liegt die Kugel in der Gasse,
// spannt ein Druck rechts den Abzug und das Loslassen schießt.
const touchZone = $('[data-touch]');
const pointers = new Map<number, 'l' | 'r' | 'p'>();
touchZone.addEventListener('pointerdown', (e) => {
  if ((e.target as Element).closest('button, a')) return;
  audio();
  if (startOrNot()) return;
  e.preventDefault();
  const r = touchZone.getBoundingClientRect(), right = e.clientX > r.left + r.width / 2;
  const laneBall = balls.some((b) => inLane(b) && b.y > 900);
  const side = right ? (laneBall ? 'p' : 'r') : 'l';
  pointers.set(e.pointerId, side);
  try { touchZone.setPointerCapture(e.pointerId); } catch {}
  if (side === 'l') flip(0, true); else if (side === 'r') flip(1, true); else plunge(true);
});
const release = (e: PointerEvent) => {
  const side = pointers.get(e.pointerId); if (!side) return; pointers.delete(e.pointerId);
  if (side === 'l' && ![...pointers.values()].includes('l')) flip(0, false);
  else if (side === 'r' && ![...pointers.values()].includes('r')) flip(1, false);
  else if (side === 'p') plunge(false);
};
touchZone.addEventListener('pointerup', release);
touchZone.addEventListener('pointercancel', release);
touchZone.addEventListener('contextmenu', (e) => e.preventDefault());
$('[data-nudge]').addEventListener('click', () => { audio(); nudge(); });
$('[data-start]').addEventListener('click', () => { audio(); startOrNot(); });
elMute.addEventListener('click', () => { audio(); setMute(!muted); });
addEventListener('blur', () => { flippers.forEach((f) => (f.on = false)); S.charging = false; });

// ---------------------------------------------------------------- Zeichnen

const art = new Image();
art.src = root.dataset.art!;
let staticLayer: HTMLCanvasElement | null = null;
let scale = 1, dpr = 1;

function resize() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(2, devicePixelRatio || 1);
  scale = r.width / W;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  staticLayer = null;
}
new ResizeObserver(resize).observe(canvas);

function chrome(c: CanvasRenderingContext2D, a: V, b: V, r: number) {
  c.lineCap = 'round';
  c.strokeStyle = '#1a120c'; c.lineWidth = r * 2 + 3; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  c.strokeStyle = '#8d8a84'; c.lineWidth = r * 2; c.stroke();
  c.strokeStyle = '#e9e4da'; c.lineWidth = Math.max(1, r * 0.7); c.beginPath(); c.moveTo(a.x - 0.6, a.y - 0.6); c.lineTo(b.x - 0.6, b.y - 0.6); c.stroke();
}
function rubber(c: CanvasRenderingContext2D, a: V, b: V, r: number) {
  c.lineCap = 'round'; c.strokeStyle = '#140c08'; c.lineWidth = r * 2 + 2; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  c.strokeStyle = '#f1ead9'; c.lineWidth = r * 2 - 1; c.stroke();
}
function plastic(c: CanvasRenderingContext2D, pts: [number, number][], fill: string) {
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = 'rgba(255,220,170,.5)'; c.lineWidth = 1.5; c.stroke();
}
function label(c: CanvasRenderingContext2D, txt: string, x: number, y: number, size: number, color: string, rot = 0, font = '"Archivo Black", "Arial Black", sans-serif') {
  c.save(); c.translate(x, y); c.rotate(rot); c.font = `${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = color; c.fillText(txt, 0, 0); c.restore();
}

function buildStatic() {
  const L = document.createElement('canvas'); L.width = canvas.width; L.height = canvas.height;
  const c = L.getContext('2d')!; c.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  // Holzrahmen hinter allem
  c.fillStyle = '#2a170b'; c.fillRect(0, 0, W, H);
  // Spielfeld-Artwork, abgedunkelt und warm
  c.save();
  c.beginPath(); c.moveTo(LEFT, H); c.lineTo(LEFT, ARC_C.y); c.arc(ARC_C.x, ARC_C.y, ARC_R, Math.PI, 0); c.lineTo(RIGHT, H); c.closePath(); c.clip();
  if (art.complete && art.naturalWidth) {
    const ir = art.naturalWidth / art.naturalHeight, tr = W / H;
    const dw = ir > tr ? H * ir : W, dh = ir > tr ? H : W / ir;
    c.drawImage(art, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else { c.fillStyle = '#3a1d0c'; c.fillRect(0, 0, W, H); }
  c.fillStyle = 'rgba(18,8,3,.42)'; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(255, 420, 60, 255, 520, 640); g.addColorStop(0, 'rgba(255,150,60,.10)'); g.addColorStop(1, 'rgba(0,0,0,.55)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // Abschussgasse dunkel
  c.fillStyle = 'rgba(8,4,2,.65)'; c.fillRect(LANE_X, 330, RIGHT - LANE_X, H);
  // Gasse RENDER und Target-Bank leicht abgesetzt
  c.fillStyle = 'rgba(10,5,2,.35)'; c.fillRect(440, 420, LANE_X - 440, 220);
  c.restore();

  // Plastics über Slingshots und oben
  plastic(c, SL, 'rgba(214,74,24,.85)');
  plastic(c, SL.map(([x, y]) => [mx(x), y] as [number, number]), 'rgba(214,74,24,.85)');

  // Schriftzüge auf dem Feld
  label(c, 'RENDER', 469, 590, 13, 'rgba(255,190,110,.75)', -Math.PI / 2);
  label(c, 'V R A M', 52, 494, 12, 'rgba(255,190,110,.7)', -Math.PI / 2);
  label(c, 'VIEWS', SAUCER.x, SAUCER.y + 34, 14, 'rgba(255,210,150,.9)');
  label(c, 'SHOOT', 514, 820, 11, 'rgba(255,190,110,.55)', -Math.PI / 2);
  label(c, 'BONUS', 255, 642, 11, 'rgba(255,190,110,.6)');

  // Kickout-Mulde
  const sg = c.createRadialGradient(SAUCER.x, SAUCER.y, 2, SAUCER.x, SAUCER.y, 16);
  sg.addColorStop(0, '#000'); sg.addColorStop(0.7, '#1a0f08'); sg.addColorStop(1, '#a9a39a');
  c.fillStyle = sg; c.beginPath(); c.arc(SAUCER.x, SAUCER.y, 16, 0, Math.PI * 2); c.fill();

  // Wände
  for (const s of segs) {
    if (s.kind === 'drop' || s.kind === 'sling' || s === plungerSeg) continue;
    if (s.kind === 'rubber') rubber(c, s.a, s.b, s.r); else chrome(c, s.a, s.b, s.r);
  }
  for (const k of circs) if (k.kind === 'post' && k.r) {
    c.fillStyle = '#f1ead9'; c.beginPath(); c.arc(k.x, k.y, k.r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#7a6f62'; c.beginPath(); c.arc(k.x, k.y, k.r * 0.45, 0, Math.PI * 2); c.fill();
  }
  // Apron unten mit Karten
  c.fillStyle = '#e6dcc6'; c.beginPath(); c.moveTo(LEFT, 968); c.lineTo(205, 968); c.lineTo(212, H); c.lineTo(LEFT, H); c.fill();
  c.beginPath(); c.moveTo(LANE_X, 968); c.lineTo(305, 968); c.lineTo(298, H); c.lineTo(LANE_X, H); c.fill();
  c.fillStyle = '#c8461a'; c.fillRect(20, 974, 170, 20); c.fillRect(318, 974, 170, 20);
  label(c, T.apron[0], 105, 985, 9, '#f6eedd');
  label(c, T.apron[1], 403, 985, 9, '#f6eedd');
  staticLayer = L;
}

function lamp(x: number, y: number, r: number, lit: boolean, color = '255,170,70', text?: string, textSize = 10) {
  const flick = 0.92 + Math.sin(S.time * 37 + x) * 0.04;
  ctx.fillStyle = lit ? `rgba(${color},${0.95 * flick})` : `rgba(${color},.16)`;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (lit) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6); g.addColorStop(0, `rgba(${color},.45)`); g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (text) label(ctx, text, x, y + 0.5, textSize, lit ? '#2a1205' : 'rgba(255,210,160,.45)');
}

function drawFlipper(f: Flipper) {
  const tx = f.p.x + Math.cos(f.a) * f.len, ty = f.p.y + Math.sin(f.a) * f.len;
  const nx = -Math.sin(f.a), ny = Math.cos(f.a);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.moveTo(f.p.x + nx * f.rp, f.p.y + ny * f.rp);
  ctx.lineTo(tx + nx * f.rt, ty + ny * f.rt);
  ctx.arc(tx, ty, f.rt, f.a + Math.PI / 2, f.a - Math.PI / 2, true);
  ctx.lineTo(f.p.x - nx * f.rp, f.p.y - ny * f.rp);
  ctx.arc(f.p.x, f.p.y, f.rp, f.a - Math.PI / 2, f.a + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = '#f4ecdb'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#c4301a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#8f8a80'; ctx.beginPath(); ctx.arc(f.p.x, f.p.y, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBall(b: Ball) {
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i]; ctx.fillStyle = `rgba(255,190,120,${(i / b.trail.length) * 0.08})`;
    ctx.beginPath(); ctx.arc(t.x, t.y, BR * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 5, BR, BR * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(b.x - 3.5, b.y - 4, 1, b.x, b.y, BR);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#e8e2d8'); g.addColorStop(0.7, '#7b746b'); g.addColorStop(0.92, '#3a2c22'); g.addColorStop(1, '#c07a3c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, Math.PI * 2); ctx.fill();
}

function draw() {
  if (!staticLayer) buildStatic();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const sh = reduced ? 0 : S.shake * 6;
  const ox = (Math.random() - 0.5) * sh, oy = (Math.random() - 0.5) * sh;
  ctx.drawImage(staticLayer!, ox * scale * dpr, oy * scale * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * scale * dpr, oy * scale * dpr);

  const dark = S.tilted;                     // bei TILT gehen alle Lichter aus
  const attract = S.mode !== 'play' && S.mode !== 'bonus';
  const chase = (i: number, n: number) => attract && Math.floor(S.time * 8) % n === i % n;
  const doomRed = S.doomed && Math.floor(S.time * 4) % 2 === 0;

  // Lampen: AGI
  LANES.forEach((x, i) => lamp(x, 168, 11, !dark && (S.agi[i] || chase(i, 3) || doomRed), '255,170,70', 'AGI'[i], 12));
  // VRAM
  drops.forEach((d, i) => lamp(70, d.a.y + 15, 7, !dark && (!d.on || chase(i, 4)), '255,120,50'));
  // Bonus 1–10 im Bogen
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (0.15 + 0.7 * (i / 9)), x = 255 - Math.cos(a) * 86, y = 690 - Math.sin(a) * 34 + 8;
    lamp(x, y, 6.5, !dark && (S.bonus > i || chase(i, 10)), '255,190,90', String(i + 1), 7);
  }
  [2, 3, 5].forEach((m, i) => lamp(215 + i * 40, 735, 10, !dark && (S.mult >= m || chase(i, 3)), '255,90,40', m + '×', 9));
  // DOOM-Lampe über der Mulde (wird mit P(doom) heller)
  lamp(SAUCER.x, SAUCER.y - 46, 14, !dark && (S.p > 0.5 || doomRed || chase(0, 2)), S.p > 0.5 ? '255,60,30' : '255,170,70', '☢', 15);
  // Gassen-Pfeile
  lamp(469, 470, 7, !dark && (S.spin > 2 || chase(1, 3)), '255,170,70', '▲', 8);
  lamp(469, 560, 7, !dark && (S.spin > 2 || chase(2, 3)), '255,170,70', '▲', 8);

  // Drop-Targets
  for (const d of drops) {
    if (!d.on) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(d.a.x - 4, d.a.y, 8, d.b.y - d.a.y); continue; }
    ctx.fillStyle = '#e0d4bb'; ctx.fillRect(d.a.x - 4, d.a.y, 9, d.b.y - d.a.y);
    ctx.fillStyle = '#c8461a'; ctx.fillRect(d.a.x + 1, d.a.y + 2, 4, d.b.y - d.a.y - 4);
    label(ctx, 'VRAM'[d.id!], d.a.x + 1, (d.a.y + d.b.y) / 2, 9, '#fff3dc');
  }
  // Slingshot-Gummis (zucken beim Kick)
  for (const s of segs) if (s.kind === 'sling') {
    const k = Math.max(0, 1 - (S.time - (s.hit ?? -9)) * 10);
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l = Math.hypot(dx, dy); let nx = dy / l, ny = -dx / l;
    if (s.id === 1) { nx = -nx; ny = -ny; }
    const off = k * 5;
    rubber(ctx, { x: s.a.x + nx * off, y: s.a.y + ny * off }, { x: s.b.x + nx * off, y: s.b.y + ny * off }, s.r);
  }
  // Pop-Bumper
  for (const c of circs) if (c.kind === 'bumper') {
    const k = Math.max(0, 1 - (S.time - (c.hit ?? -9)) * 6), on = !dark;
    ctx.fillStyle = '#120a06'; ctx.beginPath(); ctx.arc(c.x + 2, c.y + 4, c.r + 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b9b2a6'; ctx.beginPath(); ctx.arc(c.x, c.y, c.r + 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = doomRed ? '#e0301a' : '#c8461a'; ctx.beginPath(); ctx.arc(c.x, c.y, c.r - 2 - k * 3, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(c.x - 5, c.y - 6, 2, c.x, c.y, c.r - 6);
    g.addColorStop(0, on ? (k > 0 ? '#ffffff' : '#fff1c9') : '#6d655b'); g.addColorStop(1, on ? (k > 0 ? '#ffd27a' : '#f0b860') : '#3b342c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, c.r - 7, 0, Math.PI * 2); ctx.fill();
    label(ctx, c.label!, c.x, c.y + 1, c.label!.length > 3 ? 9 : 11, '#3a1707');
    if (on) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(c.x, c.y, c.r * 0.5, c.x, c.y, c.r * (2 + k));
      gl.addColorStop(0, `rgba(255,170,70,${0.3 + k * 0.4})`); gl.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * (2 + k), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  // Spinner
  {
    const h = Math.abs(Math.cos(S.spinA)) * 9 + 1.5;
    ctx.fillStyle = '#d9d2c4'; ctx.fillRect(SPIN.x0 + 4, SPIN.y - h / 2, SPIN.x1 - SPIN.x0 - 8, h);
    ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(SPIN.x0, SPIN.y); ctx.lineTo(SPIN.x1, SPIN.y); ctx.stroke();
  }
  // Abzug / Feder
  {
    const py = 972 + S.charge * 26;
    plungerSeg.a.y = plungerSeg.b.y = 972; // Kollision bleibt fest, nur die Optik federt
    ctx.strokeStyle = '#8d8a84'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 10; i++) { const y = py + 4 + i * ((H - py - 4) / 10); ctx.lineTo(i % 2 ? 506 : 522, y); } ctx.stroke();
    ctx.fillStyle = '#c8c2b6'; ctx.fillRect(LANE_X + 3, py - 3, RIGHT - LANE_X - 6, 8);
  }
  for (const b of balls) drawBall(b);
  for (const f of flippers) drawFlipper(f);

  // Glas: Spiegelung und warmes Licht; Untergangsrot wächst mit P(doom)
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  const pr = Math.min(1, S.p);
  if (pr > 0.3 && !dark) { ctx.fillStyle = `rgba(255,40,10,${(pr - 0.3) * 0.12 + (S.doomed ? 0.05 + 0.04 * Math.sin(S.time * 9) : 0)})`; ctx.fillRect(0, 0, W, H); }
  if (dark) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H); }
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,${200 - S.flash * 120},${150 - S.flash * 150},${S.flash * 0.7})`; ctx.fillRect(0, 0, W, H); }
  const gl = ctx.createLinearGradient(0, 0, W, H * 0.6);
  gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(0.42, 'rgba(255,255,255,0)'); gl.addColorStop(0.5, 'rgba(255,240,220,.06)'); gl.addColorStop(0.58, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- Schleife

let last = performance.now(), running = true;
function frame(now: number) {
  const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
  if (running) update(dt);
  draw();
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  running = !document.hidden; last = performance.now();
  if (document.hidden) { flippers.forEach((f) => (f.on = false)); S.charging = false; }
});
const ready = () => { staticLayer = null; };
art.addEventListener('load', ready);
document.fonts?.ready.then(ready);
resize(); hud(); elTicker.textContent = idleText();
if (location.search.includes('debug')) (window as any).__pb = { S, balls: () => balls, flip, plunge, startGame, doom };
requestAnimationFrame(frame);
