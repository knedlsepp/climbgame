import { CONFIG } from '../config';
import { SONGS } from '../audio';
import { Game, Scene } from '../game';
import { arrow, bands, G, H, Look, LOOKS, P, panel, Particles, person, Pose, rect, stand, text, W } from '../gfx';
import { clampStat } from '../state';
import { livingRoom } from './bg';

const BPM = 110;
const BEAT = 60 / BPM;
const START_BEAT = 8;
const CHART = [
  // every arrow sits on a sound: beats (drums) or the melody's eighth notes (bars 9-10)
  'L.R.L.R.', 'L.R.L.R.', 'L.L.R.R.', 'L.R.L...',
  'R.L.R.L.', 'L.L.R.R.', 'L.R.R.L.', 'L.R.L...',
  'LRL.R.L.', 'RLR.L.R.', 'R.L.R.L.', 'L.R.L...',
];
const TRAVEL = 1.4;
const HIT_Y = 150;
const LANE_X = { L: 222, R: 268 };

interface Note { lane: 'L' | 'R'; t: number; judged: boolean; score: number }

export class Kids implements Scene {
  notes: Note[] = [];
  combo = 0; best = 0;
  lift = { L: 1, R: 1 };
  pops: { s: string; c: string; x: number; t: number }[] = [];
  fx = new Particles();
  done = false;
  gain = 0;
  t0 = 0;
  useCtx = false;
  wall = 0;
  constructor(private game: Game) {
    CHART.forEach((bar, b) => [...bar].forEach((ch, i) => {
      if (ch === 'L' || ch === 'R') this.notes.push({ lane: ch, t: (START_BEAT + b * 4 + i / 2) * BEAT, judged: false, score: 0 });
    }));
  }

  enter() {
    this.game.audio.play(SONGS.kids);
    this.useCtx = !!this.game.audio.ctx;
    this.t0 = this.useCtx ? this.game.audio.songStart : performance.now() / 1000 + 0.08;
  }

  get time() { return (this.useCtx ? this.game.audio.heardNow : performance.now() / 1000) - this.t0; }

  judge(lane: 'L' | 'R') {
    const t = this.time;
    const n = this.notes.find((n) => !n.judged && n.lane === lane && Math.abs(n.t - t) < 0.2);
    if (!n) { this.combo = 0; return; }
    const d = Math.abs(n.t - t);
    n.judged = true;
    const [score, label, c] = d < 0.07 ? [1, 'PERFEKT!', '#ffd43b'] : d < 0.13 ? [0.7, 'GUT', '#8ce99a'] : [0.4, 'OK', '#74c0fc'];
    n.score = score as number;
    this.combo++;
    this.best = Math.max(this.best, this.combo);
    this.lift[lane] = 0;
    this.pops.push({ s: label as string, c: c as string, x: LANE_X[lane], t: 0 });
    if (score === 1) this.fx.burst(LANE_X[lane], HIT_Y, 10, ['#ffd43b', '#fff'], 50);
    if (this.combo % 8 === 0) this.game.audio.sfx('giggle');
  }

  update(dt: number) {
    this.wall += dt;
    const inp = this.game.input;
    this.fx.update(dt);
    for (const k of ['L', 'R'] as const) this.lift[k] = Math.min(1, this.lift[k] + dt / 0.4);
    this.pops.forEach((p) => (p.t += dt));
    this.pops = this.pops.filter((p) => p.t < 0.6);
    if (this.done) {
      if (inp.hit('a')) this.game.finishDay();
      return;
    }
    if (inp.hit('left')) this.judge('L');
    if (inp.hit('right')) this.judge('R');
    const t = this.time;
    for (const n of this.notes) {
      if (!n.judged && t - n.t > 0.2) {
        n.judged = true;
        this.combo = 0;
        this.pops.push({ s: 'DANEBEN', c: '#ff8787', x: LANE_X[n.lane], t: 0 });
      }
    }
    if (t > this.notes[this.notes.length - 1].t + 1.2) this.finish();
  }

  get accuracy() { return this.notes.reduce((a, n) => a + n.score, 0) / this.notes.length; }

  finish() {
    this.done = true;
    const s = this.game.state;
    const acc = this.accuracy;
    this.gain = Math.round(6 + 22 * acc);
    s.kraft = clampStat(s.kraft + this.gain);
    s.ausdauer = clampStat(s.ausdauer + Math.round(2 * acc));
    this.game.audio.play(SONGS.title);
    this.game.audio.sfx(acc > 0.5 ? 'giggle' : 'blip');
  }

