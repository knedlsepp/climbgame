// Trainer leaderboard stored as Nostr events on public relays.
// No server of our own: each finished run is signed with a throwaway key and
// published; everyone reads all entries back. Anyone could forge an entry and
// relays may drop old data, so this is just for fun.
import { GRADES, type State } from './state';

export interface Entry { id: string; name: string; score: number; days: number; attempts: number; ts: number; grade?: string }

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.band'];
const TAG = 'projekt8a-climbgame-v1';
const KIND = 30078; // application-specific data
const LOCAL = 'projekt8a-board-v1';
const HIDE_TAG = TAG + '-hide';
/** Public key of the admin who may hide entries (secret key stays with Josef) */
const ADMIN_PUBKEY = 'ff3d257e331667158d31091fea60fb4212a69cb4ad49876c3ecc050c212761c6';
const ADMIN_STORE = 'projekt8a-admin';

/** Score: a sent 8a always beats any run without it (max 7c run = 849 < 1000) */
export function scoreFor(s: State) {
  const rows: [string, number][] = [];
  if (s.sent >= 4) {
    rows.push(['8a gesendet', 1000]);
    rows.push([`${s.maxDays - s.day} Tage übrig`, (s.maxDays - s.day) * 150]);
    rows.push([`${s.attempts} Versuche`, Math.max(0, 400 - s.attempts * 20)]);
    rows.push([`Grip übrig ${s.gripLeft ?? 0}%`, s.gripLeft ?? 0]);
  } else {
    rows.push([s.sent > 0 ? `Bestes Projekt ${GRADES[s.sent - 1]}` : 'Kein Projekt', s.sent * 250]);
    rows.push(['Kraft + Ausdauer', Math.round((s.kraft + s.ausdauer) / 2)]);
  }
  return { rows, total: rows.reduce((a, r) => a + r[1], 0) };
}

export const gradeFor = (s: State) => (s.sent > 0 ? GRADES[s.sent - 1] : '–');

function valid(x: Partial<Entry>): x is Entry {
  return typeof x.name === 'string' && typeof x.score === 'number' && Number.isFinite(x.score)
    && x.score >= 0 && x.score <= 5000 && typeof x.days === 'number' && typeof x.attempts === 'number';
}

class Board {
  private byId = new Map<string, Entry>();
  status: 'idle' | 'loading' | 'ready' | 'offline' = 'idle';
  mine: string | null = null;
  private loaded = false;
  private hidden = new Set<string>();
  private adminKey: Uint8Array | null = null;

  get isAdmin() { return !!this.adminKey; }

  /** ?admin=nsec1... (or a remembered key) unlocks hiding entries */
  async initAdmin() {
    const fromUrl = new URLSearchParams(location.search).get('admin');
    let raw = fromUrl;
    try { raw = raw ?? localStorage.getItem(ADMIN_STORE); } catch { /* ignore */ }
    if (!raw) return;
    try {
      const { decode } = await import('nostr-tools/nip19');
      const { getPublicKey } = await import('nostr-tools/pure');
      const d = decode(raw.trim());
      if (d.type !== 'nsec') return;
      if (getPublicKey(d.data) !== ADMIN_PUBKEY) return;
      this.adminKey = d.data;
      try { localStorage.setItem(ADMIN_STORE, raw.trim()); } catch { /* ignore */ }
      if (fromUrl) history.replaceState(null, '', location.pathname); // keep the key out of the address bar
    } catch { /* invalid key */ }
  }

  async hide(id: string) {
    if (!this.adminKey) return;
    this.hidden.add(id);
    if (id.startsWith('local-') || new URLSearchParams(location.search).has('scene')) return;
    try {
      const { finalizeEvent } = await import('nostr-tools/pure');
      const { SimplePool } = await import('nostr-tools/pool');
      const ev = finalizeEvent({
        kind: KIND, created_at: Math.floor(Date.now() / 1000),
        tags: [['d', `${HIDE_TAG}:${id}`], ['t', HIDE_TAG], ['e', id]], content: '',
      }, this.adminKey);
      await Promise.any(new SimplePool().publish(RELAYS, ev));
    } catch (err) { console.warn('Ausblenden fehlgeschlagen', err); }
  }

  constructor() {
    try {
      for (const e of JSON.parse(localStorage.getItem(LOCAL) ?? '[]')) if (valid(e)) this.byId.set(e.id, e);
    } catch { /* ignore */ }
  }

  get top() { return [...this.byId.values()].filter((e) => !this.hidden.has(e.id)).sort((a, b) => b.score - a.score || a.ts - b.ts); }

  private saveLocal(e: Entry) {
    try {
      const list = JSON.parse(localStorage.getItem(LOCAL) ?? '[]');
      list.push(e);
      localStorage.setItem(LOCAL, JSON.stringify(list.slice(-20)));
    } catch { /* ignore */ }
  }

  async load() {
    if (this.loaded) return;
    this.loaded = true;
    this.status = 'loading';
    try {
      const { SimplePool } = await import('nostr-tools/pool');
      const pool = new SimplePool();
      // Stream results: entries show up as soon as the first relay answers
      await new Promise<void>((done) => {
        let open = 2;
        const fin = () => { if (--open === 0) done(); };
        pool.subscribeManyEose(RELAYS, { kinds: [KIND], authors: [ADMIN_PUBKEY], '#t': [HIDE_TAG], limit: 500 }, {
          maxWait: 6000,
          onevent: (h) => { for (const t of h.tags) if (t[0] === 'e' && t[1]) this.hidden.add(t[1]); },
          onclose: fin,
        });
        pool.subscribeManyEose(RELAYS, { kinds: [KIND], '#t': [TAG], limit: 500 }, {
          maxWait: 6000,
          onevent: (ev) => {
            try {
              const c = JSON.parse(ev.content);
              const e = { ...c, id: ev.id, ts: ev.created_at * 1000, name: String(c.name).slice(0, 12), grade: [...GRADES, '–'].includes(c.grade) ? c.grade : undefined };
              if (valid(e)) { this.byId.set(ev.id, e); this.status = 'ready'; }
            } catch { /* skip junk */ }
          },
          onclose: fin,
        });
      });
      this.status = 'ready';
    } catch (err) {
      console.warn('Bestenliste offline', err);
      this.status = 'offline';
    }
  }

  async add(name: string, s: State) {
    const content = { name: name.trim().slice(0, 12) || 'Anonym', score: scoreFor(s).total, days: s.day, attempts: s.attempts, grade: gradeFor(s) };
    const tmpId = 'local-' + Date.now();
    const local: Entry = { ...content, id: tmpId, ts: Date.now() };
    this.byId.set(tmpId, local);
    this.mine = tmpId;
    try {
      const { generateSecretKey, finalizeEvent } = await import('nostr-tools/pure');
      const { SimplePool } = await import('nostr-tools/pool');
      const ev = finalizeEvent({
        kind: KIND,
        created_at: Math.floor(Date.now() / 1000),
        tags: [['d', `${TAG}:${tmpId}`], ['t', TAG]],
        content: JSON.stringify(content),
      }, generateSecretKey());
      this.byId.delete(tmpId);
      const e = { ...local, id: ev.id };
      this.byId.set(ev.id, e);
      this.mine = ev.id;
      this.saveLocal(e);
      // dev/test runs (?scene=...) never publish to the real relays
      if (new URLSearchParams(location.search).has('scene')) return;
      await Promise.any(new SimplePool().publish(RELAYS, ev));
    } catch (err) {
      console.warn('Eintrag nicht veröffentlicht', err);
      this.saveLocal(local);
    }
  }
}

export const board = new Board();
