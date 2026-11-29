import { Game, Scene } from '../game';
import { bands, G, H, panel, rect, text, W } from '../gfx';
import { daysLeft } from '../state';

/** Short "a day passes" interlude between a training and the next day. */
export class Night implements Scene {
  t = 0;
  done = false;
  stars = Array.from({ length: 40 }, () => [Math.random() * W, Math.random() * 110, Math.random() * 6]);
  constructor(private game: Game, private then: () => Scene) {}
  enter() { this.game.audio.stop(); this.game.audio.sfx('night'); }

  update(dt: number) {
    this.t += dt;
    if (!this.done && ((this.t > 0.8 && this.game.input.hit('a')) || this.t > 3.6)) {
      this.done = true;
      this.game.go(this.then());
    }
  }

  draw(g: G) {
    const t = this.t;
    bands(g, 0, 0, W, H, '#0b0820', '#2b1d4d', 10);
    for (const [x, y, p] of this.stars) {
      if (Math.sin(t * 3 + p) > -0.3) rect(g, Math.round(x), Math.round(y), 1, 1, '#fff');
    }
    // moon
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(262, 34, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#16102e'; g.beginPath(); g.arc(256, 30, 12, 0, Math.PI * 2); g.fill();

    const s = this.game.state;
    const left = daysLeft(s);
    const flip = Math.min(1, Math.max(0, (t - 0.9) / 0.35));
    const shown = flip < 0.5 ? left + 1 : left;

    // tear-off calendar
    const cx = W / 2, cy = 30, cw = 80, ch = 74;
    rect(g, cx - cw / 2 + 3, cy + 3, cw, ch, '#0006');
    rect(g, cx - cw / 2, cy, cw, ch, '#f4f0e8');
    rect(g, cx - cw / 2, cy, cw, 16, '#c92a2a');
    text(g, shown <= 0 ? 'HEUTE' : 'NOCH', cx, cy + 5, '#fff', 'center');
    const sq = Math.abs(Math.cos(flip * Math.PI)); // page squash while flipping
    g.save();
    g.translate(cx, cy + 44); g.scale(1, Math.max(0.05, sq));
    text(g, shown <= 0 ? '40' : String(shown), 0, -14, '#1a1020', 'center', 24, null);
    g.restore();
    text(g, shown <= 0 ? 'JAHRE!' : shown === 1 ? 'TAG' : 'TAGE', cx, cy + 62, '#6b4fa0', 'center');
    // falling old page
    if (flip > 0.5 && t < 2.2) {
      const k = (t - 1.07) * 1.6;
      g.save(); g.globalAlpha = Math.max(0, 1 - k);
      g.translate(cx + k * 30, cy + 40 + k * k * 60); g.rotate(k * 0.8);
      rect(g, -cw / 2, -24, cw, 48, '#e6dfd2');
      g.restore();
    }

    if (t > 1.3) {
      panel(g, 40, 118, 240, 40);
      text(g, 'Ein Tag ist vergangen.', W / 2, 126, '#ffd27d', 'center');
      const sub = left <= 0 ? 'Heute ist der 40er!' : left === 1 ? 'Morgen ist der 40er!' : `Noch ${left} Tage bis zum 40er`;
      text(g, sub, W / 2, 142, '#fff', 'center');
    }
  }
}
