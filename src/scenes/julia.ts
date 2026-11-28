import { CONFIG } from '../config';
import { SONGS } from '../audio';
import { Game, Scene } from '../game';
import { arrow, G, LOOKS, lyingLady, panel, Particles, person, Pose, rect, stand, text, W, wrap } from '../gfx';
import { clampStat } from '../state';
import { livingRoom } from './bg';

type Phase = 'intro' | 'run' | 'miss' | 'lift' | 'result';
const HX = 110, GY = 152;
const LIFT_TIME = 8;

export class Julia implements Scene {
  phase: Phase = 'intro';
  t = 0; pt = 0;
  jx = 330;
  tries = 3;
  b = 0; bv = 0;
  inZone = 0; held = 0;
  dropped = false;
  gain = 0;
  msg = '';
  fx = new Particles();
  constructor(private game: Game) {}
  enter() { this.game.audio.play(SONGS.julia); }

  setPhase(p: Phase) { this.phase = p; this.pt = 0; }

  update(dt: number) {
    this.t += dt; this.pt += dt;
    this.fx.update(dt, 0);
    const inp = this.game.input;
    const audio = this.game.audio;
    const s = this.game.state;
    switch (this.phase) {
      case 'intro':
        if (inp.hit('a')) { this.jx = 330; this.setPhase('run'); audio.sfx('select'); }
        if (inp.hit('b')) this.game.go(this.game.hub());
        break;
      case 'run': {
        this.jx -= 130 * dt;
        const d = this.jx - HX;
        if (inp.hit('a')) {
          if (d <= 28 && d >= 10) {
            this.setPhase('lift');
            this.b = (Math.random() - 0.5) * 0.2; this.bv = 0;
            audio.sfx('jump');
          } else this.miss('Zu früh!');
        } else if (d < 6) this.miss('Zu spät!');
        break;
      }
      case 'miss':
        if (this.pt > 1 && inp.hit('a')) {
          if (this.tries > 0) { this.jx = 330; this.setPhase('run'); }
          else this.finish();
        }
        break;
      case 'lift': {
        const wob = 1.4 - s.ausdauer / 120;
        this.bv += ((Math.random() - 0.5) * 6 * wob + this.b * 1.2) * dt;
        if (inp.down('left')) this.bv -= 3 * dt;
        if (inp.down('right')) this.bv += 3 * dt;
        this.bv *= Math.pow(0.6, dt);
        this.b += this.bv * dt;
        this.held += dt;
        if (Math.abs(this.b) < 0.3) {
          this.inZone += dt;
          if (Math.random() < dt * 4) {
            this.fx.add({ x: HX - 6 + Math.random() * 16, y: GY - 60, vx: (Math.random() - 0.5) * 20, vy: -15, life: 1.4, c: '#ff4d6d', kind: 'heart' });
            if (Math.random() < 0.3) audio.sfx('heart');
          }
        }
        if (Math.abs(this.b) >= 1) { this.dropped = true; audio.sfx('fall'); this.finish(); }
        else if (this.held >= LIFT_TIME) { audio.sfx('win'); this.finish(); }
        break;
      }
      case 'result':
        if (this.pt > 0.8 && inp.hit('a')) this.game.finishDay();
        break;
    }
  }

  miss(m: string) {
    this.msg = m;
    this.tries--;
    this.game.audio.sfx('wrong');
    this.setPhase('miss');
  }

  finish() {
    const s = this.game.state;
    const ratio = this.inZone / LIFT_TIME;
    this.gain = this.held > 0 ? Math.round(6 + 22 * ratio) : 3;
    s.ausdauer = clampStat(s.ausdauer + this.gain);
    s.kraft = clampStat(s.kraft + (this.held > 0 ? 2 : 0));
    this.setPhase('result');
  }

