import { bands, G, H, line, rect, W } from '../gfx';

// ---- sky that follows the player's local time of day ----
// Sun elevation from the local clock and date. Latitude is assumed to be
// central Europe; longitude is taken from the time zone (standard meridian).
// ?hour=21.5 overrides the clock for testing.
const LAT = 47.5 * Math.PI / 180;
function sunNow(): { elev: number; ha: number } {
  const now = new Date();
  const q = new URLSearchParams(location.search).get('hour');
  const start = new Date(now.getFullYear(), 0, 1);
  const day = Math.floor((now.getTime() - start.getTime()) / 864e5) + 1;
  const jan = new Date(now.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(now.getFullYear(), 6, 1).getTimezoneOffset();
  const dst = (Math.max(jan, jul) - now.getTimezoneOffset()) / 60; // 1 in summer time
  let hours = now.getHours() + now.getMinutes() / 60 - dst;
  if (q !== null && !isNaN(Number(q))) hours = Number(q) - dst;
  const B = 2 * Math.PI * (day - 81) / 364;
  const eot = (9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)) / 60;
  const ha = (hours + eot - 12) * 15 * Math.PI / 180;
  const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + day) / 365);
  const elev = Math.asin(Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(ha)) * 180 / Math.PI;
  return { elev, ha: ha * 180 / Math.PI };
}

interface SkyKey { e: number; top: string; bottom: string; mtn: string[]; cloud: string }
const KEYS: SkyKey[] = [
  { e: -14, top: '#0b0a24', bottom: '#1d1a4a', mtn: ['#2a2347', '#1f1a38', '#15112a'], cloud: '#3a3866' },
  { e: -5, top: '#2b1d5c', bottom: '#f28f6b', mtn: ['#6b3d7a', '#4a2a63', '#2e1d47'], cloud: '#e8a0a8' },
  { e: 3, top: '#4a6fb5', bottom: '#ffc58a', mtn: ['#7a5a8a', '#5a3f6e', '#3b2a52'], cloud: '#fff0dc' },
  { e: 14, top: '#4aa3df', bottom: '#bfe8ff', mtn: ['#6f8fb0', '#4f6f8f', '#34506b'], cloud: '#ffffff' },
];
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lerp = (a: string, b: string, t: number) =>
  '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

export interface SkyLook { elev: number; ha: number; top: string; bottom: string; mtn: string[]; cloud: string; night: number }
let cache: SkyLook | null = null, cacheAt = -1e9;
/** current sky colours (recomputed every 30 s) */
export function skyLook(): SkyLook {
  const now = performance.now();
  if (cache && now - cacheAt < 30000) return cache;
  const { elev, ha } = sunNow();
  let i = 0;
  while (i < KEYS.length - 2 && elev > KEYS[i + 1].e) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = Math.max(0, Math.min(1, (elev - a.e) / (b.e - a.e)));
  cache = {
    elev, ha,
    top: lerp(a.top, b.top, t), bottom: lerp(a.bottom, b.bottom, t), cloud: lerp(a.cloud, b.cloud, t),
    mtn: a.mtn.map((c, k) => lerp(c, b.mtn[k], t)),
    night: Math.max(0, Math.min(1, (-2 - elev) / 8)), // 0 = day, 1 = full night
  };
  cacheAt = now;
  return cache;
}

function moon(g: G, x: number, y: number, r: number, bg: string) {
  g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = bg; g.beginPath(); g.arc(x - r * 0.45, y - r * 0.3, r * 0.85, 0, Math.PI * 2); g.fill();
}

export function sky(g: G, t: number) {
  const L = skyLook();
  bands(g, 0, 0, W, 120, L.top, L.bottom, 10);
  // stars
  if (L.night > 0.2) {
    for (let i = 0; i < 30; i++) {
      const x = (i * 97) % W, y = (i * 53) % 60;
      if ((Math.floor(t * 2) + i) % 7 && (i % 10) / 10 < L.night) rect(g, x, y, 1, 1, '#fff6d5');
    }
  }
  if (L.night > 0.5) moon(g, 70, 30, 9, L.top);
  // sun: low and orange near the horizon, small and pale high up
  if (L.elev > -3) {
    // kept left (morning) or right (afternoon) of the title text
    const x = L.ha < 0 ? 52 : 268;
    const y = Math.round(Math.max(30, 84 - L.elev * 3));
    if (L.elev < 10) {
      rect(g, x - 14, y, 28, 28, '#ffd27d');
      rect(g, x - 18, y + 4, 36, 20, '#ffd27d');
      for (let yy = y + 8; yy < y + 28; yy += 4) rect(g, x - 20, yy, 40, 1, '#f5a26b');
    } else {
      rect(g, x - 9, y, 18, 18, '#fff3b0');
      rect(g, x - 12, y + 3, 24, 12, '#fff3b0');
    }
  }
}

export function mountains(g: G) {
  const m = skyLook().mtn;
  const layers: [string, number, number, number][] = [
    [m[0], 95, 0.05, 30],
    [m[1], 115, 0.08, 24],
    [m[2], 135, 0.12, 18],
  ];
  for (const [c, base, f, amp] of layers) {
    g.fillStyle = c;
    for (let x = 0; x < W; x++) {
      const h = Math.abs(Math.sin(x * f) * amp + Math.sin(x * f * 2.3 + 1) * amp * 0.4);
      g.fillRect(x, base - h, 1, H - base + h);
    }
  }
}

