import { CONFIG } from '../config';
import { SONGS } from '../audio';
import { Game, Scene } from '../game';
import { G, LOOKS, panel, Particles, person, rect, stand, text, W, wrap } from '../gfx';
import { GRADES } from '../state';
import { board, scoreFor } from '../board';
import { lobby } from '../net';
import { Leaderboard } from './leaderboard';
import { livingRoom } from './bg';

const CONFETTI = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2', '#fff'];

export class Finale implements Scene {
  t = 0;
  fx = new Particles();
  page = 0;
  constructor(private game: Game) {}
  input: HTMLInputElement | null = null;
  enter() {
    this.game.audio.play(SONGS.birthday);
    board.load();
  }

  get success() { return this.game.state.sent >= 4; }

  update(dt: number) {
    this.t += dt;
    this.fx.update(dt, 40);
    if (Math.random() < dt * 3) this.fx.burst(30 + Math.random() * 260, 20 + Math.random() * 50, 30, CONFETTI, 60);
    if (Math.random() < dt * 20) this.fx.add({ x: Math.random() * W, y: -4, vx: (Math.random() - 0.5) * 20, vy: 20, life: 6, c: CONFETTI[Math.floor(Math.random() * 6)] });
    if (this.page === 2) { this.placeInput(); return; }
    if (this.t > 1.5 && this.game.input.hit('a')) {
      this.game.audio.sfx('select');
      if (this.page === 0 && CONFIG.message) this.page = 1;
      else this.openInput();
    }
  }

  openInput() {
    this.page = 2;
    const el = document.createElement('input');
    el.id = 'name-input';
    el.maxLength = 12;
    el.placeholder = 'Dein Name';
    el.autocomplete = 'off';
    document.body.appendChild(el);
    this.input = el;
    this.placeInput();
    el.focus();
    const submit = async () => {
      if (!this.input) return;
      const name = el.value;
      el.remove();
      this.input = null;
      this.game.audio.sfx('win');
      board.add(name, this.game.state);
      if (name.trim()) lobby.setName(name);
      this.game.go(new Leaderboard(this.game));
    };
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    el.addEventListener('blur', () => setTimeout(() => this.input && this.input.focus(), 100));
    this.submit = submit;
  }
  submit: (() => void) | null = null;

  placeInput() {
    if (!this.input) return;
    const r = (document.getElementById('screen') as HTMLCanvasElement).getBoundingClientRect();
    const k = r.width / W;
    Object.assign(this.input.style, {
      left: `${r.left + 70 * k}px`, top: `${r.top + 116 * k}px`,
      width: `${180 * k}px`, height: `${16 * k}px`, fontSize: `${8 * k}px`,
    });
    // the touch "A" button submits too
    if (this.game.input.hit('a') && this.input.value.trim()) this.submit?.();
  }

  draw(g: G) {
    const s = this.game.state;
    livingRoom(g, this.t);
    // garland + banner
    for (let x = 0; x < W; x += 12) {
      const y = 6 + Math.round(Math.sin(x / 20) * 2);
      g.fillStyle = CONFETTI[(x / 12) % 6];
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10, y); g.lineTo(x + 5, y + 8); g.fill();
    }
    // cake on a table
    const cx = 160, ty = 140;
    rect(g, cx - 30, ty, 60, 4, '#5a3a22');
    rect(g, cx - 26, ty + 4, 3, 26, '#5a3a22'); rect(g, cx + 23, ty + 4, 3, 26, '#5a3a22');
    rect(g, cx - 19, ty - 15, 38, 15, '#1a1020');
    rect(g, cx - 18, ty - 14, 36, 13, '#f8c4d4');
    rect(g, cx - 18, ty - 14, 36, 3, '#fff');
    for (let i = 0; i < 5; i++) rect(g, cx - 16 + i * 8, ty - 11, 2, 3, '#fff');
    text(g, '40', cx, ty - 10, '#e03131', 'center', 8, null);
    for (let i = 0; i < 4; i++) {
      const x = cx - 12 + i * 8;
      rect(g, x, ty - 21, 2, 7, '#74c0fc');
      rect(g, x, ty - 24 - (Math.floor(this.t * 8 + i) % 2), 2, 3, '#ffd43b');
    }
    // family jumping
    const j = (k: number) => Math.round(Math.abs(Math.sin(this.t * 5 + k)) * 6);
    const L = LOOKS;
    person(g, L.julia, { ...stand(110, 156 - j(1), L.julia, 'up'), smile: true });
    person(g, L.hero, { ...stand(212, 156 - j(0), L.hero, 'up'), smile: true });
    person(g, L.valentin, { ...stand(88, 158 - j(2), L.valentin, 'up'), smile: true });
    person(g, L.luisa, { ...stand(236, 158 - j(3), L.luisa, 'up'), smile: true });
    this.fx.draw(g);

    if (this.page === 2) {
      const sc = scoreFor(s);
      panel(g, 20, 14, W - 40, 130);
      text(g, `Du hast ${CONFIG.heroName} trainiert!`, W / 2, 22, '#ffd27d', 'center');
      sc.rows.forEach(([label, v], i) => {
        text(g, label, 40, 36 + i * 10); text(g, i === 0 ? `${v}` : `+${v}`, W - 40, 36 + i * 10, '#fff', 'right');
      });
      rect(g, 40, 76, W - 80, 1, '#fff');
      text(g, 'PUNKTE', 40, 82, '#c0eb75'); text(g, `${sc.total}`, W - 40, 82, '#c0eb75', 'right');
      text(g, 'Dein Name für die Bestenliste:', W / 2, 102, '#fff', 'center');
      text(g, 'Enter / A = eintragen', W / 2, 134, '#c0eb75', 'center');
      return;
    }
    const s0 = this.game.state;
    const best = s0.sent > 0 ? GRADES[s0.sent - 1] : '';
    const line0 = s0.sent >= 4
      ? `Die 8a ist gesendet – mit 39! Und das nach nur ${s0.day === 1 ? 'einem Tag' : `${s0.day} Tagen`}. Legendär!`
      : `${best ? `Bestes Projekt: ${best}. ` : ''}Die 8a wartet noch – aber mit 40 fängt das Bouldern erst richtig an!`;
    const lines0 = wrap(line0, 34);
    // panel grows with the text so nothing overlaps
    const statsY = 60 + lines0.length * 11 + 3;
    panel(g, 10, 18, W - 20, this.page === 0 ? statsY + 24 - 18 : 80);
    text(g, 'ALLES GUTE', W / 2, 26, '#ffd27d', 'center', 16, '#5a1d3a');
    text(g, `zum 40er, ${CONFIG.heroName}!`, W / 2, 46, '#fff', 'center');
    if (this.page === 0) {
      lines0.forEach((l, i) => text(g, l, 20, 60 + i * 11, '#e0e0ff'));
      text(g, `Kraft ${s.kraft} · Ausdauer ${s.ausdauer} · ${s.attempts} Versuche`, W / 2, statsY, '#e0e0ff', 'center');
      if (this.t > 1.5) text(g, CONFIG.message ? 'A = weiter' : 'A = in die Bestenliste', W / 2, statsY + 12, '#c0eb75', 'center');
    } else {
      wrap(CONFIG.message, 34).forEach((l, i) => text(g, l, 20, 60 + i * 11, '#fff'));
      text(g, 'A = in die Bestenliste', W / 2, 86, '#c0eb75', 'center');
    }
  }
}