  draw(g: G) {
    livingRoom(g, this.t);
    // spotlight
    g.fillStyle = 'rgba(30,10,40,0.35)';
    g.fillRect(0, 0, W, 180);
    g.fillStyle = 'rgba(255,240,200,0.18)';
    g.beginPath(); g.moveTo(HX - 8, 0); g.lineTo(HX + 8, 0); g.lineTo(HX + 40, GY + 4); g.lineTo(HX - 40, GY + 4); g.fill();

    const lifting = this.phase === 'lift' || (this.phase === 'result' && this.held > 0 && !this.dropped);
    if (lifting) {
      const lean = Math.round(this.b * 5);
      const hero: Pose = { ...stand(HX + lean, GY, LOOKS.hero, 'up'), smile: true };
      hero.lf = [HX - 4, GY]; hero.rf = [HX + 4, GY];
      hero.lh = [HX + lean * 2 - 5, GY - 39]; hero.rh = [HX + lean * 2 + 5, GY - 39];
      person(g, LOOKS.hero, hero);
      lyingLady(g, LOOKS.julia, HX + lean * 2 + 2, GY - 42 + Math.round(Math.sin(this.t * 3)), this.t);
    } else {
      person(g, LOOKS.hero, { ...stand(HX, GY, LOOKS.hero, 'out'), smile: true });
      const running = this.phase === 'run';
      const jx = this.phase === 'intro' ? 250 : this.phase === 'result' ? HX + 22 : this.jx;
      const p = stand(Math.round(jx), GY, LOOKS.julia, running ? 'out' : 'wave', 0);
      if (running) {
        const ph = Math.sin(this.t * 18) * 4;
        p.lf = [jx - 2 + ph, GY]; p.rf = [jx + 2 - ph, GY];
        p.lh = [jx - 9, p.hip[1] - 14]; p.rh = [jx + 4, p.hip[1] - 4];
      }
      person(g, LOOKS.julia, { ...p, smile: true });
    }
    this.fx.draw(g);

    panel(g, 4, 4, 200, 22);
    text(g, `${CONFIG.wife.toUpperCase()}-HEBEFIGUR`, 12, 11, '#ffd27d');

    if (this.phase === 'run' || this.phase === 'miss') {
      // distance meter
      const bx = 180, by = 40, bw = 130;
      panel(g, bx - 6, by - 8, bw + 12, 30);
      rect(g, bx, by, bw, 8, '#3a2a40');
      const scale = bw / 220;
      rect(g, bx + 10 * scale, by, 18 * scale, 8, '#51cf66');
      const d = Math.max(0, this.jx - HX);
      rect(g, bx + Math.min(bw, d * scale) - 1, by - 2, 3, 12, '#ff4d6d');
      text(g, 'A beim Grünen!', bx + bw / 2, by + 11, '#fff', 'center');
    }
    if (this.phase === 'miss' && this.pt > 0.3) {
      panel(g, 60, 70, 200, 44);
      text(g, this.msg, W / 2, 78, '#ff8fa3', 'center');
      text(g, this.tries > 0 ? `A = nochmal (${this.tries})` : 'A = weiter', W / 2, 96, '#c0eb75', 'center');
    }
    if (this.phase === 'lift') {
      const bx = 160, by = 60, bw = 150;
      panel(g, bx - 6, by - 26, bw + 12, 48);
      text(g, 'Balance halten!', bx + bw / 2, by - 18, '#fff', 'center');
      rect(g, bx, by, bw, 8, '#c92a2a');
      rect(g, bx + bw * 0.25, by, bw * 0.5, 8, '#fcc419');
      rect(g, bx + bw * 0.35, by, bw * 0.3, 8, '#51cf66');
      rect(g, bx + bw / 2 + this.b * bw / 2 - 1, by - 3, 3, 14, '#fff');
      arrow(g, bx + 6, by + 15, 'left', '#ffd27d');
      arrow(g, bx + bw - 6, by + 15, 'right', '#ffd27d');
      rect(g, bx + 16, by + 13, (bw - 32) * (1 - this.held / LIFT_TIME), 4, '#ff8fa3');
    }
    if (this.phase === 'intro') {
      panel(g, 150, 40, 164, 84);
      const lines = wrap(`${CONFIG.wife} nimmt Anlauf! Drück A im richtigen Moment, dann mit links/rechts die Balance halten.`, 18);
      lines.forEach((l, i) => text(g, l, 158, 48 + i * 11));
      text(g, 'A = Musik ab!', 232, 112, '#c0eb75', 'center');
    }
    if (this.phase === 'result' && this.pt > 0.4) {
      panel(g, 150, 40, 164, 84);
      const ok = this.held >= LIFT_TIME;
      const head = ok ? 'Traumhaft!' : this.dropped ? 'Uff! Gelandet.' : 'Heute nicht...';
      text(g, head, 232, 48, '#ffd27d', 'center');
      const q = ok ? `"Niemand stellt ${CONFIG.wife} in die Ecke!"` : '"Nochmal, Schatz!"';
      wrap(q, 18).forEach((l, i) => text(g, l, 158, 62 + i * 11));
      text(g, `AUSDAUER +${this.gain}`, 158, 96, '#8fd3ff');
      text(g, 'A = weiter', 232, 110, '#c0eb75', 'center');
    }
  }
}
