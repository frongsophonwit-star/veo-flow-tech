const SAMPLE_RATE = 44100;
// Peak normalize target: -1 dBFS (~0.891 linear)
const TARGET_PEAK = 0.891;

const synthesizedBlobCache = new Map<string, Blob>();

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function normalizePeak(samples: Float32Array, targetPeak = TARGET_PEAK): Float32Array {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 1e-6) return samples;
  const gain = targetPeak / maxAbs;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  }
  return samples;
}

/**
 * Applies a 0.4s seamless equal-power crossfade by folding the extra tail
 * back into the beginning of the buffer so looping produces zero clicks/pops.
 */
export function applySeamlessLoopCrossfade(
  rawSamples: Float32Array,
  targetLength: number,
  crossfadeSec = 0.4
): Float32Array {
  const fadeSamples = Math.min(
    Math.floor(SAMPLE_RATE * crossfadeSec),
    Math.floor(targetLength / 3),
    Math.max(0, rawSamples.length - targetLength)
  );
  const out = new Float32Array(targetLength);
  out.set(rawSamples.subarray(0, targetLength));

  if (fadeSamples > 0) {
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples; // 0 -> 1
      const headGain = Math.sin(t * Math.PI * 0.5);
      const tailGain = Math.cos(t * Math.PI * 0.5);
      out[i] = out[i] * headGain + rawSamples[targetLength + i] * tailGain;
    }
  }
  return out;
}

/**
 * Encodes mono Float32Array [-1, 1] into a standard 44100 Hz 16-bit PCM WAV Blob.
 */
