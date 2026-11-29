// Tiny chiptune engine on WebAudio. All melodies are original compositions
// (except "Happy Birthday", which is in the public domain).

type Wave = 'square' | 'triangle' | 'sawtooth' | 'drums';
interface Track { wave: Wave; vol: number; notes: [string, number][] }
export interface Song { bpm: number; tracks: Track[]; loop?: boolean }

const SEMI: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
function freq(n: string) {
  const m = /^([A-G]#?)(\d)$/.exec(n);
  if (!m) return 0;
  const midi = SEMI[m[1]] + (parseInt(m[2]) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** "C5/2 E5/1 r/1" -> notes; duration in eighth notes */
function seq(s: string): [string, number][] {
  return s.trim().split(/\s+/).filter((t) => t !== '|').map((t) => {
    const [n, d] = t.split('/');
    return [n, d ? parseFloat(d) : 1];
  });
}
const rep = (s: string, n: number) => Array(n).fill(s).join(' ');

export class Chip {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private song: Song | null = null;
  private timer = 0;
  private cursors: { i: number; t: number }[] = [];
  songStart = 0;
  muted = false;

  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.18;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, len);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (this.song) this.play(this.song);
  }

  get now() { return this.ctx ? this.ctx.currentTime : performance.now() / 1000; }

  private off = 0;
  private offOk = false;
  /** Audio-clock time of the sound reaching the speaker right now.
   *  Smooth (performance.now based) but continuously re-anchored to the audio
   *  clock, so it can never drift away from the music over a whole song. */
  get heardNow() {
    const c = this.ctx;
    const perf = performance.now() / 1000;
    if (!c) return perf;
    const raw = c.currentTime - (c.outputLatency || c.baseLatency || 0);
    const err = raw - (perf + this.off);
    if (!this.offOk || Math.abs(err) > 0.08 || c.state !== 'running') { this.off = raw - perf; this.offOk = true; }
    else this.off += err * 0.05;
    return perf + this.off;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.18;
  }

  play(song: Song) {
    // same looping song already running (e.g. next grade in the gym): just keep playing
    if (this.song === song && song.loop !== false && this.timer) return;
    this.stop();
    this.song = song;
    if (!this.ctx) return;
    const start = this.ctx.currentTime + 0.08;
    this.songStart = start;
    this.cursors = song.tracks.map(() => ({ i: 0, t: start }));
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = 0;
    this.song = null;
  }

  private schedule() {
    const s = this.song;
    if (!s || !this.ctx) return;
    const eighth = 60 / s.bpm / 2;
    const horizon = this.ctx.currentTime + 0.12;
    s.tracks.forEach((tr, k) => {
      const c = this.cursors[k];
      while (c.t < horizon) {
        if (c.i >= tr.notes.length) {
          if (s.loop === false) return;
          c.i = 0;
        }
        const [n, d] = tr.notes[c.i++];
        const dur = d * eighth;
        if (n !== 'r') {
          if (tr.wave === 'drums') this.drum(n, c.t, tr.vol);
          else this.tone(freq(n), c.t, dur * 0.9, tr.wave, tr.vol);
        }
        c.t += dur;
      }
    });
  }

  tone(f: number, t: number, dur: number, wave: OscillatorType, vol: number, slideTo?: number) {
    if (!this.ctx || !f) return;
    const o = this.ctx.createOscillator();
    const gn = this.ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(vol, t + 0.005);
    gn.gain.setValueAtTime(vol, t + Math.max(0.01, dur - 0.03));
    gn.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(gn).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private drum(n: string, t: number, vol: number) {
    if (!this.ctx) return;
    if (n === 'k') { this.tone(150, t, 0.12, 'sine', vol * 2.2, 40); return; }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const gn = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = n === 'h' ? 'highpass' : 'bandpass';
    f.frequency.value = n === 'h' ? 7000 : 1800;
    const len = n === 'h' ? 0.04 : 0.14;
    gn.gain.setValueAtTime(vol, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(f).connect(gn).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.01);
  }

  sfx(name: 'blip' | 'grab' | 'wrong' | 'fall' | 'win' | 'giggle' | 'heart' | 'select' | 'jump' | 'pop' | 'night') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const T = (f: number, dt: number, d: number, w: OscillatorType = 'square', v = 0.25, s?: number) => this.tone(f, t + dt, d, w, v, s);
    switch (name) {
      case 'blip': T(880, 0, 0.05); break;
      case 'select': T(660, 0, 0.05); T(990, 0.05, 0.08); break;
      case 'grab': T(520, 0, 0.04, 'square', 0.2); T(780, 0.03, 0.05, 'square', 0.2); break;
      case 'wrong': T(110, 0, 0.18, 'sawtooth', 0.3); break;
      case 'fall': T(700, 0, 0.6, 'square', 0.25, 80); break;
      case 'jump': T(300, 0, 0.18, 'square', 0.25, 900); break;
      case 'night': [784, 659, 523, 392].forEach((f, i) => T(f, i * 0.22, 0.3, 'triangle', 0.3)); break;
      case 'pop': this.drum('s', t, 0.3); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => T(f, i * 0.08, 0.1)); break;
      case 'giggle': [1200, 1500, 1250, 1600, 1300].forEach((f, i) => T(f, i * 0.05, 0.04, 'triangle', 0.3)); break;
      case 'heart': T(1047, 0, 0.06, 'triangle', 0.3); T(1319, 0.06, 0.1, 'triangle', 0.3); break;
    }
  }
}

