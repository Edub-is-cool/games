// Little synthesized sound effects (no audio files).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('kp-sfx') === 'off';

let gestured = false;
function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { gestured = true; ac(); }, { once: true });

export function setSfx(on: boolean) { muted = !on; localStorage.setItem('kp-sfx', on ? 'on' : 'off'); }
export function sfxOn() { return !muted; }

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0) {
  if (muted || !gestured) return;
  const c = ac(), t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq = 1200) {
  if (muted || !gestured) return;
  const c = ac(), t = c.currentTime;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(master!);
  src.start(t);
}

// A big gong for when someone is out: inharmonic partials with a slow decay and a soft mallet hit.
function gong() {
  if (muted || !gestured) return;
  const c = ac(), t = c.currentTime;
  const partials = [[98, 0.5], [151, 0.35], [217, 0.28], [288, 0.2], [377, 0.14], [479, 0.08], [612, 0.05]];
  for (const [f, v] of partials) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.012, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.4); // a little pitch "bloom"
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * 0.6, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 + (600 - f) / 400);
    o.connect(g).connect(master!);
    o.start(t); o.stop(t + 4);
  }
  noise(0.06, 0.25, 500);
}

// A little trumpet fanfare (ta-ta-ta-taaa): bright sawtooth notes through a filter that opens like a brass "blat", with vibrato.
function trumpet() {
  if (muted || !gestured) return;
  const c = ac(), t0 = c.currentTime;
  const notes: [number, number, number][] = [[392, 0, 0.13], [523, 0.15, 0.13], [659, 0.3, 0.13], [784, 0.45, 0.7]]; // G4 C5 E5 G5
  for (const [f, at, dur] of notes) {
    const t = t0 + at;
    const o = c.createOscillator(), o2 = c.createOscillator(), filt = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04); // a little scoop up into the note
    o2.frequency.setValueAtTime(f, t);
    if (dur > 0.3) { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = f * 0.012; lfo.connect(lg).connect(o.frequency); lfo.start(t + 0.2); lfo.stop(t + dur + 0.05); }
    filt.type = 'lowpass'; filt.Q.value = 2;
    filt.frequency.setValueAtTime(f * 1.5, t); filt.frequency.exponentialRampToValueAtTime(f * 6, t + 0.05); filt.frequency.exponentialRampToValueAtTime(f * 3, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.025); g.gain.setValueAtTime(0.14, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    const g2 = c.createGain(); g2.gain.value = 0.35;
    o.connect(filt); o2.connect(g2).connect(filt); filt.connect(g).connect(master!);
    o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
  }
}

// Map alert: a loud two-tone alarm (ding-dong, twice) so warnings like "train coming" can't be missed.
function alert() {
  if (muted || !gestured) return;
  const c = ac(), t0 = c.currentTime;
  [[988, 0], [740, 0.16], [988, 0.32], [740, 0.48]].forEach(([f, at]) => {
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2;
    const t = t0 + at;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    const g2 = c.createGain(); g2.gain.value = 0.3;
    o.connect(g); o2.connect(g2).connect(g); g.connect(master!);
    o.start(t); o2.start(t); o.stop(t + 0.17); o2.stop(t + 0.17);
  });
}

export const sfx = {
  gong,
  alert,
  trumpet,
  // A YouTube creator's chat message: three quick rising bells and a sparkle.
  creator() { [659, 988, 1319].forEach((f, i) => setTimeout(() => { tone(f, 0.35, 'sine', 0.22); tone(f * 2, 0.2, 'triangle', 0.08); }, i * 110)); setTimeout(() => tone(2637, 0.5, 'sine', 0.06), 340); },
  horn() { tone(220, 0.9, 'sawtooth', 0.12); tone(277, 0.9, 'sawtooth', 0.1); tone(330, 0.9, 'square', 0.06); },
  chomp() { noise(0.12, 0.6, 400); tone(140, 0.18, 'sawtooth', 0.25, 0.5); setTimeout(() => { noise(0.1, 0.5, 350); tone(110, 0.2, 'sawtooth', 0.22, 0.5); }, 150); },
  punch(power = 0.7) {
    if (!Number.isFinite(power)) power = 0.7; noise(0.09, 0.5 * power, 900); tone(160 + Math.random() * 40, 0.12, 'sine', 0.35 * power, 0.5); },
  whoosh() { noise(0.12, 0.08, 2400); },
  ko() { tone(880, 0.12, 'square', 0.12); setTimeout(() => tone(660, 0.12, 'square', 0.12), 90); setTimeout(() => tone(440, 0.25, 'square', 0.12, 0.6), 180); },
  fall() { tone(700, 0.7, 'triangle', 0.15, 0.25); },
  crush() { noise(0.3, 0.7, 300); tone(80, 0.3, 'sawtooth', 0.3, 0.5); },
  beep(hi = false) { tone(hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.12); },
  click() { tone(660, 0.05, 'square', 0.06); },
  join() { tone(520, 0.08, 'square', 0.1); setTimeout(() => tone(780, 0.12, 'square', 0.1), 70); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'square', 0.12), i * 120)); },
};
