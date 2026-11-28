// Peer-to-peer leaderboard. Every browser keeps its own list in localStorage
// and swaps it with whoever else has the game open at the same time
// (WebRTC via Trystero, signalling over public Nostr relays).
// There is no server, so nothing stops a determined cheater: it's for fun.
import type { State } from './state';

export interface Entry { id: string; name: string; score: number; days: number; attempts: number; ts: number }

const KEY = 'projekt8a-board-v1';
const MAX = 50;

function load(): Entry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter(valid) : [];
  } catch { return []; }
}

function valid(e: unknown): e is Entry {
  const x = e as Entry;
  return !!x && typeof x.id === 'string' && x.id.length <= 40 && typeof x.name === 'string'
    && typeof x.score === 'number' && Number.isFinite(x.score) && x.score >= 0 && x.score <= 5000
    && typeof x.days === 'number' && typeof x.attempts === 'number' && typeof x.ts === 'number';
}

/** Score for a finished run: earlier send and fewer attempts are better */
export function scoreFor(s: State) {
  const daysLeft = s.maxDays - s.day;
  const base = 1000;
  const time = daysLeft * 150;
  const tries = Math.max(0, 400 - s.attempts * 20);
  return { base, time, tries, total: base + time + tries };
}

class Board {
  entries: Entry[] = load();
  peers = 0;
  status: 'offline' | 'connecting' | 'online' = 'offline';
  private send: ((data: Entry[]) => Promise<void>) | null = null;
  private started = false;

  get top() { return [...this.entries].sort((a, b) => b.score - a.score || a.ts - b.ts); }

  merge(list: unknown) {
    if (!Array.isArray(list)) return;
    const byId = new Map(this.entries.map((e) => [e.id, e]));
    for (const e of list.slice(0, MAX)) if (valid(e)) byId.set(e.id, { ...e, name: e.name.slice(0, 12) });
    this.entries = [...byId.values()].sort((a, b) => b.score - a.score).slice(0, MAX);
    try { localStorage.setItem(KEY, JSON.stringify(this.entries)); } catch { /* private mode */ }
  }

  add(name: string, s: State): Entry {
    const e: Entry = {
      id: Math.random().toString(36).slice(2) + Date.now().toString(36),
      name: name.trim().slice(0, 12) || 'Anonym',
      score: scoreFor(s).total, days: s.day, attempts: s.attempts, ts: Date.now(),
    };
    this.merge([e]);
    this.send?.(this.entries).catch(() => {});
    return e;
  }

  /** Connect lazily (only when someone looks at the leaderboard) */
  async connect() {
    if (this.started) return;
    this.started = true;
    this.status = 'connecting';
    try {
      const { joinRoom } = await import('trystero');
      const room = joinRoom({ appId: 'knedlsepp/climbgame' }, 'leaderboard-v1');
      const [send, onMessage] = (() => {
        const a = room.makeAction<Entry[]>('board');
        return [a.send.bind(a), a.onMessage.bind(a)] as const;
      })();
      this.send = (d) => send(d);
      onMessage((data) => this.merge(data));
      room.onPeerJoin(({ peerId }) => {
        this.peers = Object.keys(room.getPeers()).length;
        this.status = 'online';
        send(this.entries, { target: peerId }).catch(() => {});
      });
      room.onPeerLeave(() => { this.peers = Object.keys(room.getPeers()).length; });
      this.status = 'online';
    } catch (err) {
      console.warn('Leaderboard offline', err);
      this.status = 'offline';
    }
  }
}

export const board = new Board();
