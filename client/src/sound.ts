/* Sound for the home: WeChat rings and voices, TV music/effects/dialogue,
   and the couple's own reactions. Everything is synthesised in the browser
   (WebAudio + speechSynthesis) because 小鼠 asked for 合成语音或音效 and
   the lines change with the channel, episode and contact. Audio only ever
   starts from a tap, so browsers allow it; subtitles always stay on. */

import libieMeow1 from "./assets/libie-meow1.mp3";
import libieMeow2 from "./assets/libie-meow2.mp3";
import libieMeow3 from "./assets/libie-meow3.mp3";
import { AmbientBed, type AmbientKind } from "./engine/ambient";
import { BgmPlayer } from "./engine/bgmPlayer";
import { CozyMusicEngine } from "./engine/cozyMusic";
import { foleyCelebrateChime, foleyCeramicClink, foleyDoorLatch, foleyFootstep, foleyTapWood } from "./engine/foley";

const ambientBed = new AmbientBed();
const bgm = new BgmPlayer();
const cozyMusic = new CozyMusicEngine();

let ctx: AudioContext | null = null;
/** Voice + cat sounds are off unless turned on (visible toggle in the
    home); subtitles and bubbles always show. */
export const soundOn = (): boolean => {
  try { return localStorage.getItem("home-sound") === "on"; } catch { return false; }
};
export const setSoundOn = (on: boolean): void => {
  try { localStorage.setItem("home-sound", on ? "on" : "off"); } catch { /* ignore */ }
  if (!on) stopSpeech();
};
let lastMeowAt = 0;
let lastSpokeAt = 0;
let master: GainNode | null = null;

export function unlockAudio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.95;
      // A very gentle compressor keeps overlapping sounds from clipping;
      // it must not pump libie's little voice up into something big.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 24;
      comp.ratio.value = 3;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function audioReady(): boolean {
  return ctx !== null && ctx.state === "running";
}

function tone(
  freq: number, dur: number, opts: {
    type?: OscillatorType; gain?: number; at?: number; slideTo?: number; dest?: AudioNode;
  } = {},
): void {
  const ac = unlockAudio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.at ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.slideTo), t0 + dur);
  const peak = opts.gain ?? 0.12;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.03, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(opts.dest ?? master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur: number, opts: { gain?: number; at?: number; freq?: number; q?: number; dest?: AudioNode } = {}): void {
  const ac = unlockAudio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.at ?? 0);
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = opts.freq ?? 1200;
  filter.Q.value = opts.q ?? 0.8;
  const g = ac.createGain();
  g.gain.setValueAtTime(opts.gain ?? 0.05, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(opts.dest ?? master);
  src.start(t0);
}

/* ---------------- the baby at night ---------------- */

/** A soft baby cry: a few gentle wah-wahs with breath between them,
    moderate volume, never shrill or frightening. `softer` fades it
    down as the baby is comforted back to sleep. */
export function playBabyCry(volume = 0.5, softer = false): void {
  if (!soundOn()) return;
  const v = Math.max(0, Math.min(1, volume)) * (softer ? 0.55 : 1);
  if (v <= 0.01) return;
  unlockAudio();
  const wahs = softer ? 2 : 3;
  for (let i = 0; i < wahs; i++) {
    const at = i * 0.85;
    // fundamental sweeping down like a little voice, plus a quiet harmonic
    tone(620 - i * 25, 0.62, { type: "triangle", gain: 0.11 * v, at, slideTo: 430 - i * 18 });
    tone(1240 - i * 50, 0.5, { type: "sine", gain: 0.035 * v, at: at + 0.04, slideTo: 880 - i * 36 });
    noiseBurst(0.18, { gain: 0.018 * v, freq: 1400, at: at + 0.62 }); // the breath between wahs
  }
}

/** Settling sounds: a sleepy coo and a tiny sigh as the baby drops off. */
export function playBabyCoo(volume = 0.45): void {
  if (!soundOn()) return;
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0.01) return;
  unlockAudio();
  tone(540, 0.35, { type: "sine", gain: 0.07 * v, slideTo: 660 });
  tone(660, 0.4, { type: "sine", gain: 0.055 * v, at: 0.42, slideTo: 520 });
  noiseBurst(0.3, { gain: 0.014 * v, freq: 900, at: 0.9 });
}

