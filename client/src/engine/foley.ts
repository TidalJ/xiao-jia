/* ------------------------------------------------------------------ */
/* Tactile Foley SFX Library: replaces raw electronic beeps with warm  */
/* acoustic micro-sounds (woodblock tap, slipper footstep, wooden door */
/* latch, ceramic clink, water pour, and cozy harp celebration chime). */
/* ------------------------------------------------------------------ */

function filteredNoise(
  ac: AudioContext,
  dest: AudioNode,
  dur: number,
  freq: number,
  q: number,
  gain: number,
  at = 0,
): void {
  const t0 = ac.currentTime + at;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const flt = ac.createBiquadFilter();
  flt.type = "bandpass";
  flt.frequency.value = freq;
  flt.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt).connect(g).connect(dest);
  src.start(t0);
}

function softPluck(
  ac: AudioContext,
  dest: AudioNode,
  freq: number,
  dur: number,
  gain: number,
  at = 0,
  slideTo?: number,
): void {
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

/** Warm wooden pop when tapping furniture or placing a decor item. */
export function foleyTapWood(ac: AudioContext, dest: AudioNode): void {
  softPluck(ac, dest, 540, 0.09, 0.09, 0, 390);
  filteredNoise(ac, dest, 0.035, 1600, 2.2, 0.035);
}

/** Soft indoor slipper or outdoor grass footstep. */
export function foleyFootstep(ac: AudioContext, dest: AudioNode, outdoor = false): void {
  const freq = outdoor ? 950 + Math.random() * 250 : 420 + Math.random() * 140;
  filteredNoise(ac, dest, outdoor ? 0.065 : 0.05, freq, 1.3, outdoor ? 0.025 : 0.02);
}

/** Gentle wooden door latch click & soft swing whoosh. */
export function foleyDoorLatch(ac: AudioContext, dest: AudioNode): void {
  softPluck(ac, dest, 310, 0.045, 0.05, 0, 210);
  filteredNoise(ac, dest, 0.04, 2400, 3.0, 0.04, 0.015);
  filteredNoise(ac, dest, 0.14, 520, 0.8, 0.018, 0.05);
}

/** Warm ceramic cup clink when drinking tea or coffee. */
export function foleyCeramicClink(ac: AudioContext, dest: AudioNode): void {
  softPluck(ac, dest, 1860, 0.16, 0.045, 0);
  softPluck(ac, dest, 2790, 0.11, 0.022, 0.005);
}

/** Sparkling cozy harp arpeggio for milestones, buying a house/car, or placing decor. */
export function foleyCelebrateChime(ac: AudioContext, dest: AudioNode): void {
  const notes = [523.3, 659.3, 784, 1046.5];
  notes.forEach((f, i) => softPluck(ac, dest, f, 0.36, 0.055, i * 0.065));
}
