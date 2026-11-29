import { SONGS } from '../audio';
import { Game, Scene } from '../game';
import { bar, G, H, Look, LOOKS, P, panel, Particles, person, rect, text, W } from '../gfx';
import { clampStat, GRADES } from '../state';
import { gymWall } from './bg';

type HoldType = 'jug' | 'crimp' | 'sloper' | 'pinch';
type MoveKey = 'left' | 'up' | 'right' | 'dyno';
interface Hold { x: number; y: number; type: HoldType; key: MoveKey; top?: boolean; start?: boolean }
/** only the blue jugs in the middle of the route are shake-out holds (not start or top) */
const rest = (h: Hold) => h.type === 'jug' && !h.start && !h.top;

const HF: Record<HoldType, number> = { jug: 0.4, pinch: 1, sloper: 1.2, crimp: 1.3 };
const HOLD_NAME: Record<HoldType, string> = { jug: 'Henkel', pinch: 'Zange', sloper: 'Sloper', crimp: 'Leiste' };
const DRAIN = [4.5, 5, 5, 5.5];
const COST = [8, 9, 9.5, 14];
const MOVES = [9, 11, 12, 14];
const DYNOS = [1, 1, 1, 2];
const SHAKE_CAP = 0.7;
const TRIES = 5;
const JUG_COLOR = '#4dc3ff';
const COLOR = ['#40c057', '#fab005', '#e03131', '#343a40'];
const WEIGHTS: Record<HoldType, number>[] = [
  { jug: 5, pinch: 3, sloper: 1, crimp: 1 },
  { jug: 3, pinch: 3, sloper: 2, crimp: 2 },
  { jug: 1, pinch: 3, sloper: 3, crimp: 3 },
  { jug: 0.5, pinch: 2.5, sloper: 3, crimp: 4 },
];

function pick(w: Record<HoldType, number>, rnd: () => number): HoldType {
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (const [k, v] of Object.entries(w)) if ((r -= v) <= 0) return k as HoldType;
  return 'jug';
}

type Phase = 'ready' | 'climb' | 'dyno' | 'fall' | 'top';