/* ---------------- pregnancy symptoms ---------------- */

/** Morning sickness, kept gentle: two soft retches with breath between,
    moderate volume, never graphic or frightening. */
export function playMorningSickness(volume = 0.5): void {
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0.01) return;
  unlockAudio();
  for (let i = 0; i < 2; i++) {
    const at = i * 1.1;
    tone(340, 0.32, { type: "sawtooth", gain: 0.028 * v, at, slideTo: 190 });
    tone(520, 0.26, { type: "triangle", gain: 0.05 * v, at: at + 0.05, slideTo: 300 });
    noiseBurst(0.34, { gain: 0.03 * v, freq: 750, q: 0.6, at: at + 0.18 });
  }
  noiseBurst(0.5, { gain: 0.016 * v, freq: 1000, at: 2.3 }); // a shaky breath after
}

/** A sleepy yawn: a slow breathy fall, then a little sigh. */
export function playYawn(volume = 0.45): void {
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0.01) return;
  unlockAudio();
  tone(480, 0.9, { type: "sine", gain: 0.045 * v, slideTo: 300 });
  noiseBurst(0.85, { gain: 0.02 * v, freq: 850, q: 0.5 });
  tone(380, 0.4, { type: "sine", gain: 0.03 * v, at: 1.0, slideTo: 280 });
}

/* ---------------- garden hens & driving ---------------- */

/** Hens clucking in the garden: short soft bok-bok bursts, gentle. */
export function playCluck(volume = 0.4): void {
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0.01) return;
  unlockAudio();
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const at = i * (0.22 + Math.random() * 0.12);
    tone(880 + Math.random() * 220, 0.09, { type: "triangle", gain: 0.05 * v, at, slideTo: 520 });
    noiseBurst(0.05, { gain: 0.016 * v, freq: 2100, at });
  }
}

/** A car starting and pulling away, or an e-bike's soft whirr; a short
    friendly horn toot at the end. Moderate volume. */
export function playDrive(kind: "car" | "ev" | "ebike" | "bus", volume = 0.45): void {
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0.01) return;
  unlockAudio();
  if (kind === "car" || kind === "bus") {
    tone(82, 0.5, { type: "sawtooth", gain: 0.045 * v, slideTo: 128 });
    tone(128, 1.5, { type: "sawtooth", gain: 0.04 * v, at: 0.45, slideTo: 196 });
    noiseBurst(1.6, { gain: 0.02 * v, freq: 520, q: 0.5, at: 0.5 });
  } else {
    tone(420, 1.4, { type: "sine", gain: 0.035 * v, slideTo: 760 });
    noiseBurst(1.3, { gain: 0.012 * v, freq: 1500, q: 0.6, at: 0.2 });
  }
  tone(392, 0.16, { type: "triangle", gain: 0.05 * v, at: 2.05 });
  tone(494, 0.2, { type: "triangle", gain: 0.05 * v, at: 2.28 });
}

/* ---------------- speech ---------------- */

export type Emotion = "happy" | "cry" | "scared" | "angry" | "affection" | "calm" | "excited";

/** How each feeling bends the voice: pitch, speed and loudness. */
const EMOTION_PROSODY: Record<Emotion, { pitch: number; rate: number; volume: number }> = {
  happy: { pitch: 1.14, rate: 1.1, volume: 1 },
  cry: { pitch: 0.92, rate: 0.78, volume: 0.8 },
  scared: { pitch: 1.28, rate: 1.22, volume: 0.85 },
  angry: { pitch: 0.82, rate: 1.12, volume: 1 },
  affection: { pitch: 1.18, rate: 0.86, volume: 0.85 },
  calm: { pitch: 1, rate: 0.96, volume: 0.9 },
  excited: { pitch: 1.2, rate: 1.18, volume: 1 },
};

