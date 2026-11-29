// Duel mode: two people who have the game open at the same time can race
// each other on the same boulder. Only climbing, equal stats, no days/tries.
import { SONGS } from './audio';
import { Game, Scene } from './game';
import { G, H, panel, rect, text, W } from './gfx';
import { lobby, Msg, records, storedName } from './net';
import { livingRoom } from './scenes/bg';
import { Boulder, Snap } from './scenes/boulder';
import { GRADES } from './state';

const GRADE_COLOR = ['#40c057', '#fab005', '#e03131', '#343a40'];
const ANSWER_TIMEOUT = 20;
const rid = () => Math.random().toString(36).slice(2, 10);
const touch = () => matchMedia('(pointer: coarse)').matches;

interface Pending { id: string; to: string; grade: number; seed: number; back: Scene }

export class DuelManager {
  toast = '';
  toastT = 0;
  pending: Pending | null = null;

  constructor(private game: Game) {
    lobby.onJoin = (id) => this.showToast(`${lobby.peers.get(id)} ist auch da!`);
    lobby.onLeave = (id) => {
      const s = this.game.scene;
      if (s instanceof Duel && s.peer === id) s.oppLeft();
      if (s instanceof ChallengePrompt && s.from === id) this.game.go(s.back);
      if (this.pending?.to === id) this.answered(false, 'weg');
    };
    lobby.onMsg = (m, from) => this.onMsg(m, from);
  }

  start() { lobby.start(); }

  showToast(s: string) { this.toast = s; this.toastT = 6; }

  /** can an incoming challenge interrupt what I'm doing right now? */
  private free() {
    const s = this.game.scene;
    if (this.game.fading || document.activeElement instanceof HTMLInputElement) return false;
    if (s instanceof Duel) return s.phase === 'done';
    // still choosing an opponent: an incoming challenge is welcome (unless I already asked someone else)
    if (s instanceof DuelLobby) return !this.pending;
    return !!s.duelOk;
  }

  challenge(to: string, grade: number, back: Scene) {
    const p: Pending = { id: rid(), to, grade, seed: Math.floor(Math.random() * 2 ** 31), back };
    this.pending = p;
    lobby.send({ t: 'chal', id: p.id, grade: p.grade, seed: p.seed }, to);
  }

  cancel() {
    if (this.pending) lobby.send({ t: 'cancel', id: this.pending.id }, this.pending.to);
    this.pending = null;
  }

  private answered(ok: boolean, why = '') {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    if (ok) { this.startDuel(p.to, p.grade, p.seed, p.back); return; }
    const s = this.game.scene;
    const name = lobby.peers.get(p.to) ?? 'Der andere';
    const msg = why === 'busy' ? `${name} ist gerade beschäftigt.` : why === 'weg' ? `${name} ist offline gegangen.` : `${name} will gerade nicht.`;
    if (s instanceof DuelLobby || s instanceof Duel) s.info = msg;
  }

  startDuel(peer: string, grade: number, seed: number, back: Scene) {
    this.game.go(new Duel(this.game, peer, grade, seed, back));
  }

  private onMsg(m: Msg, from: string) {
    const s = this.game.scene;
    switch (m.t) {
      case 'chal': {
        const id = String(m.id), grade = Math.max(0, Math.min(3, Number(m.grade) | 0)), seed = Number(m.seed) | 0;
        // both asked each other at the same moment (e.g. rematch): the smaller id wins
        if (this.pending?.to === from) {
          if (id < this.pending.id) {
            const back = this.pending.back;
            this.pending = null;
            lobby.send({ t: 'ans', id, ok: true }, from);
            this.startDuel(from, grade, seed, back);
          }
          return;
        }
        if (!this.free()) { lobby.send({ t: 'ans', id, ok: false, busy: true }, from); return; }
        const back = s instanceof Duel || s instanceof DuelLobby ? s.back : s;
        this.game.go(new ChallengePrompt(this.game, this, from, id, grade, seed, back));
        break;
      }
      case 'ans':
        if (this.pending && this.pending.id === m.id && this.pending.to === from) this.answered(!!m.ok, m.busy ? 'busy' : '');
        break;
      case 'cancel':
        if (s instanceof ChallengePrompt && s.id === m.id) this.game.go(s.back);
        break;
      case 'st':
        if (s instanceof Duel && s.peer === from) s.opp.apply(m.s as Snap);
        break;
      case 'top':
        if (s instanceof Duel && s.peer === from) s.oppTop(Number(m.ms));
        break;
      case 'bye':
        if (s instanceof Duel && s.peer === from) s.oppLeft();
        break;
    }
  }

