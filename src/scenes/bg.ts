import { bands, G, H, line, rect, W } from '../gfx';

export function sky(g: G, t: number) {
  bands(g, 0, 0, W, 120, '#2b1d5c', '#f28f6b', 10);
  // stars
  for (let i = 0; i < 30; i++) {
    const x = (i * 97) % W, y = (i * 53) % 60;
    if ((Math.floor(t * 2) + i) % 7) rect(g, x, y, 1, 1, '#fff6d5');
  }
  // sun
  rect(g, 236, 70, 28, 28, '#ffd27d');
  rect(g, 232, 74, 36, 20, '#ffd27d');
  for (let y = 78; y < 98; y += 4) rect(g, 230, y, 40, 1, '#f5a26b');
}

export function mountains(g: G) {
  const layers: [string, number, number, number][] = [
    ['#6b3d7a', 95, 0.05, 30],
    ['#4a2a63', 115, 0.08, 24],
    ['#2e1d47', 135, 0.12, 18],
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
  bands(g, 212, 22, 64, 44, '#7ec8e3', '#d8f3ff', 5);
  // cloud drifts behind the glass (clipped to the window, behind the frame bars)
  const cx = 212 + ((t * 6) % 80) - 14;
  g.save(); g.beginPath(); g.rect(212, 22, 64, 44); g.clip();
  rect(g, cx, 30, 14, 4, '#fff'); rect(g, cx + 3, 27, 7, 3, '#fff');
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