function pickVoice(female: boolean): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis?.getVoices() ?? [];
    const zh = voices.filter((v) => /^zh/i.test(v.lang));
    if (!zh.length) return null;
    const byName = (pattern: RegExp) => zh.find((v) => pattern.test(v.name));
    // 普通話 with the right gender: 小團/男演員 male, 小鼠/女演員 female.
    return (female
      ? byName(/xiaoxiao|tingting|ting-ting|mei|female|woman|女/i)
      : byName(/yunyang|kangkang|yunxi|male|man|男/i))
      ?? zh.find((v) => /zh[-_]CN/i.test(v.lang))
      ?? zh[0]
      ?? null;
  } catch {
    return null;
  }
}

/** Speak one Mandarin line. Pitch picks the person (male below 1, female
    above), emotion bends the tone: happy, crying, scared, angry, affectionate. */
export function speak(
  text: string,
  opts: { pitch?: number; rate?: number; volume?: number; emotion?: Emotion } = {},
): void {
  if (!soundOn()) return;
  if (Date.now() - lastSpokeAt < 2500) return; // never chatter back-to-back
  lastSpokeAt = Date.now();
  const clean = text.replace(/[（(][^）)]*[）)]/g, "").trim();
  if (!clean) return;
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel(); // voices never talk over each other
    const prosody = EMOTION_PROSODY[opts.emotion ?? "calm"];
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = "zh-CN";
    const basePitch = opts.pitch ?? 1.05;
    const voice = pickVoice(basePitch >= 1);
    if (voice) utter.voice = voice;
    utter.pitch = basePitch < 1 ? Math.max(0.4, Math.min(0.9, basePitch * prosody.pitch)) : Math.max(1.1, Math.min(2, basePitch * prosody.pitch));
    utter.rate = Math.max(0.5, Math.min(1.8, (opts.rate ?? 1.0) * prosody.rate));
    utter.volume = Math.max(0, Math.min(1, (opts.volume ?? 0.9) * prosody.volume));
    synth.speak(utter);
  } catch {
    /* subtitles carry the line */
  }
}

export function stopSpeech(): void {
  try { window.speechSynthesis?.cancel(); } catch { /* nothing speaking */ }
}

/* ---------------- phone ---------------- */

/** The other phone ringing: bright two-tone bell + vibration, until stopped. */
export function startRingtone(): () => void {
  unlockAudio();
  let stopped = false;
  const ring = () => {
    if (stopped) return;
    for (let i = 0; i < 3; i++) {
      tone(1046, 0.16, { type: "triangle", gain: 0.16, at: i * 0.22 });
      tone(784, 0.16, { type: "triangle", gain: 0.13, at: i * 0.22 + 0.1 });
    }
    try { navigator.vibrate?.([180, 90, 180]); } catch { /* no vibrator */ }
  };
  ring();
  const timer = setInterval(ring, 1600);
  return () => {
    stopped = true;
    clearInterval(timer);
    try { navigator.vibrate?.(0); } catch { /* no vibrator */ }
  };
}

export function playAnswerBeep(): void {
  tone(880, 0.12, { type: "sine", gain: 0.14 });
  tone(1174, 0.18, { type: "sine", gain: 0.14, at: 0.12 });
}

export function playHangupBeep(): void {
  stopSpeech();
  tone(660, 0.14, { type: "sine", gain: 0.12 });
  tone(440, 0.22, { type: "sine", gain: 0.12, at: 0.14 });
}

export function playSendWhoosh(): void {
  noiseBurst(0.22, { gain: 0.06, freq: 1800, q: 1.4 });
  tone(720, 0.14, { type: "sine", gain: 0.08, slideTo: 1080 });
}

export function playVoiceStart(): void {
  tone(988, 0.09, { type: "sine", gain: 0.1 });
}

/* ---------------- the couple reacting ---------------- */

export type ReactionSound = "laugh" | "cry" | "scared" | "love" | "moved" | "excited" | "smile";

/** One burst of the couple's own sound, synced with the face/body reaction.
    The scared sound is a short cute 「啊！」, never a horror scream. */
