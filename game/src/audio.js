// Tiny WebAudio bleeps — no audio files, mutable from the HUD.
let audioContext = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!audioContext) {
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (Factory) audioContext = new Factory();
  }
  if (audioContext?.state === 'suspended') audioContext.resume();
  return audioContext;
}

function tone(frequency, duration, type = 'sine', volume = 0.08, delay = 0) {
  if (muted) return;
  // Browsers block audio before a user gesture; stay silent until then.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export const playSelect = () => tone(660, 0.07, 'triangle', 0.05);
export const playMove = () => tone(330, 0.09, 'triangle', 0.04);
export const playHit = () => { tone(160, 0.14, 'square', 0.06); tone(90, 0.18, 'sawtooth', 0.05, 0.02); };
export const playCrit = () => { tone(880, 0.12, 'square', 0.07); tone(1320, 0.2, 'square', 0.06, 0.08); };
export const playMiss = () => tone(240, 0.12, 'sine', 0.05);
export const playShoot = () => { tone(980, 0.16, 'sine', 0.035); tone(620, 0.2, 'sine', 0.03, 0.05); };
export const playDeath = () => { tone(220, 0.3, 'triangle', 0.06); tone(147, 0.42, 'triangle', 0.06, 0.14); };
export const playHeal = () => { tone(523, 0.14, 'sine', 0.06); tone(784, 0.2, 'sine', 0.06, 0.1); };
export const playLevelUp = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.09));
export const playBanner = () => { tone(392, 0.18, 'triangle', 0.07); tone(587, 0.26, 'triangle', 0.07, 0.12); };
export const playVictory = () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, i * 0.13));