// ------------------------------------------------------------------ songs

export const SONGS: Record<string, Song> = {
  // Upbeat menu theme in C major
  title: {
    bpm: 132,
    tracks: [
      { wave: 'square', vol: 0.12, notes: seq(`
        C5/2 E5/2 G5/2 C6/2 | B5/3 A5/1 G5/4 | A5/2 F5/2 A5/2 C6/2 | G5/6 r/2
        E5/2 G5/2 C6/2 E6/2 | D6/3 C6/1 B5/2 A5/2 | G5/2 A5/2 B5/2 D6/2 | C6/6 r/2`) },
      { wave: 'triangle', vol: 0.28, notes: seq(`
        ${rep('C3/2 G3/2', 2)} ${rep('G2/2 D3/2', 2)} ${rep('F2/2 C3/2', 2)} ${rep('G2/2 D3/2', 2)}
        ${rep('C3/2 G3/2', 2)} ${rep('D3/2 A3/2', 2)} ${rep('G2/2 D3/2', 2)} ${rep('C3/2 G3/2', 2)}`) },
      { wave: 'drums', vol: 0.18, notes: seq(rep('k/2 h/2 s/2 h/2', 8)) },
    ],
  },
  // Driving A-minor climbing theme
  boulder: {
    bpm: 150,
    tracks: [
      { wave: 'square', vol: 0.11, notes: seq(`
        A4/1 C5/1 E5/1 A5/1 G5/2 E5/2 | F5/1 E5/1 D5/1 C5/1 D5/2 E5/2 | A4/1 C5/1 E5/1 A5/1 B5/2 C6/2 | B5/2 G5/2 E5/4
        F5/1 A5/1 C6/1 A5/1 F5/2 A5/2 | G5/1 B5/1 D6/1 B5/1 G5/2 B5/2 | C6/2 B5/2 A5/2 G5/2 | E5/2 G#5/2 A5/4`) },
      { wave: 'triangle', vol: 0.3, notes: seq(`
        ${rep('A2/1 A3/1', 4)} ${rep('F2/1 F3/1', 4)} ${rep('A2/1 A3/1', 4)} ${rep('E2/1 E3/1', 4)}
        ${rep('F2/1 F3/1', 4)} ${rep('G2/1 G3/1', 4)} ${rep('A2/1 A3/1', 4)} ${rep('E2/1 E3/1', 4)}`) },
      { wave: 'drums', vol: 0.2, notes: seq(rep('k/1 h/1 s/1 h/1 k/1 k/1 s/1 h/1', 8)) },
    ],
  },
  // Bouncy kettlebell rhythm track, 110 bpm, 4 bars count-in + 12 bars
  kids: {
    bpm: 110,
    loop: false,
    tracks: [
      { wave: 'square', vol: 0.1, notes: seq(`
        r/8 r/8
        G4/2 C5/2 E5/2 C5/2 | G4/2 C5/2 E5/2 G5/2 | F5/2 E5/2 D5/2 C5/2 | D5/6 r/2
        A4/2 D5/2 F5/2 D5/2 | B4/2 D5/2 G5/2 F5/2 | E5/2 D5/2 C5/2 D5/2 | E5/6 r/2
        G5/1 A5/1 G5/2 E5/2 C5/2 | F5/1 G5/1 F5/2 D5/2 B4/2 | C5/2 E5/2 G5/2 B5/2 | C6/6 r/2 r/8`) },
      { wave: 'triangle', vol: 0.3, notes: seq(`
        C3/2 r/2 C3/2 r/2 C3/2 r/2 C3/2 r/2
        ${rep('C3/2 G3/2', 4)} ${rep('F2/2 C3/2', 2)} ${rep('G2/2 D3/2', 2)}
        ${rep('D3/2 A3/2', 2)} ${rep('G2/2 D3/2', 2)} ${rep('C3/2 G3/2', 2)} ${rep('C3/2 G3/2', 2)}
        ${rep('C3/2 G3/2', 2)} ${rep('G2/2 D3/2', 2)} ${rep('A2/2 E3/2', 2)} C3/8 r/8`) },
      { wave: 'drums', vol: 0.2, notes: seq(`${rep('h/2', 4)} ${rep('s/2', 4)} ${rep('k/2 h/2 s/2 h/2', 12)} r/8`) },
    ],
  },
  // Slow, dreamy dance theme in F major (original)
  julia: {
    bpm: 96,
    tracks: [
      { wave: 'triangle', vol: 0.3, notes: seq(`
        A5/3 G5/1 F5/2 C5/2 | D5/3 E5/1 F5/4 | G5/3 F5/1 E5/2 C5/2 | E5/2 D5/2 C5/4
        A5/3 G5/1 F5/2 A5/2 | C6/3 A#5/1 A5/2 G5/2 | F5/2 G5/2 A5/2 E5/2 | F5/8`) },
      { wave: 'square', vol: 0.06, notes: seq(`
        ${rep('F3/1 A3/1 C4/1 A3/1', 2)} ${rep('D3/1 F3/1 A3/1 F3/1', 2)} ${rep('C3/1 E3/1 G3/1 E3/1', 2)} ${rep('C3/1 E3/1 G3/1 C4/1', 2)}
        ${rep('F3/1 A3/1 C4/1 A3/1', 2)} ${rep('A#2/1 D3/1 F3/1 D3/1', 2)} ${rep('C3/1 E3/1 G3/1 E3/1', 2)} ${rep('F3/1 A3/1 C4/1 A3/1', 2)}`) },
      { wave: 'drums', vol: 0.1, notes: seq(rep('k/2 h/1 h/1 s/2 h/2', 8)) },
    ],
  },
  // Happy Birthday (public domain) as a chip fanfare, 3/4
  birthday: {
    bpm: 140,
    tracks: [
      { wave: 'square', vol: 0.13, notes: seq(`
        G4/1.5 G4/0.5 A4/2 G4/2 C5/2 B4/4
        G4/1.5 G4/0.5 A4/2 G4/2 D5/2 C5/4
        G4/1.5 G4/0.5 G5/2 E5/2 C5/2 B4/2 A4/2
        F5/1.5 F5/0.5 E5/2 C5/2 D5/2 C5/4 r/2`) },
      { wave: 'triangle', vol: 0.3, notes: seq(`
        r/2 C3/2 E3/2 G3/2 G2/2 B2/2 D3/2 G2/2 B2/2 D3/2 C3/2 E3/2 G3/2
        C3/2 E3/2 G3/2 F2/2 A2/2 C3/2 C3/2 G2/2 B2/2 C3/6`) },
      { wave: 'drums', vol: 0.16, notes: seq('r/2 ' + rep('k/2 h/2 h/2', 8)) },
    ],
  },
};