export function playReaction(kind: ReactionSound, volume = 0.8): void {
  const v = Math.max(0, Math.min(1, volume));
  if (v <= 0.01) return;
  unlockAudio();
  if (kind === "laugh") {
    // two voices: 小鼠 higher and quicker, 小團 lower, overlapping ha-ha-has
    for (let i = 0; i < 5; i++) {
      tone(760 - i * 36, 0.13, { type: "triangle", gain: 0.13 * v, at: i * 0.16, slideTo: 560 - i * 30 });
      tone(520 - i * 24, 0.14, { type: "triangle", gain: 0.11 * v, at: i * 0.16 + 0.07, slideTo: 400 - i * 20 });
    }
  } else if (kind === "cry" || kind === "moved") {
    for (let i = 0; i < 3; i++) {
      tone(620, 0.28, { type: "sine", gain: 0.07 * v, at: i * 0.42, slideTo: 430 });
      noiseBurst(0.12, { gain: 0.025 * v, freq: 900, at: i * 0.42 + 0.3 });
    }
  } else if (kind === "scared") {
    // short, cute, moderate: 「啊！」 from 小鼠, a soft gasp from 小團
    tone(880, 0.2, { type: "triangle", gain: 0.14 * v, slideTo: 1240 });
    tone(1320, 0.14, { type: "sine", gain: 0.06 * v, at: 0.02, slideTo: 990 });
    noiseBurst(0.16, { gain: 0.03 * v, freq: 2400, at: 0.22 });
  } else if (kind === "love") {
    // heartbeat, twice, plus a soft happy sigh
    for (const at of [0, 0.85]) {
      tone(72, 0.16, { type: "sine", gain: 0.3 * v, at });
      tone(64, 0.13, { type: "sine", gain: 0.22 * v, at: at + 0.22 });
    }
    tone(660, 0.4, { type: "sine", gain: 0.05 * v, at: 0.1, slideTo: 520 });
  } else if (kind === "excited") {
    for (let i = 0; i < 4; i++) tone(660 + i * 110, 0.16, { type: "triangle", gain: 0.1 * v, at: i * 0.13 });
    noiseBurst(0.5, { gain: 0.04 * v, freq: 2600, at: 0.1 });
  } else {
    tone(784, 0.16, { type: "sine", gain: 0.06 * v });
    tone(988, 0.2, { type: "sine", gain: 0.06 * v, at: 0.14 });
  }
}

/* ---------------- TV ---------------- */

export interface TvAudioHandle {
  setVolume: (volume: number) => void;
  stop: () => void;
}

interface TvProfile {
  /** Melody scale (Hz), played as a gentle loop. */
  notes: readonly number[];
  tempoMs: number;
  wave: OscillatorType;
  bass: number;
  /** Extra effect flavour. */
  fx: "none" | "horror" | "rain" | "crowd" | "sizzle" | "sea" | "cartoon" | "stage" | "news" | "wind";
  /** Dialogue lines spoken in turn (also the subtitles). */
  lines: readonly string[];
  pitch: number;
}

const P = (notes: readonly number[], tempoMs: number, wave: OscillatorType, bass: number, fx: TvProfile["fx"], pitch = 1.05): Omit<TvProfile, "lines"> =>
  ({ notes, tempoMs, wave, bass, fx, pitch });