/** Living room backdrop for the hub & training */
export function livingRoom(g: G, t: number) {
  // wallpaper
  rect(g, 0, 0, W, 130, '#e9d8a6');
  for (let x = 0; x < W; x += 16) rect(g, x, 0, 8, 130, '#e3cf98');
  // window with sky
  rect(g, 208, 18, 72, 52, '#5a3a22');
  const L = skyLook();
  bands(g, 212, 22, 64, 44, L.top, L.bottom, 5);
  g.save(); g.beginPath(); g.rect(212, 22, 64, 44); g.clip();
  if (L.night > 0.3) {
    for (const [x, y] of [[218, 27], [231, 34], [252, 26], [266, 31], [224, 50], [259, 47], [270, 56]]) rect(g, x, y, 1, 1, '#fff6d5');
    if (L.night > 0.5) moon(g, 262, 31, 5, L.top);
  } else if (L.elev > -3 && L.elev < 12) {
    // low sun peeking in at morning/evening
    const sx = L.ha < 0 ? 222 : 266;
    rect(g, sx - 4, 52 - Math.max(0, L.elev), 8, 8, '#ffd27d');
  }
  // cloud drifts behind the glass (clipped to the window, behind the frame bars)
  const cx = 212 + ((t * 6) % 80) - 14;
  rect(g, cx, 36, 14, 4, L.cloud); rect(g, cx + 3, 33, 7, 3, L.cloud);
  g.restore();
  rect(g, 243, 22, 2, 44, '#5a3a22');
  rect(g, 212, 43, 64, 2, '#5a3a22');
  // poster of a boulder
  rect(g, 24, 20, 40, 50, '#1a1020');
  bands(g, 26, 22, 36, 46, '#457b9d', '#a8dadc', 4);
  g.fillStyle = '#6d5a4b';
  g.beginPath(); g.moveTo(28, 66); g.lineTo(36, 34); g.lineTo(52, 30); g.lineTo(60, 66); g.fill();
  rect(g, 40, 38, 2, 2, '#e63946'); rect(g, 46, 46, 2, 2, '#e63946'); rect(g, 38, 52, 2, 2, '#e63946');
  // hangboard
  rect(g, 120, 16, 44, 10, '#a0673a');
  rect(g, 124, 20, 8, 3, '#5a3a22'); rect(g, 138, 20, 8, 3, '#5a3a22'); rect(g, 152, 20, 8, 3, '#5a3a22');
  // floor
  rect(g, 0, 130, W, 50, '#a0673a');
  for (let y = 134; y < H; y += 8) line(g, 0, y, W, y, '#8a5530');
  for (let x = (0); x < W; x += 40) rect(g, x + ((Math.floor(x / 40) % 2) * 20), 130, 1, 50, '#8a5530');
  // rug
  rect(g, 60, 146, 200, 22, '#b5384c');
  rect(g, 64, 150, 192, 14, '#d65a6c');
}

const WALL_HOLDS: [number, number, string][] = [];
for (let i = 0; i < 160; i++) {
  WALL_HOLDS.push([(i * 151) % W, -((i * 89) % 900), ['#5c677d', '#7d6b91', '#6b8f71', '#8f6b6b'][i % 4]]);
}

/** Bouldering gym wall, scrolled by camY (world y of screen top) */
export function gymWall(g: G, camY: number) {
  bands(g, 0, 0, W, H, '#cbbfa7', '#a99e88', 6);
  // panel seams
  const off = ((-camY % 40) + 40) % 40;
  for (let y = off - 40; y < H; y += 40) rect(g, 0, y, W, 1, '#968b76');
  for (let x = 0; x < W; x += 40) rect(g, x, 0, 1, H, '#968b76');
  // bolt holes
  for (let y = off - 40; y < H; y += 10) for (let x = 5; x < W; x += 10) rect(g, x, y + 5, 1, 1, '#7a705f');
  // background holds (other routes)
  for (const [x, wy, c] of WALL_HOLDS) {
    const y = wy - camY;
    if (y > -10 && y < H + 10) { rect(g, x, y, 5, 4, '#1a1020'); rect(g, x + 1, y + 1, 3, 2, c); }
  }
  // volumes
  const v = (wy: number, x: number, w: number, c: string) => {
    const y = wy - camY;
    if (y < -60 || y > H + 60) return;
    g.fillStyle = c;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + w * 0.4); g.lineTo(x + w * 0.4, y + w); g.fill();
  };
  v(-120, 30, 40, '#4c6ef5');
  v(-260, 250, 36, '#f59f00');
  v(-420, 40, 46, '#37b24d');
  v(-600, 240, 40, '#e64980');
  // crash pad
  const py = 0 - camY;
  if (py < H) {
    rect(g, 0, py, W, H, '#2d2a32');
    rect(g, 0, py, W, 10, '#3d5a80');
    rect(g, 0, py, W, 2, '#5b7db1');
    for (let x = 0; x < W; x += 64) rect(g, x, py, 1, 10, '#293f5c');
  }
}
