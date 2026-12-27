const DEFAULT_MAX_FRAMES = 12;
const DEFAULT_MAX_WIDTH = 128;
const DEFAULT_JPEG_QUALITY = 0.5;
const PER_FRAME_TIMEOUT_MS = 1500;

const filmstripCache = new Map<string, string[]>();
const inflightGenerators = new Map<string, Promise<string[]>>();

/**
 * Computes evenly spaced timestamps along [0, durationSec], targeting roughly
 * 1 frame every 3-5 seconds and strictly capped at `maxFrames` (default 12).
 */
export function computeFilmstripTimestamps(
  durationSec: number,
  maxFrames = DEFAULT_MAX_FRAMES
): number[] {
  const safeMax = Math.max(1, Math.floor(maxFrames));
  const safeDur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  if (safeDur <= 0) return [0];

  // Aim for ~1 frame every 3.5 seconds, at least 2 frames for clips > 1.5s, strictly <= maxFrames
  const desiredCount =
    safeDur <= 1.5
      ? 1
      : Math.min(safeMax, Math.max(2, Math.ceil(safeDur / 3.5)));

  if (desiredCount === 1) {
    return [Number(Math.min(safeDur, Math.max(0, safeDur * 0.1)).toFixed(2))];
  }

  const maxSafeTime = Math.max(0, safeDur - 0.05);
  const step = maxSafeTime / (desiredCount - 1);
  const timestamps: number[] = [];
  for (let i = 0; i < desiredCount; i += 1) {
    const t = Math.min(safeDur, Math.max(0, i * step));
    timestamps.push(Number(t.toFixed(2)));
  }
  return timestamps;
}

/**
 * Computes pixels-per-second needed to fit the entire timeline duration inside
 * the visible timeline viewport width without horizontal overflow.
 */
export function computeFitPixelsPerSecond(
  totalDurationSec: number,
  viewportWidth: number,
  minPx = 4,
  maxPx = 140
): number {
  const safeDur = Math.max(
    1,
    Number.isFinite(totalDurationSec) ? totalDurationSec : 1
  );
  const usableWidth = Math.max(
    40,
    (Number.isFinite(viewportWidth) ? viewportWidth : 360) - 32
  );
  const raw = usableWidth / safeDur;
  const clamped = Math.max(minPx, Math.min(maxPx, raw));
  return Number(clamped.toFixed(2));
}

export function getCachedFilmstrip(shotId: string): string[] | null {
  return filmstripCache.get(shotId) ?? null;
}

export function pruneFilmstripCache(activeShotIds: Iterable<string>): void {
  const keep = new Set(activeShotIds);
  for (const key of filmstripCache.keys()) {
    if (!keep.has(key)) {
      filmstripCache.delete(key);
    }
  }
}

export function clearFilmstripCache(): void {
  filmstripCache.clear();
  inflightGenerators.clear();
}

export interface FilmstripOptions {
  shotId?: string;
  maxFrames?: number;
  maxWidth?: number;
  quality?: number;
}

function waitForEventWithTimeout(
  target: EventTarget,
  eventName: string,
  timeoutMs: number
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const onDone = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onDone);
      target.removeEventListener("error", onErr);
      resolve(true);
    };
    const onErr = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onDone);
      target.removeEventListener("error", onErr);
      resolve(false);
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      target.removeEventListener(eventName, onDone);
      target.removeEventListener("error", onErr);
      resolve(false);
    }, timeoutMs);

    target.addEventListener(eventName, onDone, { once: true });
    target.addEventListener("error", onErr, { once: true });
  });
}

/**
 * Generates a lightweight, memory-safe filmstrip (max 12 frames, max width 128px,
 * JPEG quality 0.5) strictly sequentially (1 seek at a time) and releases all
 * video/blob resources immediately on completion.
 */
export async function generateClipFilmstrip(
  videoBlob: Blob,
  durationSec: number,
  options?: FilmstripOptions
): Promise<string[]> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return [];
  }

  const shotId = options?.shotId;
  if (shotId && filmstripCache.has(shotId)) {
    return filmstripCache.get(shotId) ?? [];
  }
  if (shotId && inflightGenerators.has(shotId)) {
    return inflightGenerators.get(shotId) ?? [];
  }

  const run = (async (): Promise<string[]> => {
    const maxFrames = options?.maxFrames ?? DEFAULT_MAX_FRAMES;
    const maxWidth = options?.maxWidth ?? DEFAULT_MAX_WIDTH;
    const quality = options?.quality ?? DEFAULT_JPEG_QUALITY;

    const objectUrl = URL.createObjectURL(videoBlob);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = objectUrl;

    const frames: string[] = [];

    try {
      const metadataReady = await waitForEventWithTimeout(
        video,
        "loadedmetadata",
        2500
      );
      if (!metadataReady || video.videoWidth <= 0 || video.videoHeight <= 0) {
        return frames;
      }

      const effectiveDuration =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : durationSec;
      const timestamps = computeFilmstripTimestamps(effectiveDuration, maxFrames);

      const scale = Math.min(1, maxWidth / video.videoWidth);
      const canvasW = Math.max(32, Math.round(video.videoWidth * scale));
      const canvasH = Math.max(18, Math.round(video.videoHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return frames;

      // Strictly sequential 1-by-1 seek & capture
      for (const ts of timestamps) {
        const seekPromise = waitForEventWithTimeout(
          video,
          "seeked",
          PER_FRAME_TIMEOUT_MS
        );
        try {
          video.currentTime = ts;
        } catch {
          continue;
        }
        const ok = await seekPromise;
        if (!ok) continue;

        try {
          ctx.drawImage(video, 0, 0, canvasW, canvasH);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          if (dataUrl && dataUrl.startsWith("data:image/")) {
            frames.push(dataUrl);
          }
        } catch {
          // Ignore individual frame draw errors
        }
      }

      if (shotId && frames.length > 0) {
        filmstripCache.set(shotId, frames);
      }
      return frames;
    } finally {
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {
        // Ignore cleanup errors
      }
      URL.revokeObjectURL(objectUrl);
      if (shotId) {
        inflightGenerators.delete(shotId);
      }
    }
  })();

  if (shotId) {
    inflightGenerators.set(shotId, run);
  }
  return run;
}
