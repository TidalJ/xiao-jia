/* ------------------------------------------------------------------ */
/* Cozy Felt-Piano & Warm Rhodes Procedural Music Engine:              */
/* Plays gentle Animal Crossing / Ghibli-inspired chord progressions   */
/* with an in-memory stereo warm room reverb whenever no external      */
/* Google Flow Music MP3 is registered for the active mood.            */
/* ------------------------------------------------------------------ */

import type { AmbientKind } from "./ambient";

interface MoodScore {
  bpm: number;
  chords: readonly (readonly number[])[];
  melody: readonly (number | null)[];
  warmthHz: number;
  wave: OscillatorType;
}

const SCORES: Record<Exclude<AmbientKind, "off">, MoodScore> = {
  home: {
    bpm: 84,
    chords: [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]],
    melody: [523.3, null, 659.3, 587.3, 523.3, null, 440, 493.9, 523.3, 659.3, null, 784, 659.3, null, 587.3, null],
    warmthHz: 1750,
    wave: "triangle",
  },
  night: {
    bpm: 66,
    chords: [[196, 246.9, 293.7, 370], [164.8, 196, 246.9, 293.7], [146.8, 196, 220, 293.7], [174.6, 220, 261.6, 329.6]],
    melody: [392, null, null, 493.9, 440, null, 392, null, 329.6, null, 392, null, 293.7, null, null, null],
    warmthHz: 1050,
    wave: "sine",
  },
  rain: {
    bpm: 72,
    chords: [[220, 261.6, 329.6, 392, 493.9], [174.6, 220, 261.6, 329.6], [146.8, 174.6, 220, 261.6], [164.8, 196, 246.9, 293.7]],
    melody: [440, null, 523.3, null, 493.9, 440, null, 392, 329.6, null, 392, 440, null, null, 329.6, null],
    warmthHz: 1200,
    wave: "sine",
  },
  park: {
    bpm: 96,
    chords: [[293.7, 370, 440, 554.4], [246.9, 293.7, 370, 440], [196, 246.9, 293.7, 370], [220, 277.2, 329.6, 440]],
    melody: [587.3, 659.3, 740, null, 880, null, 740, 659.3, 587.3, null, 493.9, 587.3, 659.3, null, 554.4, null],
    warmthHz: 2100,
    wave: "triangle",
  },
  beach: {
    bpm: 90,
    chords: [[261.6, 329.6, 392, 440], [293.7, 349.2, 440, 523.3], [196, 246.9, 329.6, 392], [261.6, 329.6, 392, 493.9]],
    melody: [659.3, null, 587.3, 523.3, null, 440, 523.3, null, 587.3, 659.3, null, 523.3, 440, null, 392, null],
    warmthHz: 1900,
    wave: "triangle",
  },
  town: {
    bpm: 100,
    chords: [[261.6, 329.6, 392, 493.9], [293.7, 349.2, 440, 523.3], [329.6, 392, 493.9, 587.3], [196, 246.9, 293.7, 392]],
    melody: [523.3, 587.3, 659.3, null, 784, 659.3, null, 587.3, 523.3, null, 440, 523.3, 587.3, null, 493.9, null],
    warmthHz: 2000,
    wave: "triangle",
  },
};

function makeReverbImpulse(ac: AudioContext): AudioBuffer {
  const len = Math.floor(ac.sampleRate * 1.4);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const decay = Math.pow(1 - i / len, 2.6);
      data[i] = (Math.random() * 2 - 1) * decay * 0.25;
    }
  }
  return buf;
}

function playFeltNote(
  ac: AudioContext,
  dest: AudioNode,
  freq: number,
  dur: number,
  gainPeak: number,
  wave: OscillatorType,
  at: number,
): void {
  const osc = ac.createOscillator();
  const overtone = ac.createOscillator();
  const env = ac.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, at);
  overtone.type = "sine";
  overtone.frequency.setValueAtTime(freq * 2, at);
  const ovGain = ac.createGain();
  ovGain.gain.value = 0.14;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(gainPeak, at + 0.035);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env);
  overtone.connect(ovGain).connect(env);
  env.connect(dest);
  osc.start(at);
  overtone.start(at);
  osc.stop(at + dur + 0.06);
  overtone.stop(at + dur + 0.06);
}

export class CozyMusicEngine {
  private timer = 0;
  private step = 0;
  private mood: AmbientKind = "off";
  private bus: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private ac: AudioContext | null = null;

  private ensureBus(ac: AudioContext, dest: AudioNode): GainNode {
    if (this.bus && this.ac === ac) return this.bus;
    this.ac = ac;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1600;
    const bus = ac.createGain();
    bus.gain.value = 0.32;
    const wet = ac.createGain();
    wet.gain.value = 0.38;
    const verb = ac.createConvolver();
    verb.buffer = makeReverbImpulse(ac);
    filter.connect(bus).connect(dest);
    filter.connect(verb).connect(wet).connect(dest);
    this.filter = filter;
    this.bus = bus;
    return filter;
  }

  set(ac: AudioContext, dest: AudioNode, kind: AmbientKind): void {
    if (kind === this.mood) return;
    this.mood = kind;
    if (this.timer) { window.clearInterval(this.timer); this.timer = 0; }
    if (kind === "off") return;
    const score = SCORES[kind];
    const target = this.ensureBus(ac, dest);
    this.filter?.frequency.setTargetAtTime(score.warmthHz, ac.currentTime, 0.4);
    this.step = 0;
    const beatMs = Math.round((60 / score.bpm) * 500);
    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (ac.state !== "running") return;
      const now = ac.currentTime + 0.02;
      if (this.step % 4 === 0) {
        const chord = score.chords[(this.step / 4) % score.chords.length]!;
        chord.forEach((f, idx) => playFeltNote(ac, target, f, beatMs * 0.0042, 0.022, score.wave, now + idx * 0.028));
      }
      const note = score.melody[this.step % score.melody.length];
      if (note) playFeltNote(ac, target, note, beatMs * 0.0024, 0.032, "sine", now);
      this.step = (this.step + 1) % 64;
    };
    tick();
    this.timer = window.setInterval(tick, beatMs);
  }

  stop(): void {
    if (this.timer) { window.clearInterval(this.timer); this.timer = 0; }
    this.mood = "off";
  }
}