/** One sound world per channel, in TV_CHANNELS order. */
const TV_PROFILES: readonly Omit<TvProfile, "lines">[] = [
  P([523, 587, 659, 784, 659, 587], 420, "triangle", 262, "stage"),            // 酷播
  P([196, 185, 175, 165, 175, 147], 900, "sine", 65, "horror", 0.85),          // 恐怖劇
  P([440, 415, 392, 349, 392, 330], 760, "sine", 110, "rain", 0.95),           // 虐心劇
  P([659, 784, 880, 784, 659, 587], 520, "sine", 220, "none", 1.15),           // 言情劇
  P([784, 880, 988, 1175, 988, 880], 340, "triangle", 262, "stage", 1.25),      // 偶像劇
  P([392, 440, 523, 587, 523, 440], 640, "triangle", 147, "wind", 0.95),        // 古代劇
  P([523, 659, 587, 784, 659, 523], 460, "triangle", 196, "none"),              // 現代劇
  P([349, 440, 523, 440, 392, 330], 800, "sine", 87, "wind", 0.9),              // 電影台
  P([587, 659, 784, 659, 587, 523], 500, "sine", 175, "sea", 1.1),              // 旅遊台
  P([440, 523, 587, 523, 440, 392], 620, "sine", 131, "wind"),                  // 生活台
  P([392, 392, 440, 392, 349, 330], 560, "square", 98, "news", 0.95),           // 新聞台
  P([659, 784, 659, 880, 784, 659], 320, "triangle", 220, "crowd", 1.2),        // 綜藝台
  P([784, 988, 1175, 988, 880, 784], 300, "square", 262, "cartoon", 1.35),      // 動畫台
  P([523, 659, 784, 1046, 784, 659], 560, "sine", 131, "none", 1.1),            // 音樂台
  P([440, 554, 659, 880, 659, 554], 360, "triangle", 110, "crowd", 1.0),        // 體育台
  P([262, 330, 392, 330, 294, 262], 880, "sine", 65, "sea", 0.85),              // 紀錄片
  P([523, 587, 659, 587, 523, 440], 440, "triangle", 175, "sizzle", 1.1),       // 美食台
  P([587, 659, 587, 523, 587, 440], 600, "sine", 147, "rain", 1.05),            // 天氣台
];

/**
 * Start one channel's music, effects and spoken dialogue. Changing channel
 * stops the old world and starts the new one, with a burst of static between.
 */
export function startTvAudio(channel: number, lines: readonly string[], volume: number): TvAudioHandle {
  const ac = unlockAudio();
  const profile = TV_PROFILES[channel] ?? TV_PROFILES[0]!;
  let vol = Math.max(0, Math.min(1, volume));
  let stopped = false;
  const timers: ReturnType<typeof setInterval>[] = [];
  let step = 0;
  let lineAt = 0;

  // channel-change static
  noiseBurst(0.18, { gain: 0.05 * Math.max(vol, 0.2), freq: 3000, q: 0.4 });

  const music = () => {
    if (stopped || vol <= 0.01) return;
    const note = profile.notes[step % profile.notes.length] ?? 440;
    tone(note, profile.tempoMs / 1000 * 1.6, { type: profile.wave, gain: 0.055 * vol });
    tone(note * 2, profile.tempoMs / 1000, { type: "sine", gain: 0.016 * vol, at: 0.02 });
    if (step % 2 === 0) tone(profile.bass, profile.tempoMs / 1000 * 2.2, { type: "sine", gain: 0.06 * vol });
    if (step % 4 === 2) tone(profile.bass * 1.5, profile.tempoMs / 1000 * 1.8, { type: "sine", gain: 0.035 * vol });
    step += 1;
  };
  music();
  timers.push(setInterval(music, profile.tempoMs));

  const effect = () => {
    if (stopped || vol <= 0.01) return;
    switch (profile.fx) {
      case "horror":
        noiseBurst(1.6, { gain: 0.035 * vol, freq: 420, q: 2.2 });               // wind
        tone(58, 1.4, { type: "sine", gain: 0.09 * vol, slideTo: 49 });          // low drone
        if (Math.random() < 0.4) tone(1175, 0.5, { type: "sine", gain: 0.02 * vol, at: 0.5, slideTo: 880 }); // distant creak/chime
        break;
      case "rain":
        noiseBurst(1.8, { gain: 0.028 * vol, freq: 1600, q: 0.5 });
        break;
      case "sea":
        noiseBurst(2.0, { gain: 0.04 * vol, freq: 700, q: 0.7 });
        if (Math.random() < 0.5) tone(1568, 0.22, { type: "sine", gain: 0.025 * vol, at: 0.6, slideTo: 1175 }); // gull
        break;
      case "crowd":
        noiseBurst(1.4, { gain: 0.045 * vol, freq: 1100, q: 0.6 });
        if (Math.random() < 0.45) tone(2093, 0.28, { type: "square", gain: 0.02 * vol, at: 0.4 }); // whistle/cheer edge
        break;
      case "sizzle":
        noiseBurst(1.2, { gain: 0.05 * vol, freq: 4200, q: 0.4 });
        break;
      case "cartoon":
        tone(520, 0.28, { type: "sine", gain: 0.07 * vol, slideTo: 1040 });      // boing up
        tone(1040, 0.22, { type: "sine", gain: 0.05 * vol, at: 0.32, slideTo: 620 });
        break;
      case "stage":
        noiseBurst(0.9, { gain: 0.03 * vol, freq: 2800, q: 0.7 });               // applause sparkle
        break;
      case "news":
        tone(880, 0.12, { type: "sine", gain: 0.05 * vol });
        tone(880, 0.12, { type: "sine", gain: 0.05 * vol, at: 0.2 });
        break;
      case "wind":
        noiseBurst(2.0, { gain: 0.022 * vol, freq: 600, q: 1.2 });
        break;
      default:
        break;
    }
  };
  effect();
  timers.push(setInterval(effect, 2600));

  // Spoken dialogue: four distinct characters, each with their own
  // timbre and pitch — 男主 low male, 女主 bright female, 男二 young male,
  // 女二 soft female — never the same voice twice in a row.
  const CAST = [
    { pitch: 0.62, rate: 0.92 },
    { pitch: 1.38, rate: 1.02 },
    { pitch: 0.8, rate: 1.1 },
    { pitch: 1.2, rate: 0.88 },
  ] as const;
  const dialogue = () => {
    if (stopped || vol <= 0.01 || !lines.length) return;
    const line = lines[lineAt % lines.length] ?? "";
    const actor = CAST[lineAt % CAST.length]!;
    const emotion: Emotion =
      channel === 1 ? "scared" : channel === 2 ? "cry" : channel === 3 || channel === 4 ? "affection"
      : channel === 11 || channel === 12 ? "happy" : channel === 14 ? "excited"
      : channel === 5 || channel === 7 ? "calm" : "happy";
    speak(line, { pitch: actor.pitch, rate: actor.rate, volume: Math.min(1, vol * 1.15), emotion });
    lineAt += 1;
  };
  const firstLine = setTimeout(dialogue, 900);
  timers.push(setInterval(dialogue, 7200));

  return {
    setVolume(next: number) {
      vol = Math.max(0, Math.min(1, next));
      if (vol <= 0.01) stopSpeech();
    },
    stop() {
      stopped = true;
      clearTimeout(firstLine);
      for (const t of timers) clearInterval(t);
      stopSpeech();
      void ac;
    },
  };
}

