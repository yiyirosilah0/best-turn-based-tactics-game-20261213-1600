// Synthesized WebAudio: sword clashes, bow shots, fire, mending chimes and a
// quiet modal drone under the battle. No audio files, everything generated.

let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startDrone();
  } catch { ctx = null; }
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export function isMuted() { return muted; }

function startDrone() {
  // Two detuned triangles on D and A through a slow filter: a war-camp hush.
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  for (const freq of [73.4, 110, 146.8]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = freq;
    osc.connect(filter); osc.start();
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
  filter.connect(gain); gain.connect(master);
  droneNodes = { gain };
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0, type = 'bandpass') {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.12); },
  move() { noise(0.12, 0.06, 500); tone(180, 0.1, 'sine', 0.05, 120); },
  sword() { noise(0.16, 0.22, 2600); tone(1400, 0.12, 'square', 0.05, 700); },
  bow() { noise(0.2, 0.14, 1800); tone(900, 0.16, 'sine', 0.08, 300); },
  magic() { tone(520, 0.3, 'sine', 0.14, 1040); tone(780, 0.34, 'triangle', 0.1, 1560, 0.05); },
  fire() { noise(0.5, 0.26, 700, 0, 'lowpass'); tone(120, 0.45, 'sawtooth', 0.1, 55); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.12, null, i * 0.09)); },
  hurt() { tone(160, 0.16, 'square', 0.12, 90); noise(0.1, 0.1, 900); },
  miss() { noise(0.18, 0.1, 3200); },
  death() { tone(220, 0.5, 'triangle', 0.16, 55); noise(0.4, 0.12, 400, 0, 'lowpass'); },
  stun() { tone(1180, 0.2, 'square', 0.08, 590); tone(1180, 0.2, 'square', 0.06, 590, 0.16); },
  teleport() { tone(300, 0.28, 'sine', 0.14, 1400); noise(0.25, 0.08, 2400); },
  turn() { tone(440, 0.12, 'triangle', 0.1); tone(587, 0.16, 'triangle', 0.1, null, 0.1); },
  enemyTurn() { tone(330, 0.14, 'triangle', 0.1); tone(262, 0.18, 'triangle', 0.1, null, 0.11); },
  victory() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.16, null, i * 0.2)); },
  click() { tone(800, 0.05, 'triangle', 0.08); },
  denied() { tone(196, 0.14, 'square', 0.07, 147); },
};
