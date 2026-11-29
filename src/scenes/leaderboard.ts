import { board } from '../board';
import { Game, Scene } from '../game';
import { arrow, G, panel, text, W } from '../gfx';
import { livingRoom } from './bg';
import { Title } from './title';

const ROWS = 9;

/** Trainer leaderboard, reachable from the title screen and after the finale */
export class Leaderboard implements Scene {
  duelOk = true;
  badgeY = 0;
  t = 0;
  sel = 0;
  constructor(private game: Game) {}

  enter() {
    board.initAdmin().then(() => board.load());
  }

  update(dt: number) {
    this.t += dt;
    const inp = this.game.input;
    const n = board.top.length;
    if (inp.hit('down')) this.sel = Math.min(n - 1, this.sel + 1);
    if (inp.hit('up')) this.sel = Math.max(0, this.sel - 1);
    if (board.isAdmin && inp.hit('left') && n > 0) {
      board.hide(board.top[this.sel].id);
      this.sel = Math.max(0, Math.min(this.sel, n - 2));
      this.game.audio.sfx('wrong');
    } else if (inp.hit('a') || inp.hit('b')) {
      this.game.audio.sfx('select');
      this.game.go(new Title(this.game));
    }
  }

  draw(g: G) {
    livingRoom(g, this.t);
    panel(g, 16, 8, W - 32, 164);
    text(g, 'TRAINER-BESTENLISTE', W / 2, 16, '#ffd27d', 'center');
    const all = board.top;
    const start = Math.max(0, Math.min(this.sel - 4, all.length - ROWS));
    all.slice(start, start + ROWS).forEach((e, k) => {
      const i = start + k;
      const y = 32 + k * 12;
      const me = e.id === board.mine;
      const c = me ? '#ffd27d' : i === 0 ? '#c0eb75' : '#fff';
      if (i === this.sel && all.length > ROWS || (board.isAdmin && i === this.sel)) arrow(g, 26, y + 3, 'right', '#ffd27d');
      text(g, `${i + 1}.`, 56, y, c, 'right');
      text(g, e.name, 62, y, c);
      text(g, e.grade ?? (e.score >= 1000 ? '8a' : ''), 214, y, c, 'center');
      text(g, `${e.score}`, W - 28, y, c, 'right');
    });
    const st = board.status === 'loading' || board.status === 'idle' ? 'Lade Bestenliste...'
      : board.status === 'offline' ? 'Offline: nur eigene Einträge'
      : all.length === 0 ? 'Noch keine Einträge' : all.length === 1 ? '1 Eintrag' : `${all.length} Einträge`;
    text(g, board.isAdmin ? 'ADMIN: ← = ausblenden'.replace('←', '<') : st, W / 2, 142, board.isAdmin ? '#ff8fa3' : '#8fd3ff', 'center');
    text(g, 'A = zurück zum Titel', W / 2, 156, '#c0eb75', 'center');
  }
}