  update(dt: number) {
    this.toastT -= dt;
    document.body.classList.toggle('peers', lobby.peers.size > 0);
    const s = this.game.scene;
    if (this.game.input.hit('x') && s.duelOk) {
      if (lobby.peers.size > 0) this.game.go(new DuelLobby(this.game, this, s));
      else this.showToast(lobby.status === 'failed' ? 'Duell nicht verfügbar (offline)' : 'Gerade ist niemand sonst online.');
    }
  }

  draw(g: G) {
    const s = this.game.scene;
    if (s instanceof Duel || s instanceof DuelLobby || s instanceof ChallengePrompt) return;
    if (this.toastT > 0) {
      const y = Math.min(0, -14 + (6 - this.toastT) * 60, -14 + this.toastT * 60);
      rect(g, 0, y, W, 14, '#1a1020');
      rect(g, 0, y + 13, W, 1, '#ffd27d');
      const hint = s.duelOk && lobby.peers.size > 0 ? (touch() ? '  Duell-Knopf!' : '  X = Duell') : '';
      text(g, this.toast + hint, W / 2, y + 3, '#ffd27d', 'center');
    } else if (s.duelOk && lobby.peers.size > 0) {
      const label = `${touch() ? 'Duell' : 'X = Duell'} (${lobby.peers.size})`;
      const w = label.length * 8 + 6;
      rect(g, W - w - 2, H - 13, w, 12, '#1a1020');
      text(g, label, W - 5, H - 11, '#ffd27d', 'right');
    }
  }
}

/** Pick an opponent and a grade, then wait for the answer */
export class DuelLobby implements Scene {
  sel = 0;
  grade = 2;
  t = 0;
  waitT = 0;
  info = '';
  input: HTMLInputElement | null = null;
  constructor(private game: Game, private mgr: DuelManager, public back: Scene) {
    if (!storedName()) this.askName();
  }

  get ids() { return [...lobby.peers.keys()]; }
  get waiting() { return !!this.mgr.pending; }