export function encodePcmToWavBlob(
  samples: Float32Array,
  sampleRate: number = SAMPLE_RATE
): Blob {
  const normalized = normalizePeak(samples);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = normalized.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < normalized.length; i++) {
    const clamped = Math.max(-1, Math.min(1, normalized[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, Math.round(int16), true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function createPinkNoiseGenerator(seed: number): () => number {
  const rand = createRng(seed);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  return () => {
    const white = rand() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    return out;
  };
}

function allocBuffer(durationSec: number, loopable: boolean): {
  raw: Float32Array;
  targetLen: number;
} {
  const targetLen = Math.floor(SAMPLE_RATE * durationSec);
  const extra = loopable ? Math.floor(SAMPLE_RATE * 0.45) : 0;
  return { raw: new Float32Array(targetLen + extra), targetLen };
}

function finalizeBuffer(
  raw: Float32Array,
  targetLen: number,
  loopable: boolean
): Float32Array {
  if (loopable) {
    return applySeamlessLoopCrossfade(raw, targetLen, 0.4);
  }
  // Gentle 8ms anti-click head/tail fade for one-shots
  const edge = Math.min(Math.floor(SAMPLE_RATE * 0.008), Math.floor(raw.length / 8));
  for (let i = 0; i < edge; i++) {
    const g = i / edge;
    raw[i] *= g;
    raw[raw.length - 1 - i] *= g;
  }
  return raw;
}

// ============================================================================
// Nature Ambience Generators (8 Seamless Loops)
// ============================================================================

function genLightRain(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1001);
  const rand = createRng(1002);
  let lp = 0;
  let hp = 0;
  let dropAmp = 0;
  let dropPhase = 0;
  let dropFreq = 1800;

  for (let i = 0; i < raw.length; i++) {
    const n = pink();
    lp += 0.22 * (n - lp);
    hp += 0.02 * (lp - hp);
    const rainBed = (lp - hp) * 0.72;

    if (dropAmp < 0.002 && rand() < 0.00055) {
      dropAmp = 0.16 + rand() * 0.2;
      dropFreq = 1400 + rand() * 1900;
      dropPhase = 0;
    }
    let drop = 0;
    if (dropAmp >= 0.002) {
      dropPhase += (2 * Math.PI * dropFreq) / SAMPLE_RATE;
      drop = Math.sin(dropPhase) * dropAmp;
      dropAmp *= 0.9965;
      dropFreq *= 1.00018;
    }
    raw[i] = rainBed + drop;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genThunderstorm(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1011);
  const rand = createRng(1012);
  let rainLp = 0;
  let thunderLp1 = 0;
  let thunderLp2 = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const n = pink();
    rainLp += 0.26 * (n - rainLp);

    // Deep thunder swell centered around 3.2s
    const swell =
      Math.exp(-Math.pow((t - 3.0) / 1.4, 2)) +
      0.55 * Math.exp(-Math.pow((t - 4.6) / 1.1, 2));
    const rumbleRaw = (rand() * 2 - 1) * (0.2 + 0.8 * swell);
    thunderLp1 += 0.015 * (rumbleRaw - thunderLp1);
    thunderLp2 += 0.012 * (thunderLp1 - thunderLp2);
    const sub = Math.sin(2 * Math.PI * 46 * t) * swell * 0.28;

    raw[i] = rainLp * 0.52 + thunderLp2 * 3.8 + sub;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genMountainWind(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1021);
  let y1 = 0;
  let y2 = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const lfo = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / durationSec);
    const lfo2 = 0.5 + 0.5 * Math.sin((4 * Math.PI * t) / durationSec + 1.1);
    const n = pink();
    // Resonant low-pass / band-pass sweep
    const cutoff = 0.018 + 0.075 * lfo + 0.025 * lfo2;
    y1 += cutoff * (n - y1);
    y2 += (cutoff * 0.6) * (y1 - y2);
    const howl = Math.sin(2 * Math.PI * (240 + 180 * lfo) * t) * 0.06 * lfo;
    raw[i] = (y1 - y2 * 0.45) * (0.65 + 0.55 * lfo) + howl;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genOceanWaves(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1031);
  let lp = 0;
  let foam = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const cycle = (t / durationSec) * 2; // 2 waves per loop
    const swell = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * cycle), 1.7);
    const n = pink();
    lp += (0.04 + 0.16 * swell) * (n - lp);
    foam += 0.35 * (n - foam);
    const surf = lp * (0.45 + 0.85 * swell) + (foam - lp) * swell * 0.35;
    raw[i] = surf;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genForestStream(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1041);
  let lp = 0;
  let hp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const n = pink();
    const mod = 0.78 + 0.22 * Math.sin(2 * Math.PI * 1.3 * t) * Math.cos(2 * Math.PI * 2.7 * t);
    lp += (0.28 + 0.14 * mod) * (n - lp);
    hp += 0.06 * (lp - hp);
    const bubble = Math.sin(2 * Math.PI * (760 + 280 * Math.sin(2 * Math.PI * 3.5 * t)) * t) * 0.035;
    raw[i] = (lp - hp) * mod + bubble;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genFireplace(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1051);
  const rand = createRng(1052);
  let rumble = 0;
  let crackle = 0;

  for (let i = 0; i < raw.length; i++) {
    const n = pink();
    rumble += 0.025 * (n - rumble);

    if (rand() < 0.0014) {
      crackle = (rand() > 0.5 ? 1 : -1) * (0.45 + rand() * 0.55);
    } else {
      crackle *= 0.86;
    }

    raw[i] = rumble * 1.4 + crackle * 0.55;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genNightCrickets(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1061);
  let air = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    air += 0.05 * (pink() - air);

    // Rhythmic cricket pulse train
    const phrase = (t % 1.5) < 0.72 ? 1 : 0;
    const chirpPulse = Math.max(0, Math.sin(2 * Math.PI * 16 * t));
    const env = phrase * Math.pow(chirpPulse, 2.2);
    const tone =
      Math.sin(2 * Math.PI * 4180 * t) * 0.55 +
      Math.sin(2 * Math.PI * 4390 * t) * 0.35;

    // Secondary distant cricket
    const phrase2 = ((t + 0.8) % 2.0) < 0.55 ? 1 : 0;
    const env2 = phrase2 * Math.pow(Math.max(0, Math.sin(2 * Math.PI * 14 * t)), 2.5);
    const tone2 = Math.sin(2 * Math.PI * 3880 * t) * 0.28;

    raw[i] = air * 0.35 + tone * env * 0.35 + tone2 * env2 * 0.22;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genDeepSpaceDrone(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const pink = createPinkNoiseGenerator(1071);
  let spaceAir = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const lfo = 0.65 + 0.35 * Math.sin((2 * Math.PI * t) / durationSec);
    const sub = Math.sin(2 * Math.PI * 55 * t) * 0.42;
    const fifth = Math.sin(2 * Math.PI * 82.41 * t + 0.3) * 0.25 * lfo;
    const octave = Math.sin(2 * Math.PI * 110.3 * t) * 0.16;
    const shimmer =
      Math.sin(2 * Math.PI * 220.6 * t) *
      0.08 *
      (0.5 + 0.5 * Math.sin((4 * Math.PI * t) / durationSec));
    spaceAir += 0.03 * (pink() - spaceAir);

    raw[i] = sub + fifth + octave + shimmer + spaceAir * 0.25;
  }
  return finalizeBuffer(raw, targetLen, true);
}

// ============================================================================
// Cinematic & Sci-Fi SFX Generators (7 One-Shots)
// ============================================================================

function genWhoosh(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const rand = createRng(2001);
  let lp = 0;
  let bp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const norm = t / durationSec;
    const env = Math.pow(Math.sin(Math.PI * norm), 1.5);
    const noise = rand() * 2 - 1;
    const cutoff = 0.025 + 0.38 * Math.sin(Math.PI * norm);
    lp += cutoff * (noise - lp);
    bp += 0.08 * (lp - bp);
    const windTone =
      Math.sin(2 * Math.PI * (130 + 440 * Math.sin(Math.PI * norm)) * t) * 0.15;
    raw[i] = ((lp - bp * 0.5) * 0.85 + windTone) * env;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genImpactBoom(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const rand = createRng(2011);
  let phase = 0;
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 34 + 135 * Math.exp(-t * 13);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const sub = Math.sin(phase) * Math.exp(-t * 2.8);
    const punch = Math.sin(2 * Math.PI * 92 * t) * Math.exp(-t * 26) * 0.65;
    lp += 0.22 * ((rand() * 2 - 1) - lp);
    const crack = lp * Math.exp(-t * 16) * 0.55;
    raw[i] = Math.tanh((sub + punch + crack) * 1.5);
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genTensionRiser(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const rand = createRng(2021);
  let phase1 = 0;
  let phase2 = 0;
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const norm = t / durationSec;
    const freq = 95 * Math.pow(12, norm);
    phase1 += (2 * Math.PI * freq) / SAMPLE_RATE;
    phase2 += (2 * Math.PI * freq * 1.5) / SAMPLE_RATE;
    const shimmer = 0.72 + 0.28 * Math.sin(2 * Math.PI * (4 + 20 * norm) * t);
    lp += (0.03 + 0.36 * norm) * ((rand() * 2 - 1) - lp);
    const tail = norm > 0.94 ? (1 - norm) / 0.06 : 1;
    const env = Math.pow(norm, 1.5) * tail;
    raw[i] = ((Math.sin(phase1) * 0.5 + Math.sin(phase2) * 0.25) * shimmer + lp * 0.4) * env;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genSciFiGlitch(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const rand = createRng(2031);
  const stepSamples = Math.floor(SAMPLE_RATE * 0.035);
  let carrier = 520;
  let mod = 90;
  let gate = 1;

  for (let i = 0; i < raw.length; i++) {
    if (i % stepSamples === 0) {
      carrier = 240 + Math.floor(rand() * 14) * 145;
      mod = 45 + rand() * 240;
      gate = rand() > 0.2 ? 1 : 0.15;
    }
    const t = i / SAMPLE_RATE;
    const norm = t / durationSec;
    const env = (1 - norm * 0.65) * gate;
    const fm = Math.sin(2 * Math.PI * carrier * t + 3.2 * Math.sin(2 * Math.PI * mod * t));
    const crushed = Math.round(fm * 6) / 6;
    raw[i] = (crushed * 0.75 + (rand() * 2 - 1) * 0.18) * env;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genPortalWarp(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  let phase = 0;
  let subPhase = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const norm = t / durationSec;
    const arch = Math.sin(Math.PI * norm);
    const freq = 140 + 620 * Math.pow(arch, 1.4) + 45 * Math.sin(2 * Math.PI * 12 * t);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    subPhase += (2 * Math.PI * (55 + 40 * arch)) / SAMPLE_RATE;
    const harmonic = Math.sin(phase * 1.5) * 0.3;
    raw[i] = (Math.sin(phase) * 0.5 + harmonic + Math.sin(subPhase) * 0.45) * arch;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genSystemAlert(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    // Two crisp sci-fi double-beeps
    const cycle = t % 0.75;
    const active = cycle < 0.26 || (cycle >= 0.34 && cycle < 0.6);
    const localT = cycle < 0.26 ? cycle : cycle - 0.34;
    const env = active
      ? Math.min(1, localT / 0.015) * Math.min(1, Math.max(0, (0.26 - localT) / 0.02))
      : 0;
    const freq = cycle < 0.26 ? 880 : 660;
    const tone =
      Math.sin(2 * Math.PI * freq * t) * 0.7 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.2;
    raw[i] = tone * env;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genHeartbeat(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const beats = [0.15, 0.42, 1.25, 1.52];

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    let sum = 0;
    for (let b = 0; b < beats.length; b++) {
      const dt = t - beats[b];
      if (dt >= 0 && dt < 0.35) {
        const isFirst = b % 2 === 0;
        const f = isFirst ? 58 : 48;
        const amp = isFirst ? 1.0 : 0.72;
        const env = Math.min(1, dt / 0.015) * Math.exp(-dt * 12);
        sum += Math.sin(2 * Math.PI * f * dt) * env * amp;
      }
    }
    raw[i] = Math.tanh(sum * 1.3);
  }
  return finalizeBuffer(raw, targetLen, false);
}

// ============================================================================
// Creator & UI SFX Generators (5 Short One-Shots)
// ============================================================================

function genPop(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  let phase = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 220 + 680 * Math.exp(-t * 32);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t * 19);
    raw[i] = Math.sin(phase) * env;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genDing(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.005);
    const f1 = Math.sin(2 * Math.PI * 1046.5 * t) * Math.exp(-t * 4.0);
    const f2 = Math.sin(2 * Math.PI * 2093 * t) * Math.exp(-t * 6.5) * 0.38;
    const f3 = Math.sin(2 * Math.PI * 3136 * t) * Math.exp(-t * 9.5) * 0.16;
    raw[i] = (f1 + f2 + f3) * attack;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genShutterClick(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const rand = createRng(3021);

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const click1 = t < 0.04 ? (rand() * 2 - 1) * Math.exp(-t * 140) : 0;
    const click2 =
      t >= 0.055 && t < 0.12
        ? (rand() * 2 - 1) * Math.exp(-(t - 0.055) * 110) * 0.75
        : 0;
    const body =
      t < 0.08 ? Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-t * 90) * 0.3 : 0;
    raw[i] = click1 + click2 + body;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genSwipe(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);
  const rand = createRng(3031);
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const norm = t / durationSec;
    const env = Math.pow(Math.sin(Math.PI * norm), 1.3);
    const cutoff = 0.08 + 0.42 * norm;
    lp += cutoff * ((rand() * 2 - 1) - lp);
    const tone = Math.sin(2 * Math.PI * (320 + 950 * norm) * t) * 0.25;
    raw[i] = (lp * 0.7 + tone) * env;
  }
  return finalizeBuffer(raw, targetLen, false);
}

function genErrorBuzz(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, false);

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const seg1 = t < 0.22;
    const seg2 = t >= 0.26 && t < 0.5;
    const freq = seg1 ? 210 : 165;
    const active = seg1 || seg2;
    const saw = 2 * ((t * freq) % 1) - 1;
    const tone = saw * 0.45 + Math.sin(2 * Math.PI * freq * t) * 0.55;
    raw[i] = active ? tone * 0.8 : 0;
  }
  return finalizeBuffer(raw, targetLen, false);
}

// ============================================================================
// Royalty-Free Musical BGM Generators (4 Seamless Loops)
// ============================================================================

function genDarkEmotionalPad(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  // Am -> F -> Dm -> E (4 chords across durationSec)
  const chords = [
    [110.0, 220.0, 261.63, 329.63], // Am
    [87.31, 174.61, 220.0, 261.63], // F
    [73.42, 146.83, 220.0, 293.66], // Dm
    [82.41, 164.81, 246.94, 329.63], // E
  ];
  const chordDur = durationSec / chords.length;
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const wrappedT = t % durationSec;
    const chordIdx = Math.min(chords.length - 1, Math.floor(wrappedT / chordDur));
    const localNorm = (wrappedT - chordIdx * chordDur) / chordDur;
    const swell = Math.sin(Math.PI * Math.min(1, localNorm * 1.15)) * 0.35 + 0.65;
    const notes = chords[chordIdx];

    let sum = 0;
    for (let n = 0; n < notes.length; n++) {
      const f = notes[n];
      sum += Math.sin(2 * Math.PI * f * t) * (n === 0 ? 0.42 : 0.22);
      sum += Math.sin(2 * Math.PI * (f * 1.003) * t) * 0.1;
    }
    lp += 0.08 * (sum * swell - lp);
    raw[i] = lp;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genSciFiMysteryPulse(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const arpNotes = [220.0, 261.63, 329.63, 392.0, 329.63, 261.63, 246.94, 196.0];
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    // Steady 120 BPM 8th-note dark synth pulse
    const beatPos = (t * 4) % 1;
    const bassEnv = Math.exp(-beatPos * 6.5);
    const bassFreq = (Math.floor(t / 2) % 2 === 0) ? 55 : 65.41;
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.6 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.25) *
      bassEnv;

    const arpIdx = Math.floor(t * 2) % arpNotes.length;
    const arpLocal = (t * 2) % 1;
    const arpEnv = Math.min(1, arpLocal / 0.02) * Math.exp(-arpLocal * 4.5);
    const arp = Math.sin(2 * Math.PI * arpNotes[arpIdx] * t) * arpEnv * 0.26;

    const pad = Math.sin(2 * Math.PI * 110 * t) * 0.18;
    lp += 0.18 * (bass + arp + pad - lp);
    raw[i] = lp;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genWarmLofiLoop(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const rand = createRng(4021);
  // Warm Lo-Fi chord progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
  const chords = [
    [174.61, 220.0, 261.63, 329.63],
    [164.81, 196.0, 246.94, 293.66],
    [146.83, 174.61, 220.0, 261.63],
    [130.81, 164.81, 196.0, 246.94],
  ];
  const chordDur = durationSec / chords.length;
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const wrapped = t % durationSec;
    const chordIdx = Math.min(chords.length - 1, Math.floor(wrapped / chordDur));
    const local = (wrapped - chordIdx * chordDur) / chordDur;
    const keysEnv = Math.min(1, local / 0.04) * Math.exp(-local * 1.4);

    let keys = 0;
    for (const f of chords[chordIdx]) {
      // Subtle lo-fi pitch wobble
      const wobble = 1 + 0.002 * Math.sin(2 * Math.PI * 2.2 * t);
      keys += Math.sin(2 * Math.PI * f * wobble * t) * 0.22;
      keys += Math.sin(2 * Math.PI * f * 2 * wobble * t) * 0.05;
    }

    // Soft 80 BPM boom-bap kick + brush snare
    const beat = (t * (80 / 60)) % 2;
    const kick =
      beat < 0.25
        ? Math.sin(2 * Math.PI * (48 + 70 * Math.exp(-beat * 28)) * beat) *
          Math.exp(-beat * 14) *
          0.45
        : 0;
    const snare =
      beat >= 1.0 && beat < 1.18
        ? (rand() * 2 - 1) * Math.exp(-(beat - 1.0) * 28) * 0.18
        : 0;
    const vinyl = rand() < 0.0008 ? (rand() * 2 - 1) * 0.14 : 0;

    lp += 0.14 * (keys * keysEnv + kick + snare + vinyl - lp);
    raw[i] = lp;
  }
  return finalizeBuffer(raw, targetLen, true);
}

function genActionPulseBeat(durationSec: number): Float32Array {
  const { raw, targetLen } = allocBuffer(durationSec, true);
  const rand = createRng(4031);
  let lp = 0;

  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const step = (t * 4) % 1; // 120 BPM 16th/8th energy
    const barBeat = (t * 2) % 4; // 0..4

    // Driving low-end sub pulse
    const rootFreq = barBeat < 2 ? 55 : barBeat < 3 ? 65.41 : 61.74;
    const pulseEnv = Math.exp(-step * 8.5);
    const pulse =
      Math.tanh(
        (Math.sin(2 * Math.PI * rootFreq * t) * 0.75 +
          Math.sin(2 * Math.PI * rootFreq * 2 * t) * 0.35) *
          1.4
      ) * pulseEnv;

    // Punchy kick on every beat
    const kickT = (t * 2) % 1;
    const kick =
      kickT < 0.2
        ? Math.sin(2 * Math.PI * (45 + 110 * Math.exp(-kickT * 32)) * kickT) *
          Math.exp(-kickT * 15) *
          0.65
        : 0;

    // Tight muted hi-hat tick
    const hatT = (t * 8) % 1;
    const hat =
      hatT < 0.04 ? (rand() * 2 - 1) * Math.exp(-hatT * 90) * 0.16 : 0;

    lp += 0.28 * (pulse * 0.6 + kick + hat - lp);
    raw[i] = lp;
  }
  return finalizeBuffer(raw, targetLen, true);
}

const GENERATORS: Record<string, (durationSec: number) => Float32Array> = {
  "nature-light-rain": genLightRain,
  "nature-thunderstorm": genThunderstorm,
  "nature-mountain-wind": genMountainWind,
  "nature-ocean-waves": genOceanWaves,
  "nature-forest-stream": genForestStream,
  "nature-fireplace": genFireplace,
  "nature-night-crickets": genNightCrickets,
  "nature-deep-space": genDeepSpaceDrone,
  "cine-whoosh": genWhoosh,
  "cine-impact-boom": genImpactBoom,
  "cine-tension-riser": genTensionRiser,
  "cine-scifi-glitch": genSciFiGlitch,
  "cine-portal-warp": genPortalWarp,
  "cine-system-alert": genSystemAlert,
  "cine-heartbeat": genHeartbeat,
  "creator-pop": genPop,
  "creator-ding": genDing,
  "creator-shutter": genShutterClick,
  "creator-swipe": genSwipe,
  "creator-error-buzz": genErrorBuzz,
  "bgm-dark-pad": genDarkEmotionalPad,
  "bgm-scifi-pulse": genSciFiMysteryPulse,
  "bgm-lofi-loop": genWarmLofiLoop,
  "bgm-action-beat": genActionPulseBeat,
};

/**
 * Synthesizes (or retrieves from session cache) a 44100 Hz 16-bit PCM WAV Blob
 * for any built-in catalog sound ID.
 */
export function getOrSynthesizeSoundBlob(
  soundId: string,
  durationSec: number
): Blob {
  const cached = synthesizedBlobCache.get(soundId);
  if (cached) return cached;

  const gen = GENERATORS[soundId] ?? genDing;
  const samples = gen(durationSec);
  const blob = encodePcmToWavBlob(samples, SAMPLE_RATE);
  synthesizedBlobCache.set(soundId, blob);
  return blob;
}
