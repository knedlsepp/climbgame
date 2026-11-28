export const W = 320;
export const H = 180;
export type G = CanvasRenderingContext2D;
export type P = [number, number];

export const FONT = "'Press Start 2P'";

export function rect(g: G, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function text(
  g: G, s: string, x: number, y: number,
  c = '#fff', align: CanvasTextAlign = 'left', size = 8, shadow: string | null = '#1a1020',
) {
  g.font = `${size}px ${FONT}`;
  g.textBaseline = 'top';
  g.textAlign = align;
  x = Math.round(x); y = Math.round(y);
  if (shadow) {
    g.fillStyle = shadow;
    g.fillText(s, x + 1, y + 1);
  }
  g.fillStyle = c;
  g.fillText(s, x, y);
}

export function wrap(s: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if ((line + ' ' + w).trim().length > maxChars) {
        out.push(line);
        line = w;
      } else line = (line + ' ' + w).trim();
    }
    out.push(line);
  }
  return out;
}

/** Bresenham line with square brush */
export function line(g: G, x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  g.fillStyle = c;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const o = Math.floor(t / 2);
  for (;;) {
    g.fillRect(x0 - o, y0 - o, t, t);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a: string, b: string, t: number) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** SNES-style banded vertical gradient */
export function bands(g: G, x: number, y: number, w: number, h: number, top: string, bottom: string, steps = 8) {
  const bh = h / steps;
  for (let i = 0; i < steps; i++) {
    rect(g, x, y + Math.floor(i * bh), w, Math.ceil(bh) + 1, mix(top, bottom, i / (steps - 1)));
  }
}

/** Classic RPG window */
export function panel(g: G, x: number, y: number, w: number, h: number) {
  rect(g, x, y, w, h, '#f4f0e8');
  rect(g, x + 1, y + 1, w - 2, h - 2, '#1a1020');
  bands(g, x + 2, y + 2, w - 4, h - 4, '#3b3a9a', '#1b1b5a', 6);
}

export function bar(g: G, x: number, y: number, w: number, h: number, v: number, max: number, color: string) {
  rect(g, x, y, w, h, '#1a1020');
  rect(g, x + 1, y + 1, w - 2, h - 2, '#3a2a40');
  const f = Math.max(0, Math.min(1, v / max));
  rect(g, x + 1, y + 1, (w - 2) * f, h - 2, color);
  rect(g, x + 1, y + 1, (w - 2) * f, 1, 'rgba(255,255,255,0.35)');
}

const ARROW = ['   #   ', '  ###  ', ' ##### ', '#######', '  ###  ', '  ###  ', '  ###  '];
export function arrow(g: G, cx: number, cy: number, dir: 'up' | 'down' | 'left' | 'right', c: string) {
  g.fillStyle = c;
  for (let r = 0; r < 7; r++)
    for (let q = 0; q < 7; q++) {
      if (ARROW[r][q] !== '#') continue;
      let x = q - 3, y = r - 3;
      if (dir === 'down') y = -y;
      else if (dir === 'left') [x, y] = [y, -x];
      else if (dir === 'right') [x, y] = [-y, x];
      g.fillRect(Math.round(cx) + x, Math.round(cy) + y, 1, 1);
    }
}

export function heart(g: G, x: number, y: number, c = '#ff4d6d') {
  const H = [' ## ## ', '#######', '#######', ' ##### ', '  ###  ', '   #   '];
  g.fillStyle = c;
  H.forEach((row, r) => [...row].forEach((ch, q) => ch === '#' && g.fillRect(Math.round(x) + q, Math.round(y) + r, 1, 1)));
}

// ---------------------------------------------------------------- people

export interface Look {
  skin: string; hair: string; shirt: string; pants: string; shoes: string;
  long?: boolean; beard?: string; size?: Size; dress?: boolean;
}

export type Size = 'tall' | 'adult' | 'kid' | 'baby';
/** body proportions: torso height, torso width, head size, leg length, arm length */
export const DIMS: Record<Size, { torso: number; tw: number; hs: number; leg: number; arm: number }> = {
  tall: { torso: 10, tw: 7, hs: 6, leg: 9, arm: 8 },
  adult: { torso: 8, tw: 6, hs: 6, leg: 7, arm: 7 },
  kid: { torso: 6, tw: 5, hs: 5, leg: 5, arm: 5 },
  baby: { torso: 4, tw: 5, hs: 5, leg: 2, arm: 3 },
};

export interface Pose { hip: P; lh: P; rh: P; lf: P; rf: P; back?: boolean; blink?: boolean; smile?: boolean }

export const LOOKS = {
  hero: { size: 'tall', skin: '#f1c27d', hair: '#5a3a22', beard: '#6b4429', shirt: '#2a9d8f', pants: '#3d405b', shoes: '#e76f51' } as Look,
  julia: { size: 'adult', skin: '#f3c9a0', hair: '#9c4a2a', long: true, dress: true, shirt: '#e85d75', pants: '#f3c9a0', shoes: '#f4f0e8' } as Look,
  valentin: { skin: '#f6d0a8', hair: '#c8a165', size: 'kid', shirt: '#457b9d', pants: '#1d3557', shoes: '#e63946' } as Look,
  luisa: { skin: '#f6d0a8', hair: '#e9c46a', size: 'baby', shirt: '#ffb703', pants: '#ffb703', shoes: '#f6d0a8' } as Look,
};

const OUT = '#1a1020';

function personPass(g: G, L: Look, p: Pose, o: boolean) {
  const C = (c: string) => (o ? OUT : c);
  const t = o ? 4 : 2; // limb thickness (outline is wider)
  const { torso, tw, hs } = DIMS[L.size ?? 'adult'];
  const [hx, hy] = p.hip.map(Math.round) as P;
  const sy = hy - torso;
  const e = o ? 1 : 0;
  // legs
  line(g, hx - 2, hy, p.lf[0], p.lf[1] - 1, C(L.pants), t);
  line(g, hx + 1, hy, p.rf[0], p.rf[1] - 1, C(L.pants), t);
  rect(g, p.lf[0] - 2 - e, p.lf[1] - 1 - e, 3 + 2 * e, 2 + 2 * e, C(L.shoes));
  rect(g, p.rf[0] - 1 - e, p.rf[1] - 1 - e, 3 + 2 * e, 2 + 2 * e, C(L.shoes));
  // torso
  const tx = hx - Math.floor(tw / 2);
  rect(g, tx - e, sy - e, tw + 2 * e, torso + 1 + 2 * e, C(L.shirt));
  if (L.dress) rect(g, tx - 1 - e, hy - 2 - e, tw + 2 + 2 * e, 4 + 2 * e, C(L.shirt));
  if (!o && !L.dress) rect(g, tx, hy - 1, tw, 2, C(L.pants));
  // arms
  for (const [sx, h] of [[tx, p.lh], [tx + tw - 1, p.rh]] as [number, P][]) {
    const mx = sx + (h[0] - sx) * 0.3, my = sy + 1 + (h[1] - sy - 1) * 0.3;
    line(g, sx, sy + 1, h[0], h[1], C(L.skin), t);
    if (!o) line(g, sx, sy + 1, mx, my, C(L.shirt), t);
    rect(g, h[0] - 1 - e, h[1] - 1 - e, 2 + 2 * e, 2 + 2 * e, C(L.skin));
  }
  // head
  const x0 = hx - Math.floor(hs / 2), y0 = sy - hs;
  rect(g, x0 - e, y0 - e, hs + 2 * e, hs + 2 * e, C(L.skin));
  if (L.long) rect(g, x0 - 1 - e, y0 - e, hs + 2 + 2 * e, hs + 3 + 2 * e, C(L.hair));
  if (o) return;
  rect(g, x0, y0, hs, hs, L.skin);
  if (p.back) {
    rect(g, x0, y0, hs, hs, L.hair);
    if (L.long) rect(g, x0 - 1, y0, hs + 2, hs + 3, L.hair);
    return;
  }
  rect(g, x0, y0, hs, 2, L.hair);
  rect(g, x0, y0, 1, 3, L.hair);
  rect(g, x0 + hs - 1, y0, 1, 3, L.hair);
  if (L.long) { rect(g, x0 - 1, y0, 1, hs + 3, L.hair); rect(g, x0 + hs, y0, 1, hs + 3, L.hair); }
  if (!p.blink) {
    rect(g, x0 + 1, y0 + 3, 1, 1, OUT);
    rect(g, x0 + hs - 2, y0 + 3, 1, 1, OUT);
  }
  if (L.beard) { rect(g, x0, y0 + hs - 2, hs, 2, L.beard); rect(g, x0 + 2, y0 + hs - 2, hs - 4, 1, p.smile ? '#fff' : '#c0605a'); }
  else if (p.smile) rect(g, x0 + 2, y0 + hs - 2, hs - 4, 1, '#c0605a');
}

export function person(g: G, L: Look, p: Pose) {
  personPass(g, L, p, true);
  personPass(g, L, p, false);
}

/** Standing pose helper. arms: 'down' | 'up' | 'wave' | 'hips' */
export function stand(x: number, y: number, L: Look, arms: 'down' | 'up' | 'wave' | 'out' = 'down', bob = 0): Pose {
  const { leg, torso, arm: l } = DIMS[L.size ?? 'adult'];
  const hipY = y - leg - bob;
  const sy = hipY - torso;
  const hands: Record<string, [P, P]> = {
    down: [[x - 5, sy + l + 2], [x + 5, sy + l + 2]],
    up: [[x - 5, sy - l], [x + 5, sy - l]],
    wave: [[x - 5, sy + l + 2], [x + 7, sy - l + 1 + Math.round(bob)]],
    out: [[x - 9, sy + 2], [x + 9, sy + 2]],
  };
  const [lh, rh] = hands[arms];
  return { hip: [x, hipY], lh, rh, lf: [x - 2, y], rf: [x + 2, y] };
}

/** Julia lying horizontally (Hebefigur), head left */
export function lyingLady(g: G, L: Look, cx: number, cy: number, t: number) {
  for (const o of [true, false]) {
    const C = (c: string) => (o ? OUT : c);
    const e = o ? 1 : 0;
    const th = o ? 4 : 2;
    // legs back (to the right)
    line(g, cx + 5, cy, cx + 16, cy - 2 + Math.round(Math.sin(t * 3)), C(L.pants), th);
    line(g, cx + 5, cy + 1, cx + 15, cy + 3, C(L.pants), th);
    // dress body horizontal
    rect(g, cx - 5 - e, cy - 3 - e, 11 + 2 * e, 6 + 2 * e, C(L.shirt));
    // arms spread forward / up
    line(g, cx - 4, cy - 2, cx - 11, cy - 9 + Math.round(Math.sin(t * 2)), C(L.skin), th);
    line(g, cx - 3, cy + 2, cx - 12, cy - 3, C(L.skin), th);
    // head
    rect(g, cx - 12 - e, cy - 4 - e, 6 + 2 * e, 6 + 2 * e, C(L.skin));
    if (!o) {
      rect(g, cx - 7, cy - 5, 4, 8, L.hair);
      rect(g, cx - 4, cy - 2, 6, 3, L.hair);
      rect(g, cx - 11, cy - 2, 1, 1, OUT);
      rect(g, cx - 10, cy + 0, 2, 1, '#c0605a');
    }
  }
}

// ---------------------------------------------------------------- particles

export interface Particle { x: number; y: number; vx: number; vy: number; life: number; c: string; kind?: 'heart' | 'px' }
export class Particles {
  list: Particle[] = [];
  add(p: Particle) { this.list.push(p); }
  burst(x: number, y: number, n: number, colors: string[], speed = 60) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.8, c: colors[i % colors.length] });
    }
  }
  update(dt: number, gravity = 60) {
    for (const p of this.list) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.kind === 'heart' ? -10 : gravity) * dt;
      p.life -= dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(g: G, oy = 0) {
    for (const p of this.list) {
      if (p.kind === 'heart') heart(g, p.x, p.y - oy, p.c);
      else rect(g, p.x, p.y - oy, 2, 2, p.c);
    }
  }
}