/** Duel mode: same seeded route for both players, fixed stats, no tries/days */
export interface DuelOpts { seed: number; grade: number; ghost?: boolean; onTop?: () => void }
export interface Snap { lh: number; rh: number; lp: P; rp: P; g: number; m: number; ph: Phase; fy: number; sh: boolean }
const DUEL_STAT = 45;
const RIVAL: Look = { ...LOOKS.hero, shirt: '#e76f51', hair: '#2b2b2b', beard: undefined, shoes: '#2a9d8f' };
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Boulder implements Scene {
  gi: number;
  holds: Hold[] = [];
  lh = 0; rh = 1;
  lp: P = [0, 0]; rp: P = [0, 0];
  tween: { hand: 'l' | 'r'; from: P; to: P; t: number; dur: number; idx: number } | null = null;
  grip = 0; maxGrip = 0;
  tries = TRIES; tryNo = 0;
  phase: Phase = 'ready';
  camY = -H + 14;
  fallY = 0; fallV = 0; fallT = 0;
  dynoT = 0;
  shake = 0;
  t = 0;
  msg = '';
  fx = new Particles();
  shaking = false;
  wantShake = false;

  rnd: () => number = Math.random;
  tgt: Snap | null = null;
  constructor(private game: Game, carry?: { tries: number; tryNo: number } | null, public duel?: DuelOpts) {
    if (carry) { this.tries = carry.tries; this.tryNo = carry.tryNo; }
    this.gi = duel ? duel.grade : game.state.sent;
    if (duel) this.rnd = mulberry32(duel.seed);
    this.generate();
    this.reset();
  }

  enter() { this.game.audio.play(SONGS.boulder); }

  generate() {
    const gi = this.gi;
    const moves = MOVES[gi];
    const h: Hold[] = [
      { x: 150, y: -36, type: 'jug', key: 'up', start: true },
      { x: 170, y: -38, type: 'jug', key: 'up', start: true },
    ];
    const dynos = new Set<number>();
    while (dynos.size < DYNOS[gi]) dynos.add(4 + Math.floor(this.rnd() * (moves - 4)));
    const rest = 2 + Math.floor(moves / 2);
    let prevY = -38;
    let lastKey: MoveKey = 'up';
    for (let i = 2; i < 2 + moves; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const dyno = dynos.has(i) && i !== rest;
      const y = prevY - (dyno ? 28 : 13 + this.rnd() * 6);
      // the same hand's previous hold decides the direction: left, straight up, or right
      const prevX = h[i - 2].x;
      const other = h[i - 1].x;
      // keep the hand on its side of the body and the route on screen
      const place = (want: MoveKey) => {
        const shift = want === 'left' ? -(10 + this.rnd() * 8) : want === 'right' ? 10 + this.rnd() * 8 : (this.rnd() - 0.5) * 4;
        let x = prevX + shift;
        if (side < 0) x = Math.min(x, other - 6); else x = Math.max(x, other + 6);
        return Math.max(110, Math.min(220, x));
      };
      const keyOf = (x: number): MoveKey => (Math.abs(x - prevX) < 5 ? 'up' : x < prevX ? 'left' : 'right');
      // straight-up moves are the easy ones: at most one in a row, and rarer on harder grades
      const upOk = lastKey !== 'up' && this.rnd() < [0.4, 0.35, 0.3, 0.2][gi];
      const sides: MoveKey[] = this.rnd() < 0.5 ? ['left', 'right'] : ['right', 'left'];
      let x = place(upOk ? 'up' : sides[0]);
      if (!upOk && keyOf(x) === 'up') x = place(sides[1]);
      if (!upOk && keyOf(x) === 'up') x = prevX + (side < 0 ? -12 : 12); // last resort: step outwards
      x = Math.max(104, Math.min(226, x));
      const key = keyOf(x);
      lastKey = key;
      const last = i === 1 + moves;
      const type: HoldType = last || i === rest ? 'jug' : pick(WEIGHTS[gi], this.rnd);
      h.push({ x, y, type, key: dyno ? 'dyno' : key, top: last });
      prevY = y;
    }
    this.holds = h;
  }

  reset() {
    this.lh = 0; this.rh = 1;
    this.lp = [this.holds[0].x, this.holds[0].y];
    this.rp = [this.holds[1].x, this.holds[1].y];
    this.tween = null;
    this.maxGrip = 60 + this.ausdauer;
    this.grip = this.maxGrip;
    this.fallY = 0; this.fallV = 0; this.fallT = 0;
    this.phase = 'ready';
    this.msg = '';
  }

  get next() { return Math.max(this.lh, this.rh) + 1; }
  get kraft() { return this.duel ? DUEL_STAT : this.game.state.kraft; }
  get ausdauer() { return this.duel ? DUEL_STAT : this.game.state.ausdauer; }
  get moveCost() { return Math.max(2, COST[this.gi] - this.kraft * 0.15); }
  get dynoWindow() { return 0.18 + this.kraft / 450; }

  /** Network snapshot of this climber (duel) */
  snap(): Snap {
    const r1 = (p: P): P => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
    return { lh: this.lh, rh: this.rh, lp: r1(this.lp), rp: r1(this.rp), g: Math.round(this.grip * 10) / 10, m: this.maxGrip, ph: this.phase, fy: Math.round(this.fallY), sh: this.shaking };
  }
  /** Ghost: take the opponent's snapshot (positions are smoothed in update) */
  apply(sn: Snap) {
    this.tgt = sn;
    this.lh = sn.lh; this.rh = sn.rh; this.grip = sn.g; this.maxGrip = sn.m;
    if (sn.ph !== this.phase) { if (sn.ph === 'fall') this.fallT = 0; this.phase = sn.ph; }
    this.fallY = sn.fy; this.shaking = sn.sh;
  }

  body() {
    let [lx, ly] = this.lp, [rx, ry] = this.rp;
    if (this.phase === 'fall') {
      const hx = (lx + rx) / 2;
      lx = hx - 6; rx = hx + 6;
      ly = ry = Math.min(ly, ry) + 4;
    }
    const sx = (lx + rx) / 2;
    const sy = (ly + ry) / 2 + 10;
    const wob = this.shake > 0 ? Math.round(Math.sin(this.t * 60) * 1.5) : 0;
    const hip: P = [sx + wob, sy + 9 + this.fallY];
    const pose = {
      hip,
      lh: [lx, ly + this.fallY] as P,
      rh: [rx, ry + this.fallY] as P,
      lf: [hip[0] - 6, hip[1] + 11] as P,
      rf: [hip[0] + 6, hip[1] + 9] as P,
      back: true,
    };
    if (this.shaking) {
      // shake out the arm on the jug: drop the other hand and wiggle it
      const onLeftJug = rest(this.holds[this.lh]);
      const free: P = [hip[0] + (onLeftJug ? 8 : -8), hip[1] - 2 + Math.round(Math.sin(this.t * 30) * 2)];
      if (onLeftJug) pose.rh = free; else pose.lh = free;
    }
    return pose;
  }

  update(dt: number) {
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt);
    this.fx.update(dt);
    const inp = this.game.input;
    const audio = this.game.audio;
    const s = this.game.state;

    // camera
    const b = this.body();
    const target = Math.min(-H + 14, b.hip[1] - 105);
    this.camY += (target - this.camY) * Math.min(1, dt * 4);

    if (this.duel?.ghost) {
      // opponent: glide towards the last received hand positions
      const k = Math.min(1, dt * 15);
      if (this.tgt) {
        this.lp = [this.lp[0] + (this.tgt.lp[0] - this.lp[0]) * k, this.lp[1] + (this.tgt.lp[1] - this.lp[1]) * k];
        this.rp = [this.rp[0] + (this.tgt.rp[0] - this.rp[0]) * k, this.rp[1] + (this.tgt.rp[1] - this.rp[1]) * k];
      }
      this.fallT += dt;
      return;
    }

    if (this.tween) {
      const tw = this.tween;
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      const e = 1 - (1 - k) * (1 - k);
      const p: P = [tw.from[0] + (tw.to[0] - tw.from[0]) * e, tw.from[1] + (tw.to[1] - tw.from[1]) * e - Math.sin(k * Math.PI) * 4];
      if (tw.hand === 'l') this.lp = p; else this.rp = p;
      if (k >= 1) {
        if (tw.hand === 'l') this.lh = tw.idx; else this.rh = tw.idx;
        this.tween = null;
        audio.sfx('grab');
        this.fx.burst(tw.to[0], tw.to[1], 6, ['#ffffff', '#e9ecef'], 25);
        if (this.holds[tw.idx].top) this.sendIt();
      }
    }

    switch (this.phase) {
      case 'ready':
        if (this.duel) break; // the duel scene starts the climb after the countdown
        if (inp.hit('a')) { this.phase = 'climb'; this.tries--; this.tryNo++; s.attempts++; audio.sfx('select'); }
        if (inp.hit('b')) this.game.go(this.game.hub());
        break;
      case 'climb': {
        const lt = this.holds[this.lh].type, rt = this.holds[this.rh].type;
        const onJug = rest(this.holds[this.lh]) || rest(this.holds[this.rh]);
        this.wantShake = inp.down('down');
        const cap = this.maxGrip * SHAKE_CAP;
        // keep shaking while held, also once the cap is reached (no flicker at the line)
        this.shaking = this.wantShake && onJug && !this.tween && this.grip <= cap + 1e-6;
        this.grip -= DRAIN[this.gi] * (HF[lt] + HF[rt]) / 2 * dt;
        // shaking out helps, but the pump never fully goes away (max 70%)
        if (this.shaking) this.grip = Math.min(cap, this.grip + 14 * dt);
        if (!this.tween && !this.shaking) {
          const nh = this.holds[this.next];
          const pressed = (['left', 'up', 'right'] as const).find((k) => inp.hit(k));
          if (nh.key === 'dyno' && (inp.hit('a') || pressed)) {
            this.phase = 'dyno';
            this.dynoT = 0;
          } else if (pressed) {
            if (pressed === nh.key) this.move(0.14, 1);
            else { this.grip -= 10; this.shake = 0.25; audio.sfx('wrong'); }
          }
        }
        if (this.grip <= 0) this.fall();
        break;
      }
      case 'dyno': {
        this.dynoT += dt;
        const lt = this.holds[this.lh].type, rt = this.holds[this.rh].type;
        this.grip -= DRAIN[this.gi] * (HF[lt] + HF[rt]) / 2 * dt;
        if (inp.hit('a')) {
          const p = this.dynoPos();
          if (Math.abs(p - 0.5) < this.dynoWindow / 2) {
            this.phase = 'climb';
            audio.sfx('jump');
            this.move(0.26, 1.5);
          } else {
            this.msg = 'Dyno verpasst!';
            this.fall();
          }
        }
        if (this.grip <= 0) this.fall();
        break;
      }
      case 'fall': {
        this.fallT += dt;
        if (this.fallY < this.groundOffset()) {
          this.fallV += 500 * dt;
          this.fallY = Math.min(this.groundOffset(), this.fallY + this.fallV * dt);
          if (this.fallY >= this.groundOffset()) { audio.sfx('pop'); this.fx.burst(b.hip[0], 0, 14, ['#fff'], 40); }
        }
        if (this.duel) {
          // race: straight back to the start, it only costs time
          if (this.fallT > 1) { this.reset(); this.phase = 'climb'; }
          break;
        }
        if (this.fallT > 1 && inp.hit('a')) {
          if (this.tries > 0) { this.reset(); audio.sfx('select'); }
          else this.game.finishDay();
        }
        if (this.fallT > 1 && inp.hit('b')) this.game.finishDay();
        break;
      }
      case 'top':
        if (this.duel) { this.fallT += dt; break; }
        if (Math.random() < dt * 6) {
          const x = 40 + Math.random() * 240, y = this.camY + 20 + Math.random() * 60;
          this.fx.burst(x, y, 24, ['#ffd43b', '#ff6b6b', '#74c0fc', '#b2f2bb', '#fff'], 70);
        }
        if (this.fallT > 1 && inp.hit('a')) {
          // same day: keep going on the next project with the attempts left
          if (this.gi < 3 && this.tries > 0) this.game.go(new Boulder(this.game, { tries: this.tries, tryNo: this.tryNo }));
          else this.game.finishDay();
        }
        if (this.fallT > 1 && inp.hit('b')) this.game.finishDay();
        this.fallT += dt;
        break;
    }
  }

  groundOffset() {
    const base = this.body();
    return -(base.hip[1] - this.fallY) - 18;
  }

  dynoPos() { const p = (this.dynoT / 0.75) % 2; return p < 1 ? p : 2 - p; }

  move(dur: number, costMul: number) {
    const idx = this.next;
    const h = this.holds[idx];
    const hand = idx % 2 === 0 ? 'l' : 'r';
    this.grip -= this.moveCost * costMul;
    this.tween = { hand, from: hand === 'l' ? this.lp : this.rp, to: [h.x, h.y], t: 0, dur, idx };
  }

  fall() {
    if (this.phase === 'fall' || this.phase === 'top') return;
    this.phase = 'fall';
    this.tween = null;
    this.shaking = false;
    this.fallT = 0;
    if (!this.msg) this.msg = 'Grip ist alle!';
    this.game.audio.sfx('fall');
  }

  sendIt() {
    const s = this.game.state;
    this.phase = 'top';
    this.fallT = 0;
    if (this.duel) { this.game.audio.sfx('win'); this.duel.onTop?.(); return; }
    s.sent++;
    if (s.sent === 4) s.gripLeft = Math.max(0, Math.min(100, Math.round(100 * this.grip / this.maxGrip)));
    // sending is a workout, too
    s.kraft = clampStat(s.kraft + 3);
    s.ausdauer = clampStat(s.ausdauer + 3);
    this.game.audio.sfx('win');
  }

  /** Holds are shaped like the arrow key that grabs them */
  drawHold(g: G, h: Hold, c: string, hot = false) {
    const x = Math.round(h.x), y = Math.round(h.y);
    const outline = hot ? '#ffffff' : '#1a1020';
    // jugs (shake-out holds) get their own colour
    const fill = hot ? '#ffd27d' : rest(h) ? JUG_COLOR : c;
    if (h.key === 'dyno') {
      // big round dyno hold marked with "A"
      const blob = (r: number, col: string) => {
        g.fillStyle = col;
        for (let dy = -r; dy <= r; dy++) {
          const w = Math.round(Math.sqrt(r * r - dy * dy));
          g.fillRect(x - w, y + dy, 2 * w + 1, 1);
        }
      };
      blob(7, outline);
      blob(6, hot ? '#ff4d6d' : c);
      text(g, 'A', x - 3, y - 3, hot ? '#fff' : '#1a1020', 'left', 8, null);
      return;
    }
    const size: Record<HoldType, number> = { jug: 6, sloper: 5, pinch: 5, crimp: 4 };
    const shaft: Record<HoldType, number> = { jug: 0.5, sloper: 0.6, pinch: 0.3, crimp: 0.35 };
    const sz = size[h.type];
    const pts = (s: number, sw: number, grow: number) => {
      const out: [number, number][] = [];
      const half = Math.max(1, Math.round(s * sw)) + grow;
      for (let r = -s - grow; r <= s + grow; r++) {
        const w = r < 0 ? s + r + grow * 2 : half;
        for (let q = -w; q <= w; q++) {
          let px = q, py = r;
          if (h.key === 'left') [px, py] = [py, -px];
          else if (h.key === 'right') [px, py] = [-py, px];
          out.push([px, py]);
        }
      }
      return out;
    };
    g.fillStyle = outline;
    for (const [px, py] of pts(sz, shaft[h.type], 1)) g.fillRect(x + px, y + py, 1, 1);
    g.fillStyle = fill;
    for (const [px, py] of pts(sz, shaft[h.type], 0)) g.fillRect(x + px, y + py, 1, 1);
    // little bolt in the middle
    rect(g, x, y, 1, 1, 'rgba(0,0,0,0.5)');
  }

  draw(g: G) {
    const oy = this.camY;
    gymWall(g, oy);
    const c = COLOR[this.gi];
    // world-space drawing
    g.save();
    g.translate(0, -Math.round(oy));
    const showNext = (this.phase === 'climb' || this.phase === 'ready') && !this.tween;
    const blink = Math.floor(this.t * 6) % 2 === 0;
    this.holds.forEach((h, i) => this.drawHold(g, h, c, showNext && i === this.next && blink));
    const top = this.holds[this.holds.length - 1];
    text(g, 'TOP', top.x, top.y - 18, '#fff', 'center');
    if (showNext && this.holds[this.next].key === 'dyno') {
      const nh = this.holds[this.next];
      text(g, 'DYNO!', nh.x, nh.y + 10, '#ff4d6d', 'center');
    }
    // climber
    person(g, this.duel?.ghost ? RIVAL : LOOKS.hero, this.body());
    this.fx.draw(g);
    g.restore();

    if (this.duel) {
      // duel view: the duel scene draws names, grip and results; only my dyno meter here
      if (this.phase === 'dyno' && !this.duel.ghost) {
        const bx = 108, by = 140, bw = 104;
        panel(g, bx - 6, by - 16, bw + 12, 30);
        text(g, 'DYNO! A', W / 2 - 5, by - 10, '#fff', 'center');
        bar(g, bx, by, bw, 10, 0, 1, '#000');
        const zw = bw * this.dynoWindow;
        rect(g, bx + bw / 2 - zw / 2, by + 1, zw, 8, '#51cf66');
        rect(g, bx + this.dynoPos() * bw - 1, by - 2, 3, 14, '#fff');
      }
      return;
    }

    // HUD: grade + tries
    panel(g, 4, 4, 126, 30);
    rect(g, 10, 10, 18, 18, '#1a1020');
    rect(g, 11, 11, 16, 16, c);
    text(g, GRADES[this.gi], 34, 10, '#fff');
    text(g, `Versuch ${Math.max(1, this.tryNo)}/${TRIES}`, 34, 21, '#cde');
    // grip bar (vertical)
    // the tank grows with Ausdauer: bar height is proportional to max grip
    const gh = Math.round(110 * this.maxGrip / 160), gx = W - 20, gy = 22 + 110 - gh;
    text(g, 'GRIP', W - 4, 8, '#fff', 'right');
    rect(g, gx - 1, gy - 1, 14, gh + 2, '#1a1020');
    rect(g, gx, gy, 12, gh, '#3a2a40');
    const f = Math.max(0, this.grip / this.maxGrip);
    const col = f > 0.5 ? '#51cf66' : f > 0.25 ? '#fcc419' : '#ff6b6b';
    rect(g, gx, gy + gh * (1 - f), 12, gh * f, col);
    rect(g, gx, gy + gh * (1 - f), 3, gh * f, 'rgba(255,255,255,0.35)');
    rect(g, gx - 3, gy + gh * (1 - SHAKE_CAP), 18, 1, '#8fd3ff');
    // hold info
    if (this.phase === 'climb') {
      const lt = this.holds[this.lh].type, rt = this.holds[this.rh].type;
      text(g, `${HOLD_NAME[lt]} / ${HOLD_NAME[rt]}`, 6, H - 22, '#fff');
      const onJug = rest(this.holds[this.lh]) || rest(this.holds[this.rh]);
      const full = this.grip >= this.maxGrip * SHAKE_CAP - 1e-6;
      const [hint, hc] = this.shaking && full ? ['Ausgeschüttelt (max.)', '#8fd3ff']
        : this.shaking ? ['Schüttelt aus...', '#8fd3ff']
        : this.wantShake && !onJug ? ['Nur am blauen Henkel!', '#ff8fa3']
        : this.wantShake && full ? ['Mehr geht nicht (Linie)', '#ff8fa3']
        : onJug && !full ? ['Runter halten = ausschütteln', '#ffd27d']
        : ['Pfeil-Griff = nächster Zug', '#ffd27d'];
      text(g, hint, 6, H - 11, hc);
    }

    if (this.phase === 'dyno') {
      const bx = 80, by = 140, bw = 160;
      panel(g, bx - 28, by - 18, bw + 56, 34);
      text(g, 'DYNO! A im grünen Bereich', W / 2, by - 12, '#fff', 'center');
      bar(g, bx, by, bw, 10, 0, 1, '#000');
      const zw = bw * this.dynoWindow;
      rect(g, bx + bw / 2 - zw / 2, by + 1, zw, 8, '#51cf66');
      rect(g, bx + this.dynoPos() * bw - 1, by - 2, 3, 14, '#fff');
    }

    if (this.phase === 'ready') {
      panel(g, 28, 42, 264, 92);
      text(g, `Projekt ${GRADES[this.gi]}`, W / 2, 50, '#ffd27d', 'center');
      const tips = [
        'Griffe sind Pfeile: drück sie!',
        'Falsche Taste kostet Grip.',
        'Blaue Henkel: runter=schütteln',
        'Dyno: A im grünen Bereich.',
      ];
      tips.forEach((tp, i) => text(g, tp, 38, 64 + i * 12, '#fff'));
      text(g, 'A = Los!   B = zurück', W / 2, 116, '#c0eb75', 'center');
    }
    if (this.phase === 'fall' && this.fallT > 0.6) {
      panel(g, 50, 56, 220, 52);
      text(g, this.msg, W / 2, 64, '#ff8fa3', 'center');
      if (this.tries > 0) {
        text(g, `Noch ${this.tries} Versuch${this.tries > 1 ? 'e' : ''} heute`, W / 2, 78, '#fff', 'center');
        text(g, 'A = nochmal  B = Feierabend', W / 2, 92, '#c0eb75', 'center');
      } else {
        text(g, 'Die Unterarme sind durch.', W / 2, 78, '#fff', 'center');
        text(g, 'A = morgen weiter', W / 2, 92, '#c0eb75', 'center');
      }
    }
    if (this.phase === 'top' && this.fallT > 0.4) {
      panel(g, 40, 60, 240, 54);
      text(g, `SEND! ${GRADES[this.gi]}`, W / 2, 68, '#ffd27d', 'center', 16);
      const sub = this.gi === 3 ? '8a mit 39! Legendär!' : this.tries > 0 ? `Noch ${this.tries} ${this.tries === 1 ? 'Versuch' : 'Versuche'}: ${GRADES[this.gi + 1]}?` : `Morgen: ${GRADES[this.gi + 1]}`;
      text(g, sub, W / 2, 88, '#fff', 'center');
      text(g, this.gi < 3 && this.tries > 0 ? 'A = weiter  B = Feierabend' : 'A = weiter', W / 2, 100, '#c0eb75', 'center');
    }
  }
}