  askName() {
    const el = document.createElement('input');
    el.id = 'name-input';
    el.maxLength = 12;
    el.placeholder = 'Dein Name';
    el.value = '';
    el.autocomplete = 'off';
    document.body.appendChild(el);
    const c = document.getElementById('screen')!.getBoundingClientRect();
    const k = c.width / W;
    Object.assign(el.style, { left: `${c.left + 70 * k}px`, top: `${c.top + 92 * k}px`, width: `${180 * k}px`, height: `${16 * k}px`, fontSize: `${8 * k}px` });
    el.focus();
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      lobby.setName(el.value || lobby.name);
      el.remove();
      this.input = null;
    });
    this.input = el;
  }

  update(dt: number) {
    this.t += dt;
    if (this.input) return;
    const inp = this.game.input;
    const n = this.ids.length;
    if (this.waiting) {
      this.waitT += dt;
      if (this.waitT > ANSWER_TIMEOUT) { this.mgr.cancel(); this.info = 'Keine Antwort.'; }
      if (inp.hit('b')) { this.mgr.cancel(); this.info = ''; }
      return;
    }
    if (n === 0) { if (inp.hit('a') || inp.hit('b')) this.game.go(this.back); return; }
    this.sel = Math.min(this.sel, n - 1);
    if (inp.hit('up')) this.sel = (this.sel + n - 1) % n;
    if (inp.hit('down')) this.sel = (this.sel + 1) % n;
    if (inp.hit('left')) { this.grade = (this.grade + 3) % 4; this.game.audio.sfx('blip'); }
    if (inp.hit('right')) { this.grade = (this.grade + 1) % 4; this.game.audio.sfx('blip'); }
    if (inp.hit('a')) {
      this.info = '';
      this.waitT = 0;
      this.mgr.challenge(this.ids[this.sel], this.grade, this.back);
      this.game.audio.sfx('select');
    }
    if (inp.hit('b')) this.game.go(this.back);
  }

  draw(g: G) {
    livingRoom(g, this.t);
    panel(g, 20, 10, W - 40, 160);
    text(g, 'DUELL', W / 2, 18, '#ffd27d', 'center', 16, '#5a1d3a');
    text(g, 'Wer ist zuerst oben?', W / 2, 38, '#fff', 'center');
    if (this.input) {
      text(g, 'Wie heißt du?', W / 2, 74, '#fff', 'center');
      text(g, 'Enter = weiter', W / 2, 120, '#c0eb75', 'center');
      return;
    }
    const ids = this.ids;
    if (ids.length === 0) {
      text(g, 'Gerade ist niemand online.', W / 2, 80, '#ff8fa3', 'center');
      text(g, 'A = zurück', W / 2, 150, '#c0eb75', 'center');
      return;
    }
    text(g, 'Gegner:', 34, 54, '#8fd3ff');
    text(g, 'Bilanz', W - 34, 54, '#8fd3ff', 'right');
    ids.slice(0, 4).forEach((id, i) => {
      const y = 66 + i * 11;
      const on = i === this.sel;
      if (on) text(g, '>', 40, y, '#ffd27d');
      text(g, lobby.peers.get(id) ?? '?', 52, y, on ? '#ffd27d' : '#fff');
      const rc = lobby.rec(id);
      if (rc) text(g, `${rc.w}:${rc.l}`, W - 34, y, '#8fd3ff', 'right');
    });
    text(g, 'Grad:', 34, 114, '#8fd3ff');
    rect(g, 82, 112, 10, 10, '#1a1020');
    rect(g, 83, 113, 8, 8, GRADE_COLOR[this.grade]);
    text(g, `< ${GRADES[this.grade]} >`, 98, 114, '#fff');
    if (this.waiting) {
      const dots = '.'.repeat(1 + (Math.floor(this.t * 3) % 3));
      text(g, `Warte auf ${lobby.peers.get(this.mgr.pending!.to) ?? '?'}${dots}`, W / 2, 132, '#ffd27d', 'center');
      text(g, 'B = abbrechen', W / 2, 150, '#c0eb75', 'center');
    } else {
      if (this.info) text(g, this.info, W / 2, 132, '#ff8fa3', 'center');
      text(g, 'A = herausfordern  B = zurück', W / 2, 150, '#c0eb75', 'center');
    }
  }
}

/** Someone challenged me */
export class ChallengePrompt implements Scene {
  t = 0;
  constructor(private game: Game, private mgr: DuelManager, public from: string, public id: string,
    private grade: number, private seed: number, public back: Scene) {}
  enter() { this.game.audio.sfx('select'); }

  update(dt: number) {
    this.t += dt;
    const inp = this.game.input;
    if (this.t > ANSWER_TIMEOUT || inp.hit('b')) {
      lobby.send({ t: 'ans', id: this.id, ok: false }, this.from);
      this.game.go(this.back);
    } else if (this.t > 0.3 && inp.hit('a')) {
      lobby.send({ t: 'ans', id: this.id, ok: true }, this.from);
      this.mgr.startDuel(this.from, this.grade, this.seed, this.back);
    }
  }