/* ---------------- libie ---------------- */

export type MeowKind = "greet" | "hungry" | "affection" | "play" | "purr";

/** What each of libie's sounds means, for the little bubble over her. */
export const MEOW_MEANING: Record<MeowKind, string> = {
  greet: "喵～（打招呼：你們回來啦）",
  hungry: "喵——（肚子餓了，要吃的）",
  affection: "喵嗚～（撒嬌：摸摸我嘛）",
  play: "喵喵喵！（快來陪我玩）",
  purr: "呼嚕呼嚕……（好開心，好舒服）",
};

/* The real libie, not a synthesis: these three clips are her actual meows
   cut from 小鼠的 video of her (1.5-2.0s, 5.9-6.6s, 8.4-9.0s), cleaned
   with spectral noise reduction against the room tone and trimmed with
   fades, so no human voice and almost no background noise remains.
   Different meanings reuse her own voice at a slightly different speed
   and count; the pitch is hers, untouched apart from that. */
const LIBIE_CLIPS = [libieMeow1, libieMeow2, libieMeow3] as const;
const libieBuffers: (AudioBuffer | null)[] = [null, null, null];
let libieLoading: Promise<void> | null = null;

function loadLibieClips(ac: AudioContext): Promise<void> {
  libieLoading ??= Promise.all(LIBIE_CLIPS.map(async (url, i) => {
    try {
      const res = await fetch(url);
      libieBuffers[i] = await ac.decodeAudioData(await res.arrayBuffer());
    } catch { /* the bubble still shows; the next tap retries */ libieLoading = null; }
  })).then(() => undefined);
  return libieLoading;
}

