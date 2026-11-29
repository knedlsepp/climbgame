// Live lobby for the duel mode. Peers find each other through Trystero
// (WebRTC, signalling over the same public Nostr relays as the leaderboard).
// ?net=local uses a BroadcastChannel instead, so two tabs can be tested offline.

export type Msg = { t: string; [k: string]: unknown };

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.band'];
const APP = 'projekt8a-climbgame';
const ROOM = 'duel-lobby-v1';
const NAME_KEY = 'projekt8a-name';

export function storedName(): string | null {
  try { return localStorage.getItem(NAME_KEY); } catch { return null; }
}
export function storeName(n: string) {
  try { localStorage.setItem(NAME_KEY, n); } catch { /* ignore */ }
}

const PID_KEY = 'projekt8a-pid';
const REC_KEY = 'projekt8a-duels';
/** stable id of this player across sessions (peer ids change every time) */
function myPid(): string {
  try {
    let id = localStorage.getItem(PID_KEY);
    if (!id) { id = Math.random().toString(36).slice(2, 12); localStorage.setItem(PID_KEY, id); }
    return id;
  } catch { return Math.random().toString(36).slice(2, 12); }
}

export interface DuelRecord { name: string; w: number; l: number }
/** head-to-head record against each opponent, kept on this device */
export const records = {
  all(): { [pid: string]: DuelRecord } {
    try { return JSON.parse(localStorage.getItem(REC_KEY) ?? '{}'); } catch { return {}; }
  },
  get(pid: string | undefined): DuelRecord | null { return pid ? this.all()[pid] ?? null : null; },
  add(pid: string | undefined, name: string, won: boolean) {
    if (!pid) return;
    const all = this.all();
    const r = all[pid] ?? { name, w: 0, l: 0 };
    r.name = name;
    if (won) r.w++; else r.l++;
    all[pid] = r;
    try { localStorage.setItem(REC_KEY, JSON.stringify(all)); } catch { /* ignore */ }
  },
};

export class Lobby {
  pid = myPid();
  /** peerId -> stable player id */
  pids = new Map<string, string>();
  /** peerId -> display name */
  peers = new Map<string, string>();
  name = storedName() ?? `Gast ${10 + Math.floor(Math.random() * 90)}`;
  status: 'off' | 'connecting' | 'on' | 'failed' = 'off';
  onMsg: (m: Msg, from: string) => void = () => {};
  onJoin: (id: string) => void = () => {};
  onLeave: (id: string) => void = () => {};
  private sendRaw: (m: Msg, to?: string) => void = () => {};

  send(m: Msg, to?: string) { try { this.sendRaw(m, to); } catch { /* peer gone */ } }

  setName(n: string) {
    this.name = n.trim().slice(0, 12) || this.name;
    storeName(this.name);
    this.send(this.hi());
  }

  hi(): Msg { return { t: 'hi', name: this.name, pid: this.pid }; }
  /** my win/loss record against this peer */
  rec(peer: string) { return records.get(this.pids.get(peer)); }

  private got(m: Msg, from: string) {
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hi') {
      const known = this.peers.has(from);
      this.peers.set(from, String(m.name ?? 'Gast').slice(0, 12));
      if (typeof m.pid === 'string') this.pids.set(from, m.pid.slice(0, 16));
      if (!known) { this.send(this.hi(), from); this.onJoin(from); }
      return;
    }
    if (!this.peers.has(from)) return;
    this.onMsg(m, from);
  }
  private gone(id: string) {
    if (this.peers.delete(id)) { this.onLeave(id); this.pids.delete(id); }
  }

  async start() {
    if (this.status !== 'off') return;
    this.status = 'connecting';
    if (new URLSearchParams(location.search).get('net') === 'local') return this.startLocal();
    try {
      const { joinRoom } = await import('trystero');
      const room = joinRoom({ appId: APP, relayConfig: { urls: RELAYS } }, ROOM);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const act = room.makeAction<any>('msg');
      this.sendRaw = (m, to) => { act.send(m, to ? { target: to } : undefined).catch(() => {}); };
      act.onMessage((m: Msg, ctx: { peerId: string }) => this.got(m, ctx.peerId));
      room.onPeerJoin(({ peerId }) => this.sendRaw(this.hi(), peerId));
      room.onPeerLeave(({ peerId }) => this.gone(peerId));
      addEventListener('pagehide', () => { room.leave(); });
      this.status = 'on';
    } catch (err) {
      console.warn('Duell-Lobby nicht verfügbar', err);
      this.status = 'failed';
    }
  }

  private startLocal() {
    const id = Math.random().toString(36).slice(2, 10);
    const bc = new BroadcastChannel(APP);
    this.sendRaw = (m, to) => bc.postMessage({ from: id, to, m });
    bc.onmessage = (e) => {
      const { from, to, m } = e.data ?? {};
      if (from === id || (to && to !== id)) return;
      if (m?.t === 'bye!') { this.gone(from); return; }
      this.got(m, from);
    };
    addEventListener('pagehide', () => bc.postMessage({ from: id, m: { t: 'bye!' } }));
    this.status = 'on';
    this.sendRaw(this.hi());
  }
}

export const lobby = new Lobby();
