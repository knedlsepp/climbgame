import { Chip } from './audio';
import { G, H, rect, W } from './gfx';
import { Input } from './input';
import { daysLeft, newState, State } from './state';

export interface Scene {
  /** a duel may interrupt this scene (menus only) */
  duelOk?: boolean;
  /** where the small duel badge goes in this scene (top of a 12px strip) */
  badgeY?: number;
  enter?(): void;
  update(dt: number): void;
  draw(g: G): void;
}

export class Game {
  input = new Input();
  audio = new Chip();
  state: State = newState();
  scene!: Scene;
  time = 0;
  private fade = 0;
  private next: Scene | null = null;
  /** Factory hooks, set in main.ts to avoid import cycles */
  hub!: () => Scene;
  /** global layer above every scene (duel notifications) */
  overlay: { update(dt: number): void; draw(g: G): void } | null = null;
  get fading() { return !!this.next; }
  finale!: () => Scene;
  night!: (then: () => Scene) => Scene;

  constructor(private g: G) {
    this.input.onAny = () => this.audio.unlock();
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !(e.target instanceof HTMLInputElement)) this.audio.toggleMute(); });
  }

  go(s: Scene, instant = false) {
    if (instant || !this.scene) {
      this.scene = s;
      s.enter?.();
    } else {
      this.next = s;
    }
  }

  /** Called by activity scenes when the day is done */
  finishDay() {
    this.state.day++;
    if (this.state.sent >= 4) this.go(this.finale());
    else this.go(this.night(daysLeft(this.state) <= 0 ? this.finale : this.hub));
  }

  frame(dt: number) {
    this.time += dt;
    if (this.next) {
      this.fade += dt * 5;
      if (this.fade >= 1) {
        this.scene = this.next;
        this.next = null;
        this.scene.enter?.();
      }
    } else if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - dt * 5);
    }
    if (!this.next) this.overlay?.update(dt);
    if (!this.next) this.scene.update(dt);
    this.input.endFrame();
    this.g.save();
    this.scene.draw(this.g);
    this.g.restore();
    this.g.save();
    this.overlay?.draw(this.g);
    this.g.restore();
    if (this.fade > 0) {
      this.g.globalAlpha = Math.min(1, this.fade);
      rect(this.g, 0, 0, W, H, '#000');
      this.g.globalAlpha = 1;
    }
  }
}