/** One of libie's real meows. `rate` only nudges speed/pitch a little. */
function realMeow(clip: number, at: number, rate = 1, gain = 0.62): void {
  const ac = unlockAudio();
  if (!ac || !master) return;
  const play = () => {
    const buffer = libieBuffers[clip];
    if (!buffer || !master) return;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(g).connect(master);
    src.start(ac.currentTime + at);
  };
  if (libieBuffers[clip]) play();
  else void loadLibieClips(ac).then(play);
}

/** libie's voice: her own recorded meows, counted and paced by meaning. */
export function playMeow(kind: MeowKind): void {
  if (!soundOn()) return;
  if (Date.now() - lastMeowAt < 20000) return; // at most one meow burst per 20s
  lastMeowAt = Date.now();
  unlockAudio();
  if (kind === "greet") {
    realMeow(0, 0, 1, 0.62);
  } else if (kind === "hungry") {
    realMeow(1, 0, 0.94, 0.68);
    realMeow(1, 1.05, 0.97, 0.66);
  } else if (kind === "affection") {
    realMeow(2, 0, 0.93, 0.6);
    realMeow(0, 0.85, 0.95, 0.56);
  } else if (kind === "play") {
    realMeow(0, 0, 1.07, 0.62);
    realMeow(2, 0.55, 1.08, 0.62);
    realMeow(0, 1.1, 1.1, 0.6);
  } else {
    playPurr(2.6);
  }
}

/** Purring plus kneading taps: a light, gentle 隆隆, like a small cat on a
    lap — soft carrier harmonics pulsed ~21 times a second at modest
    volume, no low-frequency boom. */
export function playPurr(seconds = 3, kneading = false): void {
  const ac = unlockAudio();
  if (!ac || !master) return;
  const t0 = ac.currentTime;

  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.09, t0 + 0.35);
  out.gain.setValueAtTime(0.09, t0 + Math.max(0.4, seconds - 0.45));
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  out.connect(master);

  // The pulse train: loudness fluttering softly at purr rate.
  const pulse = ac.createGain();
  pulse.gain.value = 0.78;
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  lfo.frequency.value = 21;
  lfoGain.gain.value = 0.22;
  lfo.connect(lfoGain).connect(pulse.gain);
  pulse.connect(out);
  lfo.start(t0);
  lfo.stop(t0 + seconds + 0.05);

  // Soft carrier: triangle harmonics up where a small speaker plays them,
  // kept quiet so it purrs instead of rumbling.
  const rumble = ac.createOscillator();
  rumble.type = "triangle";
  rumble.frequency.value = 96;
  const rumbleFilter = ac.createBiquadFilter();
  rumbleFilter.type = "lowpass";
  rumbleFilter.frequency.value = 620;
  const rumbleGain = ac.createGain();
  rumbleGain.gain.value = 0.34;
  rumble.connect(rumbleFilter).connect(rumbleGain).connect(pulse);
  rumble.start(t0);
  rumble.stop(t0 + seconds + 0.05);
  for (const [freq, level] of [[252, 0.3], [504, 0.14]] as const) {
    const bump = ac.createBiquadFilter();
    bump.type = "bandpass";
    bump.frequency.value = freq;
    bump.Q.value = 2.4;
    const g = ac.createGain();
    g.gain.value = level;
    rumble.connect(bump).connect(g).connect(pulse);
  }

  // Soft breath pulses in time with the purr, high and quiet.
  const noiseLen = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const noiseBuf = ac.createBuffer(1, noiseLen, ac.sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  let smoothed = 0;
  for (let i = 0; i < noiseLen; i++) {
    smoothed = smoothed * 0.82 + (Math.random() * 2 - 1) * 0.18;
    noiseData[i] = smoothed * 2.4;
  }
  const breath = ac.createBufferSource();
  breath.buffer = noiseBuf;
  const breathFilter = ac.createBiquadFilter();
  breathFilter.type = "bandpass";
  breathFilter.frequency.value = 950;
  breathFilter.Q.value = 0.8;
  const breathGain = ac.createGain();
  breathGain.gain.value = 0.045;
  breath.connect(breathFilter).connect(breathGain).connect(pulse);
  breath.start(t0);

  if (kneading) {
    // 踩奶: soft little paw presses alternating left/right, barely a tap.
    const taps = Math.floor(seconds * 2.2);
    for (let i = 0; i < taps; i++) {
      const at = 0.2 + i * 0.45;
      const pan = ac.createStereoPanner();
      pan.pan.value = i % 2 === 0 ? -0.4 : 0.4;
      pan.connect(master);
      tone(190, 0.13, { type: "sine", gain: 0.07, at, slideTo: 130, dest: pan });
      noiseBurst(0.08, { gain: 0.035, freq: 900, q: 1.1, at, dest: pan });
    }
  }
}