  draw(g: G) {
    livingRoom(g, this.wall);
    // hero & kids
    const hx = 92, gy = 152;
    const k = (lane: 'L' | 'R') => Math.sin(Math.PI * this.lift[lane]);
    const kL = k('L'), kR = k('R');
    const squat = Math.round(Math.max(kL, kR) * 2);
    const hero: Pose = { ...stand(hx, gy, LOOKS.hero, 'down', -squat), smile: kL + kR > 0.5 };
    hero.lf = [hx - 4, gy]; hero.rf = [hx + 4, gy];
    const kidPose = (L: Look, rest: number, side: number, kk: number): Pose => {
      const x = rest + (hx + side * 8 - rest) * Math.min(1, kk * 1.6);
      const y = gy - kk * 30;
      return { ...stand(x, y, L, kk > 0.3 ? 'up' : 'down'), smile: kk > 0.2 };
    };
    const vp = kidPose(LOOKS.valentin, 60, -1, kL), lp = kidPose(LOOKS.luisa, 124, 1, kR);
    const hand = (p: Pose, side: number): P => [p.hip[0] + side * 2, p.hip[1] - 2];
    if (kL > 0.05) hero.lh = hand(vp, -1);
    if (kR > 0.05) hero.rh = hand(lp, 1);
    person(g, LOOKS.hero, hero);
    person(g, LOOKS.valentin, vp);
    person(g, LOOKS.luisa, lp);
    text(g, CONFIG.kid1, 60, 162, '#fff', 'center');
    text(g, CONFIG.kid2, 124, 162, '#fff', 'center');

    // rhythm lanes
    rect(g, 196, 0, 98, H, '#1a1020');
    bands(g, 198, 0, 94, H, '#2b1d5c', '#4a2a63', 8);
    for (const lane of ['L', 'R'] as const) {
      const x = LANE_X[lane];
      rect(g, x - 1, 0, 2, H, 'rgba(255,255,255,0.12)');
      // pulse on every beat, so the beat is visible too
      const onBeat = this.time > 0 && (this.time / BEAT) % 1 < 0.15;
      rect(g, x - 11, HIT_Y - 8, 22, 16, onBeat ? '#ffffff' : '#1a1020');
      rect(g, x - 10, HIT_Y - 7, 20, 14, this.lift[lane] < 0.3 ? '#ffd27d' : '#5a4a7a');
      arrow(g, x, HIT_Y, lane === 'L' ? 'left' : 'right', '#fff');
    }
    text(g, 'V', LANE_X.L, HIT_Y + 12, '#a5d8ff', 'center');
    text(g, 'L', LANE_X.R, HIT_Y + 12, '#ffe066', 'center');
    const t = this.time;
    for (const n of this.notes) {
      if (n.judged) continue;
      const y = HIT_Y - ((n.t - t) / TRAVEL) * HIT_Y;
      if (y < -10 || y > H + 10) continue;
      const x = LANE_X[n.lane];
      const c = n.lane === 'L' ? '#4dabf7' : '#ffd43b';
      rect(g, x - 9, y - 5, 18, 10, '#1a1020');
      rect(g, x - 8, y - 4, 16, 8, c);
      rect(g, x - 8, y - 4, 16, 2, 'rgba(255,255,255,0.5)');
    }
    for (const p of this.pops) text(g, p.s, p.x, HIT_Y - 26 - p.t * 30, p.c, 'center');
    this.fx.draw(g);

    // header
    panel(g, 4, 4, 186, 22);
    text(g, 'KINDER-KETTLEBELLS', 12, 11, '#ffd27d');
    if (this.combo > 1) text(g, `${this.combo}x`, W - 32, 6, '#fff', 'center');
    if (!this.done && t < START_BEAT * BEAT) {
      const left = Math.ceil((START_BEAT * BEAT - t) / BEAT);
      text(g, left > 4 ? 'Pfeile im Takt!' : left > 1 ? `${left - 1}` : 'LOS!', 92, 84, '#fff', 'center', left > 4 ? 8 : 16);
      if (left > 4) text(g, `< ${CONFIG.kid1}   ${CONFIG.kid2} >`, 92, 98, '#ffd27d', 'center');
    }
    if (this.done) {
      const acc = this.accuracy;
      panel(g, 20, 40, 170, 86);
      text(g, 'Training fertig!', 105, 48, '#ffd27d', 'center');
      text(g, `Treffer: ${Math.round(acc * 100)}%`, 30, 64);
      text(g, `Beste Combo: ${this.best}`, 30, 76);
      text(g, `KRAFT +${this.gain}`, 30, 90, '#ff8fa3');
      const q = acc > 0.8 ? `"Nochmal, ${CONFIG.kidsCall}!"` : acc > 0.5 ? '"Hihi, kitzelt!"' : `"${CONFIG.kidsCall} wackelt!"`;
      text(g, q, 105, 104, '#fff', 'center');
      text(g, 'A = weiter', 105, 116, '#c0eb75', 'center');
    }
  }
}
