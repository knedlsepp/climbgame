import { CONFIG } from '../config';
import { SONGS } from '../audio';
import { Game, Scene } from '../game';
import { arrow, bar, G, LOOKS, panel, person, stand, text, W } from '../gfx';
import { daysLeft, GRADES } from '../state';
import { livingRoom } from './bg';
import { Boulder } from './boulder';
import { Julia } from './julia';
import { Kids } from './kids';

export class Hub implements Scene {
  duelOk = true;
  badgeY = 28;
  t = 0;
  sel = 0;
  constructor(private game: Game) {}
  enter() { this.game.audio.play(SONGS.title); }

  get options() {
    const s = this.game.state;
    return [
      { label: `Boulderhalle: ${GRADES[s.sent]}`, hint: '5 Versuche pro Tag, mehrere Grade!', go: () => new Boulder(this.game) },
      { label: 'Kinder-Kettlebells', hint: 'Training: +Kraft = Züge billiger', go: () => new Kids(this.game) },
      { label: `${CONFIG.wife}-Hebefigur`, hint: 'Training: +Ausdauer = mehr Grip', go: () => new Julia(this.game) },
    ];
  }

  update(dt: number) {
    this.t += dt;
    const inp = this.game.input;
    const n = this.options.length;
    if (inp.hit('up')) { this.sel = (this.sel + n - 1) % n; this.game.audio.sfx('blip'); }
    if (inp.hit('down')) { this.sel = (this.sel + 1) % n; this.game.audio.sfx('blip'); }
    if (inp.hit('a')) {
      this.game.audio.sfx('select');
      this.game.go(this.options[this.sel].go());
    }
  }

  draw(g: G) {
    const s = this.game.state;
    livingRoom(g, this.t);
    const L = LOOKS;
    const bob = (k: number) => Math.round(Math.abs(Math.sin(this.t * 2.5 + k)) * 1.2);
    person(g, L.julia, { ...stand(222, 146, L.julia, 'down', bob(0)), blink: Math.sin(this.t * 1.3) > 0.97 });
    person(g, L.hero, { ...stand(246, 146, L.hero, this.sel === 0 ? 'up' : 'out', 0), smile: true });
    person(g, L.valentin, stand(268, 146, L.valentin, 'wave', bob(1)));
    person(g, L.luisa, stand(284, 146, L.luisa, 'down', bob(2)));

    // header
    panel(g, 6, 4, W - 12, 22);
    const left = daysLeft(s);
    text(g, left === 1 ? 'Morgen ist der 40er!' : `Nur noch ${left} Tage bis zum 40er`, W / 2, 11, '#ffd27d', 'center');

    // stats
    panel(g, 6, 30, 150, 52);
    text(g, 'KRAFT', 14, 38, '#ff8fa3');
    bar(g, 82, 37, 66, 9, s.kraft, 99, '#ff4d6d');
    text(g, 'AUSDAUER', 14, 52, '#8fd3ff');
    bar(g, 82, 51, 66, 9, s.ausdauer, 99, '#4dabf7');
    text(g, 'PROJEKT', 14, 66, '#c0eb75');
    GRADES.forEach((gr, i) => {
      const x = 80 + i * 18;
      const c = i < s.sent ? '#51cf66' : i === s.sent ? '#ffd27d' : '#777';
      text(g, gr, x, 66, c);
    });

    // menu
    panel(g, 6, 88, 196, 58);
    text(g, 'Training für die Halle:', 14, 109, '#9d8fd0');
    this.options.forEach((o, i) => {
      const y = [94, 121, 133][i];
      if (i === this.sel) arrow(g, i ? 21 : 17, y + 3, 'right', '#ffd27d');
      text(g, o.label, i ? 30 : 26, y, i === this.sel ? '#ffd27d' : '#fff');
    });
    panel(g, 6, 150, W - 12, 24);
    text(g, this.options[this.sel].hint, 14, 158, '#e0e0ff');
  }
}