/* ---------------- camera shutter + music player ---------------- */

export function playShutter(): void {
  unlockAudio();
  noiseBurst(0.05, { gain: 0.16, freq: 3200, q: 1.2 });
  noiseBurst(0.07, { gain: 0.13, freq: 2100, q: 1.4, at: 0.09 });
  tone(1560, 0.09, { type: "sine", gain: 0.05, at: 0.16 });
}

export interface MusicHandle { stop: () => void }

const SONGS: Record<string, { notes: number[]; tempo: number; wave: OscillatorType }> = {
  "晚安小屋": { notes: [523, 587, 659, 784, 659, 587, 523, 440], tempo: 620, wave: "sine" },
  "海邊假期": { notes: [659, 784, 880, 784, 659, 587, 659, 523], tempo: 460, wave: "triangle" },
  "心動信號": { notes: [587, 659, 784, 880, 784, 659, 587, 659], tempo: 520, wave: "sine" },
  "週末大笑場": { notes: [523, 659, 784, 659, 880, 784, 659, 587], tempo: 380, wave: "triangle" },
};
export const SONG_TITLES = Object.keys(SONGS);

/** A gentle music-box loop for the phone music app. */
export function startMusic(title: string): MusicHandle {
  unlockAudio();
  const song = SONGS[title] ?? SONGS["晚安小屋"]!;
  let step = 0;
  const play = () => {
    const note = song.notes[step % song.notes.length]!;
    tone(note, song.tempo / 1000 * 1.7, { type: song.wave, gain: 0.09 });
    tone(note / 2, song.tempo / 1000 * 1.7, { type: "sine", gain: 0.045 });
    if (step % 2 === 0) tone(note * 1.5, song.tempo / 1000, { type: "sine", gain: 0.025, at: song.tempo / 2000 });
    step += 1;
  };
  play();
  const timer = window.setInterval(play, song.tempo);
  return { stop: () => window.clearInterval(timer) };
}

export function setMasterVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, volume));
  const ac = unlockAudio();
  if (ac && master) master.gain.setTargetAtTime(clamped, ac.currentTime, 0.03);
  bgm.setVolume(clamped * 0.35);
  bgm.setMuted(clamped <= 0.001);
  if (clamped <= 0.001) cozyMusic.stop();
}

/** Smoothly crossfades the subtle background soundscape & cozy felt-piano BGM. */
export function setAmbient(kind: AmbientKind): void {
  bgm.setMood(kind);
  const ac = unlockAudio();
  if (ac && master) {
    const ext = bgm.isActive();
    ambientBed.set(ac, master, ext ? "off" : kind);
    cozyMusic.set(ac, master, ext ? "off" : kind);
  }
}

export function playFoleyTap(): void { const ac = unlockAudio(); if (ac && master) foleyTapWood(ac, master); }
export function playFoleyDoor(): void { const ac = unlockAudio(); if (ac && master) foleyDoorLatch(ac, master); }
export function playFoleyStep(outdoor = false): void { const ac = unlockAudio(); if (ac && master) foleyFootstep(ac, master, outdoor); }
export function playFoleyCup(): void { const ac = unlockAudio(); if (ac && master) foleyCeramicClink(ac, master); }
export function playFoleyCelebrate(): void { const ac = unlockAudio(); if (ac && master) foleyCelebrateChime(ac, master); }
