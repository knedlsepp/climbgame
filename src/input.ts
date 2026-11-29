export type Key = 'left' | 'right' | 'up' | 'down' | 'a' | 'b' | 'x';

const MAP: Record<string, Key> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'a', Enter: 'a', KeyJ: 'a',
  Escape: 'b', Backspace: 'b', KeyK: 'b',
  KeyX: 'x',
};

export class Input {
  private held = new Set<Key>();
  private pressed = new Set<Key>();
  onAny: (() => void) | null = null;

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return; // typing a name
      const k = MAP[e.code];
      if (!k) return;
      e.preventDefault();
      if (!e.repeat) this.press(k);
    });
    addEventListener('keyup', (e) => {
      const k = MAP[e.code];
      if (k) this.release(k);
    });
    document.querySelectorAll<HTMLButtonElement>('#pad button').forEach((btn) => {
      const k = btn.dataset.key as Key;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.classList.add('active'); this.press(k); });
      const up = () => { btn.classList.remove('active'); this.release(k); };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
    });
    // Tap on the canvas acts as A
    document.getElementById('screen')!.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.press('a');
      setTimeout(() => this.release('a'), 80);
    });
  }

  private press(k: Key) {
    this.held.add(k);
    this.pressed.add(k);
    this.onAny?.();
  }
  private release(k: Key) { this.held.delete(k); }

  down(k: Key) { return this.held.has(k); }
  hit(k: Key) { return this.pressed.has(k); }
  anyHit() { return this.pressed.size > 0; }
  endFrame() { this.pressed.clear(); }
}
