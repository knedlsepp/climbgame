import { CONFIG } from '../config';
import { SONGS } from '../audio';
import { Game, Scene } from '../game';
import { arrow, G, H, LOOKS, panel, person, rect, stand, text, W, wrap } from '../gfx';
import { newState } from '../state';
import { mountains, sky } from './bg';
import { Leaderboard } from './leaderboard';

export class Title implements Scene {
  duelOk = true;
  t = 0;
  constructor(private game: Game) {}
  enter() { this.game.audio.play(SONGS.title); }
  update(dt: number) {
    this.t += dt;
    if (this.game.input.hit('a')) {
      this.game.audio.play(SONGS.title);
      this.game.audio.sfx('select');
      this.game.state = newState();
      this.game.go(new Intro(this.game));
    }
    if (this.game.input.hit('b')) {
      this.game.audio.sfx('select');
      this.game.go(new Leaderboard(this.game));
    }
  }
  draw(g: G) {
    sky(g, this.t);
    mountains(g);
    // boulder
    g.fillStyle = '#1a1020';
    g.beginPath(); g.moveTo(96, 181); g.lineTo(118, 128); g.lineTo(158, 118); g.lineTo(206, 132); g.lineTo(226, 181); g.fill();
    g.fillStyle = '#7a6a5a';
    g.beginPath(); g.moveTo(99, 181); g.lineTo(120, 130); g.lineTo(158, 120); g.lineTo(204, 134); g.lineTo(223, 181); g.fill();
    g.fillStyle = '#968676';
    g.beginPath(); g.moveTo(120, 130); g.lineTo(158, 120); g.lineTo(150, 150); g.lineTo(112, 160); g.fill();
    rect(g, 0, 172, W, 8, '#2e4a2e');
    // hero celebrating on top
    const bob = Math.round(Math.abs(Math.sin(this.t * 4)) * 2);
    person(g, LOOKS.hero, { ...stand(158, 120, LOOKS.hero, 'up', bob), smile: true });
    // logo
    const y = 18 + Math.round(Math.sin(this.t * 2) * 2);
    text(g, 'PROJEKT', W / 2, y, '#ffd27d', 'center', 16, '#5a1d3a');
    text(g, '8a', W / 2, y + 20, '#ff4d6d', 'center', 24, '#5a1d3a');
    text(g, 'Countdown zum 40er', W / 2, y + 50, '#fff', 'center');
    if (Math.floor(this.t * 2) % 2 === 0) text(g, 'Drücke A / Leertaste', W / 2, 160, '#fff', 'center');
    text(g, 'M = Ton aus', W - 4, 4, '#cdb', 'right', 8, null);
    text(g, 'B = Bestenliste', W / 2, 172, '#ffd27d', 'center');
  }
}

const pages = () => [
  `${CONFIG.heroName} wird bald 40.`,
  `Sein großer Traum: eine 8a bouldern – und zwar noch als 39-Jähriger!`,
  `Dafür bleiben ihm nur noch ${CONFIG.days} Tage.`,
  `Zum Glück hat er die besten Trainingspartner der Welt: ${CONFIG.kid1}, ${CONFIG.kid2} und ${CONFIG.wife}.`,
  `Und du bist sein Trainer! Plane jeden Tag: Training macht stark, aber nur in der Halle kommt er der 8a näher.`,
  `Schafft er sie rechtzeitig, kommst du in die Trainer-Bestenliste. Los geht's!`,
];

export class Intro implements Scene {
  duelOk = true;
  badgeY = 84;
  i = 0;
  done = false;
  chars = 0;
  t = 0;
  constructor(private game: Game) {}
  update(dt: number) {
    this.t += dt;
    this.chars += dt * 40;
    if (this.done) return;
    const page = pages()[this.i];
    if (this.game.input.hit('b')) { this.done = true; this.game.go(this.game.hub()); return; }
    if (this.game.input.hit('a')) {
      if (this.chars < page.length) this.chars = page.length;
      else if (this.i + 1 >= pages().length) { this.done = true; this.game.go(this.game.hub()); }
      else { this.i++; this.chars = 0; this.game.audio.sfx('blip'); }
    }
  }
  draw(g: G) {
    sky(g, this.t);
    mountains(g);
    rect(g, 0, 150, W, 30, '#2e4a2e');
    const L = LOOKS;
    const bob = (k: number) => Math.round(Math.abs(Math.sin(this.t * 3 + k)) * 1.5);
    person(g, L.julia, stand(130, 156, L.julia, 'wave', bob(0)));
    person(g, L.hero, stand(155, 156, L.hero, 'down'));
    person(g, L.valentin, stand(176, 156, L.valentin, 'up', bob(1)));
    person(g, L.luisa, stand(192, 156, L.luisa, 'wave', bob(2)));
    panel(g, 12, 10, W - 24, 70);
    const page = pages()[this.i];
    // wrap the whole page first, then reveal it letter by letter (no jumping line breaks)
    let left = Math.floor(this.chars);
    wrap(page, 34).forEach((l, k) => {
      if (left <= 0) return;
      text(g, l.slice(0, left), 22, 20 + k * 12);
      left -= l.length + 1;
    });
    if (this.chars >= page.length && Math.floor(this.t * 3) % 2) arrow(g, W - 24, 72, 'down', '#ffd27d');
    text(g, 'B = überspringen', W - 4, H - 12, '#fff', 'right');
  }
}