  draw(g: G) {
    this.back.draw(g);
    g.fillStyle = 'rgba(10,6,20,0.6)';
    g.fillRect(0, 0, W, H);
    panel(g, 30, 46, W - 60, 86);
    text(g, 'HERAUSFORDERUNG!', W / 2, 54, '#ffd27d', 'center');
    text(g, `${lobby.peers.get(this.from) ?? 'Jemand'} will ein Duell`, W / 2, 72, '#fff', 'center');
    rect(g, W / 2 - 34, 86, 10, 10, '#1a1020');
    rect(g, W / 2 - 33, 87, 8, 8, GRADE_COLOR[this.grade]);
    text(g, `Grad ${GRADES[this.grade]}`, W / 2 - 18, 88, '#fff');
    const rc = lobby.rec(this.from);
    if (rc) text(g, `Bilanz: ${rc.w}:${rc.l}`, W / 2, 100, '#8fd3ff', 'center');
    text(g, 'A = annehmen  B = nein', W / 2, 114, '#c0eb75', 'center');
  }
}

/** The race: my wall on the left, the opponent's on the right */
export class Duel implements Scene {
  me: Boulder;
  opp: Boulder;
  phase: 'count' | 'race' | 'done' = 'count';
  t = 0;
  raceT = 0;
  sendT = 0;
  myTime: number | null = null;
  oppTime: number | null = null;
  result: 'win' | 'lose' | 'forfeit' | null = null;
  info = '';
  gone = false;

  constructor(private game: Game, public peer: string, public grade: number, seed: number, public back: Scene) {
    this.me = new Boulder(game, null, { seed, grade, onTop: () => this.myTop() });
    this.opp = new Boulder(game, null, { seed, grade, ghost: true });
  }

  get oppName() { return lobby.peers.get(this.peer) ?? 'Gegner'; }

  enter() { this.game.audio.play(SONGS.boulder); }

  myTop() {
    this.myTime = this.raceT;
    lobby.send({ t: 'top', ms: Math.round(this.raceT * 1000) }, this.peer);
    if (!this.result) this.finish('win');
  }

  oppTop(ms: number) {
    this.oppTime = ms / 1000;
    this.opp.phase = 'top';
    if (!this.result) this.finish('lose');
  }

  oppLeft() {
    this.gone = true;
    if (!this.result) this.finish('forfeit');
    this.info = `${this.oppName} ist gegangen.`;
  }

  finish(r: 'win' | 'lose' | 'forfeit') {
    this.result = r;
    // only real races count for the head-to-head record
    if (r !== 'forfeit') records.add(lobby.pids.get(this.peer), this.oppName, r === 'win');
    this.phase = 'done';
    this.t = 0;
    this.game.audio.sfx(r === 'lose' ? 'fall' : 'win');
  }

  leave() {
    lobby.send({ t: 'bye' }, this.peer);
    this.game.go(this.back);
  }

  update(dt: number) {
    this.t += dt;
    const inp = this.game.input;
    if (this.phase !== 'done' && inp.hit('b')) { this.leave(); return; }
    if (this.phase === 'count') {
      if (this.t >= 3) { this.phase = 'race'; this.me.phase = 'climb'; this.game.audio.sfx('select'); }
    } else if (this.phase === 'race') {
      this.raceT += dt;
    }
    if (this.phase !== 'done') this.me.update(dt);
    this.opp.update(dt);
    this.sendT += dt;
    if (this.sendT > 0.066 && this.phase !== 'done') { this.sendT = 0; lobby.send({ t: 'st', s: this.me.snap() }, this.peer); }
    if (this.phase === 'done' && this.t > 0.8) {
      const mgr = duelManager;
      if (inp.hit('a') && !this.gone && !mgr?.pending) {
        this.info = '';
        mgr?.challenge(this.peer, this.grade, this.back);
      }
      if (inp.hit('b')) { mgr?.cancel(); this.leave(); }
    }
  }

