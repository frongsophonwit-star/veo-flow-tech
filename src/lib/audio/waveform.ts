"use client";

const DEFAULT_BAR_COUNT = 64;
const waveformCache = new Map<string, number[]>();
const pendingDecodes = new Map<string, Promise<number[]>>();

function createFallbackPeaks(seedKey: string, barCount: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const peaks: number[] = [];
  for (let i = 0; i < barCount; i++) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    const norm = (hash & 0xffff) / 0xffff;
    // Smooth musical envelope
    const envelope = Math.sin((i / barCount) * Math.PI) * 0.4 + 0.6;
    peaks.push(Math.max(0.12, Math.min(0.95, (0.2 + norm * 0.75) * envelope)));
  }
  return peaks;
}

export function getCachedWaveformPeaks(cacheKey: string): number[] | undefined {
  return waveformCache.get(cacheKey);
}

/**
 * Decodes an audio Blob via Web Audio API into a normalized peak array [0.08..1].
 * Results are cached per cacheKey and gracefully fall back if decoding is unavailable.
 */
export async function decodeWaveformPeaks(
  cacheKey: string,
  blob: Blob,
  barCount: number = DEFAULT_BAR_COUNT
): Promise<number[]> {
  const existing = waveformCache.get(cacheKey);
  if (existing) return existing;

  const inflight = pendingDecodes.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<number[]> => {
    try {
      if (typeof window === "undefined") {
        const fb = createFallbackPeaks(cacheKey, barCount);
        waveformCache.set(cacheKey, fb);
        return fb;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;

      if (!AudioCtx) {
        const fb = createFallbackPeaks(cacheKey, barCount);
        waveformCache.set(cacheKey, fb);
        return fb;
      }

      const arrayBuffer = await blob.arrayBuffer();
      const ctx = new AudioCtx();
      try {
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
        const channelData = audioBuffer.getChannelData(0);
        const samplesPerBar = Math.max(
          1,
          Math.floor(channelData.length / barCount)
        );
        const rawPeaks: number[] = [];
        let maxPeak = 0.001;

        for (let b = 0; b < barCount; b++) {
          const start = b * samplesPerBar;
          const end = Math.min(channelData.length, start + samplesPerBar);
          let peak = 0;
          // Stride through samples for fast decoding on long BGM files
          const stride = Math.max(1, Math.floor((end - start) / 128));
          for (let i = start; i < end; i += stride) {
            const abs = Math.abs(channelData[i]);
            if (abs > peak) peak = abs;
          }
          if (peak > maxPeak) maxPeak = peak;
          rawPeaks.push(peak);
        }

        const normalized = rawPeaks.map((p) =>
          Math.max(0.08, Math.min(1, p / maxPeak))
        );
        waveformCache.set(cacheKey, normalized);
        return normalized;
      } finally {
        await ctx.close().catch(() => {});
      }
    } catch {
      const fb = createFallbackPeaks(cacheKey, barCount);
      waveformCache.set(cacheKey, fb);
      return fb;
    } finally {
      pendingDecodes.delete(cacheKey);
    }
  })();

  pendingDecodes.set(cacheKey, task);
  return task;
}

/**
 * Samples the cached waveform peak at a normalized playback progress [0..1].
 */
export function sampleWaveformLevelAt(
  cacheKey: string,
  progress01: number
): number {
  const peaks = waveformCache.get(cacheKey);
  if (!peaks || peaks.length === 0) return 0.45;
  const idx = Math.max(
    0,
    Math.min(peaks.length - 1, Math.floor(progress01 * peaks.length))
  );
  return peaks[idx];
}
