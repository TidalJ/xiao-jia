/* ------------------------------------------------------------------ */
/* Procedural ambient soundscape bed: subtle room warmth, park breeze, */
/* ocean surf, and night atmosphere with smooth crossfade.             */
/* ------------------------------------------------------------------ */

export type AmbientKind = "home" | "park" | "beach" | "town" | "night" | "rain" | "off";

interface Profile {
  freq: number;
  q: number;
  gain: number;
  lfoHz: number;
  lfoDepth: number;
}

const PROFILES: Record<Exclude<AmbientKind, "off">, Profile> = {
  home: { freq: 320, q: 0.5, gain: 0.012, lfoHz: 0.08, lfoDepth: 0.003 },
  park: { freq: 680, q: 0.7, gain: 0.022, lfoHz: 0.16, lfoDepth: 0.009 },
  beach: { freq: 440, q: 0.45, gain: 0.032, lfoHz: 0.11, lfoDepth: 0.018 },
  town: { freq: 520, q: 0.6, gain: 0.018, lfoHz: 0.12, lfoDepth: 0.006 },
  night: { freq: 260, q: 0.65, gain: 0.014, lfoHz: 0.09, lfoDepth: 0.004 },
  rain: { freq: 1150, q: 0.42, gain: 0.036, lfoHz: 0.14, lfoDepth: 0.008 },
};

function createPinkBuffer(ctx: AudioContext): AudioBuffer {
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
  }
  return buf;
}

export class AmbientBed {
  private src: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private kind: AmbientKind = "off";

  /** Starts or smoothly crossfades the ambient soundscape to `next`. */
  set(ctx: AudioContext, dest: AudioNode, next: AmbientKind): void {
    if (next === this.kind) return;
    this.kind = next;
    if (next === "off") {
      if (this.gain) this.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35);
      return;
    }
    this.ensureNodes(ctx, dest);
    const p = PROFILES[next], t = ctx.currentTime;
    this.filter!.frequency.setTargetAtTime(p.freq, t, 0.6);
    this.filter!.Q.setTargetAtTime(p.q, t, 0.6);
    this.gain!.gain.setTargetAtTime(p.gain, t, 0.6);
    this.lfo!.frequency.setTargetAtTime(p.lfoHz, t, 0.6);
    this.lfoGain!.gain.setTargetAtTime(p.lfoDepth, t, 0.6);
  }

  private ensureNodes(ctx: AudioContext, dest: AudioNode): void {
    if (this.src) return;
    const src = ctx.createBufferSource();
    src.buffer = createPinkBuffer(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(dest);
    src.start();
    lfo.start();
    this.src = src;
    this.filter = filter;
    this.gain = gain;
    this.lfo = lfo;
    this.lfoGain = lfoGain;
  }

  dispose(): void {
    try { this.src?.stop(); this.lfo?.stop(); } catch { /* already stopped */ }
    this.src?.disconnect();
    this.filter?.disconnect();
    this.gain?.disconnect();
    this.lfo?.disconnect();
    this.lfoGain?.disconnect();
    this.src = this.filter = this.gain = this.lfo = this.lfoGain = null;
    this.kind = "off";
  }
}