  draw(g: G) {
    const half = (b: Boulder, x0: number) => {
      g.save();
      g.beginPath(); g.rect(x0, 0, W / 2, H); g.clip();
      g.translate(x0 - 85, 0);
      b.draw(g);
      g.restore();
    };
    half(this.me, 0);
    half(this.opp, W / 2);
    rect(g, W / 2 - 1, 0, 2, H, '#1a1020');

    // names + grip
    const tag = (x0: number, name: string, b: Boulder, me: boolean) => {
      panel(g, x0 + 3, 3, W / 2 - 6, 14);
      text(g, name, x0 + 8, 6, me ? '#ffd27d' : '#ff8fa3');
      const f = Math.max(0, b.grip / Math.max(1, b.maxGrip));
      const col = f > 0.5 ? '#51cf66' : f > 0.25 ? '#fcc419' : '#ff6b6b';
      rect(g, x0 + 6, H - 8, W / 2 - 12, 5, '#1a1020');
      rect(g, x0 + 7, H - 7, (W / 2 - 14) * f, 3, col);
    };
    tag(0, lobby.name, this.me, true);
    tag(W / 2, this.oppName, this.opp, false);
    const rc = lobby.rec(this.peer);
    if (rc) {
      text(g, `${rc.w}`, W / 2 - 16, 19, '#ffd27d', 'right');
      text(g, `${rc.l}`, W / 2 + 16, 19, '#ff8fa3');
    }
    rect(g, W / 2 - 12, 18, 24, 10, '#1a1020');
    rect(g, W / 2 - 11, 19, 22, 8, GRADE_COLOR[this.grade]);
    text(g, GRADES[this.grade], W / 2, 19, '#fff', 'center');
    const tt = this.myTime ?? this.raceT;
    text(g, tt.toFixed(1) + 's', W / 4, 22, '#fff', 'center');

    if (this.me.phase === 'fall') text(g, 'Runter! Nochmal!', W / 4, 120, '#ff8fa3', 'center');

    if (this.phase === 'count') {
      const n = 3 - Math.floor(this.t);
      text(g, n > 0 ? `${n}` : 'LOS!', W / 2, 70, '#ffd27d', 'center', 16, '#5a1d3a');
      if (this.t < 1.5) text(g, touch() ? 'Pfeile drücken, wie immer' : 'Pfeiltasten, wie immer', W / 2, 96, '#fff', 'center');
    }
    if (this.phase === 'done' && this.t > 0.4) {
      panel(g, 40, 50, W - 80, 80);
      const head = this.result === 'win' ? 'GEWONNEN!' : this.result === 'forfeit' ? 'GEWONNEN!' : 'VERLOREN!';
      text(g, head, W / 2, 58, this.result === 'lose' ? '#ff8fa3' : '#ffd27d', 'center', 16, '#5a1d3a');
      const line = this.result === 'win' ? `Top in ${this.myTime!.toFixed(1)}s`
        : this.result === 'lose' ? `${this.oppName}: ${this.oppTime!.toFixed(1)}s`
        : 'Kampflos.';
      text(g, line, W / 2, 80, '#fff', 'center');
      const rc2 = lobby.rec(this.peer);
      if (this.info) text(g, this.info, W / 2, 94, '#ff8fa3', 'center');
      else if (rc2) text(g, `Bilanz gegen ${this.oppName}: ${rc2.w}:${rc2.l}`, W / 2, 94, '#8fd3ff', 'center');
      const waiting = duelManager?.pending && !this.gone;
      text(g, waiting ? `Warte auf ${this.oppName}...` : this.gone ? 'B = zurück' : 'A = Revanche  B = zurück', W / 2, 112, '#c0eb75', 'center');
    }
  }
}

/** set in main.ts */
export let duelManager: DuelManager | null = null;
export function initDuel(game: Game) {
  duelManager = new DuelManager(game);
  game.overlay = duelManager;
  duelManager.start();
  return duelManager;
}
