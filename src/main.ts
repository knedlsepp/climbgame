import { Night } from './scenes/night';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/press-start-2p/latin-ext-400.css';
import { Game } from './game';
import { FONT, H, W } from './gfx';
import { Finale } from './scenes/finale';
import { Hub } from './scenes/hub';
import { Boulder } from './scenes/boulder';
import { Julia } from './scenes/julia';
import { Kids } from './scenes/kids';
import { Leaderboard } from './scenes/leaderboard';
import { board } from './board';
import { initDuel } from './duel';
import { Title } from './scenes/title';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
g.imageSmoothingEnabled = false;

function fit() {
  const wrap = document.getElementById('wrap')!;
  const s = Math.max(1, Math.min(wrap.clientWidth / W, wrap.clientHeight / H));
  // desktop: whole-number scale for crisp pixels; phones: use every pixel
  const k = s >= 2 && !matchMedia("(pointer: coarse)").matches ? Math.floor(s) : s;
  canvas.style.width = `${W * k}px`;
  canvas.style.height = `${H * k}px`;
}
addEventListener('resize', fit);
fit();

const game = new Game(g);
game.hub = () => new Hub(game);
game.finale = () => new Finale(game);
game.night = (then) => new Night(game, then);

// Phones: an edge swipe (back gesture) next to the touch pad would leave the page,
// and in a tab without history that closes the tab. Keep one spare history entry
// while playing so the gesture is swallowed instead.
let guarded = false;
const guard = () => { if (!guarded) { history.pushState({ projekt8a: 1 }, ''); guarded = true; } };
addEventListener('pointerdown', guard, true);
addEventListener('keydown', guard, true);
addEventListener('popstate', () => {
  guarded = false;
  if (!(game.scene instanceof Title || game.scene instanceof Leaderboard)) guard();
});

// Pause the music when the tab/window is hidden or closed
const pauseAudio = () => { game.audio.ctx?.suspend(); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseAudio(); else game.audio.ctx?.resume();
});
addEventListener('pagehide', pauseAudio);

// Installable app (PWA): offline cache, only on the real website
if (import.meta.env.PROD && location.protocol === 'https:' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* not critical */ });
}

// Duel mode: find other players who have the game open right now
if (!new URLSearchParams(location.search).has('scene') || new URLSearchParams(location.search).get('net') === 'local') initDuel(game);

// Fetch the leaderboard in the background right away (not in dev scene mode)
if (!new URLSearchParams(location.search).has('scene')) board.load();

document.fonts.load(`8px ${FONT}`).finally(() => {
  // Dev shortcut: ?scene=boulder|kids|julia|finale&grade=0..3
  const q = new URLSearchParams(location.search);
  const scenes: Record<string, () => import('./game').Scene> = {
    boulder: () => new Boulder(game), kids: () => new Kids(game), julia: () => new Julia(game), finale: () => new Finale(game), hub: () => new Hub(game), board: () => new Leaderboard(game),
  };
  if (q.has('scene') || q.get('net') === 'local') (window as unknown as { game: Game }).game = game;
  if (q.has('grade')) game.state.sent = Math.min(q.get('scene') === 'finale' ? 4 : 3, Number(q.get('grade')));
  if (q.has('stats')) game.state.kraft = game.state.ausdauer = Number(q.get('stats'));
  game.go((scenes[q.get('scene') ?? ''] ?? (() => new Title(game)))(), true);
  let last = performance.now();
  const loop = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    try { game.frame(dt); } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
});
