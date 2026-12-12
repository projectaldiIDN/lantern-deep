// Tiny WebAudio synth for Lantern Deep: no audio files, every sound is
// a few oscillators shaped to feel like stone, brass and flame.

let context = null;
let enabled = true;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone({ freq, endFreq, type = "sine", seconds = 0.15, gain = 0.08, delay = 0 }) {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function setSoundEnabled(value) {
  enabled = value;
  if (enabled) ensureContext();
}

export function isSoundEnabled() {
  return enabled;
}

// Soft stone footstep, pitch wandering a little so corridors feel walked.
export function playStep() {
  tone({ freq: 120 + Math.random() * 40, endFreq: 70, type: "triangle", seconds: 0.09, gain: 0.045 });
}

// A dull knock when the lantern-bearer walks into a wall.
export function playBump() {
  tone({ freq: 82, endFreq: 55, type: "sine", seconds: 0.16, gain: 0.1 });
}

// Brass key: two bright partials, like a small bell in a big cave.
export function playKey() {
  tone({ freq: 1568, type: "sine", seconds: 0.35, gain: 0.07 });
  tone({ freq: 2093, type: "sine", seconds: 0.45, gain: 0.05, delay: 0.07 });
}

// Oil flask: a warm glug that rises as the flame recovers.
export function playOil() {
  tone({ freq: 240, endFreq: 520, type: "sine", seconds: 0.28, gain: 0.07 });
  tone({ freq: 720, endFreq: 960, type: "triangle", seconds: 0.2, gain: 0.035, delay: 0.1 });
}

// The locked dawn door refuses, low and final.
export function playLocked() {
  tone({ freq: 196, type: "square", seconds: 0.14, gain: 0.035 });
  tone({ freq: 147, type: "square", seconds: 0.22, gain: 0.035, delay: 0.13 });
}

// Dawn: a small major arpeggio as the door opens onto morning.
export function playDawn() {
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone({ freq, type: "triangle", seconds: 0.55, gain: 0.07, delay: i * 0.11 });
  });
}

// The flame gutters out.
export function playDark() {
  tone({ freq: 392, endFreq: 98, type: "sawtooth", seconds: 0.9, gain: 0.045 });
}
