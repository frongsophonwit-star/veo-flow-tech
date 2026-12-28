import type { EditorShot } from "@/types/studio";
import {
  clampShotTrim,
  computeTimelineLayout,
  getShotSpeed,
} from "./media-helpers";

/**
 * Strips redundant leading zeros from a numeric text draft while preserving
 * valid decimal inputs ("0.", "0.5", "0.25") and empty draft strings while editing.
 * Examples: "08" -> "8", "00" -> "0", "007.5" -> "7.5", "0.5" -> "0.5", "" -> "".
 */
export function sanitizeNumericDraft(raw: string): string {
  // Keep only digits and at most one decimal point
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) return "";

  const dotIdx = cleaned.indexOf(".");
  let intPart = dotIdx >= 0 ? cleaned.slice(0, dotIdx) : cleaned;
  const fracPart =
    dotIdx >= 0 ? cleaned.slice(dotIdx + 1).replace(/\./g, "") : null;

  if (intPart.length > 1) {
    intPart = intPart.replace(/^0+(?=\d)/, "");
  }
  if (intPart === "" && fracPart !== null) {
    intPart = "0";
  }

  return fracPart !== null ? `${intPart}.${fracPart}` : intPart;
}

/**
 * Parses and clamps a numeric draft on blur/Enter, falling back to `fallback`
 * when the draft is empty or non-numeric.
 */
export function commitNumericDraft(
  draft: string,
  options: {
    min: number;
    max?: number;
    fallback: number;
    decimals?: number;
  }
): number {
  const sanitized = sanitizeNumericDraft(draft);
  const parsed = Number.parseFloat(sanitized);
  const base = Number.isFinite(parsed) ? parsed : options.fallback;
  const lower = Math.max(options.min, base);
  const clamped =
    options.max !== undefined ? Math.min(options.max, lower) : lower;
  const factor = Math.pow(10, options.decimals ?? 1);
  return Math.round(clamped * factor) / factor;
}

export interface SplitPointsResult {
  ok: true;
  shotIndex: number;
  shotId: string;
  firstTrimStartSec: number;
  firstTrimEndSec: number;
  secondTrimStartSec: number;
  secondTrimEndSec: number;
  sourceCutSec: number;
}

export interface SplitPointsFailure {
  ok: false;
  reason: "no-clips" | "outside-clip" | "too-close-to-edge";
  messageThai: string;
}

export const SPLIT_EDGE_WARNING_THAI =
  "เลื่อนหัวอ่านมาให้อยู่กลางคลิป (ห่างขอบอย่างน้อย 0.3 วิ) แล้วกดแบ่งครึ่ง";

/**
 * Computes exact source cut points at `playheadTimeSec` accounting for
 * preceding clips' effective durations, `trimStartSec`, `trimEndSec`, and `speed`.
 * Enforces >= 0.3s minimum source duration on BOTH halves.
 */
export function computeSplitPoints(
  shots: EditorShot[],
  playheadTimeSec: number,
  options?: { minEdgeSec?: number }
): SplitPointsResult | SplitPointsFailure {
  const minEdgeSec = options?.minEdgeSec ?? 0.3;
  const { items } = computeTimelineLayout(shots);
  if (items.length === 0) {
    return {
      ok: false,
      reason: "no-clips",
      messageThai: "กรุณาเพิ่มคลิปวิดีโอก่อนแบ่งครึ่ง",
    };
  }

  const safePlayhead = Number.isFinite(playheadTimeSec) ? playheadTimeSec : -1;
  const hit = items.find(
    (it) =>
      safePlayhead >= it.timelineStartSec &&
      safePlayhead <= it.timelineEndSec
  );

  if (!hit) {
    return {
      ok: false,
      reason: "outside-clip",
      messageThai: SPLIT_EDGE_WARNING_THAI,
    };
  }

  const clamped = clampShotTrim(hit.shot);
  const speed = getShotSpeed(hit.shot);
  const rawSourceCut =
    clamped.trimStartSec + (safePlayhead - hit.timelineStartSec) * speed;
  const sourceCutSec = Math.round(rawSourceCut * 100) / 100;

  if (
    sourceCutSec - clamped.trimStartSec < minEdgeSec ||
    clamped.trimEndSec - sourceCutSec < minEdgeSec
  ) {
    return {
      ok: false,
      reason: "too-close-to-edge",
      messageThai: SPLIT_EDGE_WARNING_THAI,
    };
  }

  const roundedCut = Math.round(sourceCutSec * 10) / 10;
  if (
    roundedCut - clamped.trimStartSec < minEdgeSec - 0.001 ||
    clamped.trimEndSec - roundedCut < minEdgeSec - 0.001
  ) {
    return {
      ok: false,
      reason: "too-close-to-edge",
      messageThai: SPLIT_EDGE_WARNING_THAI,
    };
  }

  return {
    ok: true,
    shotIndex: hit.index,
    shotId: hit.shot.id,
    firstTrimStartSec: clamped.trimStartSec,
    firstTrimEndSec: roundedCut,
    secondTrimStartSec: roundedCut,
    secondTrimEndSec: clamped.trimEndSec,
    sourceCutSec: roundedCut,
  };
}

export interface FitAudioToVideoResult {
  trimEndSec: number;
  fadeOutSec: number;
  effectiveDurationSec: number;
}

/**
 * Trims a long audio track cleanly to match the remaining video timeline length
 * and sets a smooth ending fade-out (2s default, or duration / 2 for clips < 4s).
 */
export function computeFitAudioToVideo(params: {
  trackStartTimeSec: number;
  trackTrimStartSec: number;
  totalVideoDurationSec: number;
}): FitAudioToVideoResult {
  const start = Math.max(0, params.trackStartTimeSec || 0);
  const trimStart = Math.max(0, params.trackTrimStartSec || 0);
  const videoTotal = Math.max(0, params.totalVideoDurationSec || 0);

  const remaining = Math.max(0.3, Math.round((videoTotal - start) * 10) / 10);
  const trimEndSec = Math.round((trimStart + remaining) * 10) / 10;
  const fadeOutSec = Math.round(Math.min(2, remaining / 2) * 10) / 10;

  return {
    trimEndSec,
    fadeOutSec,
    effectiveDurationSec: remaining,
  };
}

export interface PostDeleteState {
  remainingShots: EditorShot[];
  nextSelectedShotId: string | null;
  nextPlayheadSec: number;
  newTotalDurationSec: number;
}

/**
 * Computes safe post-deletion editor state:
 * - Removes `deletedShotId` and reindexes remaining shots
 * - Selects the adjacent remaining shot (or null if empty)
 * - Clamps playhead strictly within [0, newTotalDurationSec] and jumps to the
 *   new active shot's start so the preview and timeline never strand on empty space
 */
export function computePostDeleteState(
  shots: EditorShot[],
  deletedShotId: string,
  currentTimeSec: number
): PostDeleteState {
  const sorted = [...shots].sort((a, b) => a.order - b.order);
  const deletedIdx = sorted.findIndex((s) => s.id === deletedShotId);
  const remainingShots = sorted
    .filter((s) => s.id !== deletedShotId)
    .map((s, idx) => ({ ...s, order: idx }));

  if (remainingShots.length === 0) {
    return {
      remainingShots: [],
      nextSelectedShotId: null,
      nextPlayheadSec: 0,
      newTotalDurationSec: 0,
    };
  }

  const nextIdx =
    deletedIdx >= 0
      ? Math.min(deletedIdx, remainingShots.length - 1)
      : 0;
  const nextShot = remainingShots[nextIdx];
  const { items, totalDurationSec } = computeTimelineLayout(remainingShots);
  const nextTiming = items[nextIdx] ?? items[0];

  const safeCurrent = Number.isFinite(currentTimeSec)
    ? Math.max(0, currentTimeSec)
    : 0;
  const targetStart = nextTiming?.timelineStartSec ?? 0;
  const nextPlayheadSec = Math.max(
    0,
    Math.min(
      totalDurationSec,
      deletedIdx >= 0 ? targetStart : Math.min(safeCurrent, totalDurationSec)
    )
  );

  return {
    remainingShots,
    nextSelectedShotId: nextShot.id,
    nextPlayheadSec,
    newTotalDurationSec: totalDurationSec,
  };
}

/**
 * Formats a clear Thai Trim/Speed summary showing original vs effective duration.
 * Example: 44.2s at 1.5x -> "ต้นฉบับ 44.2 วิ → แสดงจริง 29.5 วิ ที่ 1.5x"
 */
export function formatTrimSpeedSummaryThai(
  sourceDurationSec: number,
  effectiveDurationSec: number,
  speed: number
): string {
  const src = Math.max(0, Number.isFinite(sourceDurationSec) ? sourceDurationSec : 0);
  const eff = Math.max(0, Number.isFinite(effectiveDurationSec) ? effectiveDurationSec : 0);
  const spd = Number.isFinite(speed) && speed > 0 ? speed : 1;
  if (Math.abs(spd - 1) < 0.01) {
    return `ต้นฉบับ ${src.toFixed(1)} วิ`;
  }
  return `ต้นฉบับ ${src.toFixed(1)} วิ → แสดงจริง ${eff.toFixed(1)} วิ ที่ ${spd}x`;
}

/**
 * Computes restored audio trimEndSec back to the full original source duration
 * and clears fadeOutSec cleanly.
 */
export function computeRestoreAudioDuration(params: {
  trackTrimStartSec: number;
  sourceDurationSec: number;
}): { trimEndSec: number; fadeOutSec: number } {
  const trimStart = Math.max(0, params.trackTrimStartSec || 0);
  const srcDur = Math.max(trimStart + 0.3, params.sourceDurationSec || 0);
  return {
    trimEndSec: Math.round(srcDur * 10) / 10,
    fadeOutSec: 0,
  };
}

/**
 * Pure range-slider draft lock resolver:
 * While `isDragging` is true, external prop refreshes NEVER overwrite `draftValue`.
 */
export function resolveRangeDisplayValue(
  externalValue: number,
  draftValue: number,
  isDragging: boolean
): number {
  return isDragging ? draftValue : externalValue;
}

/**
 * Computes how many seconds a non-looped audio track extends beyond the video timeline.
 * Returns 0 when the track ends within totalVideoDurationSec or when there is no video.
 */
export function computeAudioOverflowSec(params: {
  trackStartTimeSec: number;
  trackTrimStartSec: number;
  trackTrimEndSec: number;
  totalVideoDurationSec: number;
  loop?: boolean;
}): number {
  if (params.loop) return 0;
  const videoTotal = Number.isFinite(params.totalVideoDurationSec)
    ? Math.max(0, params.totalVideoDurationSec)
    : 0;
  if (videoTotal <= 0) return 0;

  const start = Math.max(0, Number.isFinite(params.trackStartTimeSec) ? params.trackStartTimeSec : 0);
  const dur = Math.max(
    0,
    (Number.isFinite(params.trackTrimEndSec) ? params.trackTrimEndSec : 0) -
      Math.max(0, Number.isFinite(params.trackTrimStartSec) ? params.trackTrimStartSec : 0)
  );
  const trackEnd = start + dur;
  const overflow = trackEnd - videoTotal;
  return overflow > 0.05 ? Math.round(overflow * 10) / 10 : 0;
}

/**
 * Guard for global editor keyboard shortcuts:
 * Returns true when focus is inside an input, textarea, select, or contentEditable element.
 */
export function shouldIgnoreEditorShortcut(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = (el.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (el.isContentEditable) {
    return true;
  }
  if (el.getAttribute?.("contenteditable") === "true") {
    return true;
  }
  if (typeof el.closest === "function" && el.closest("[contenteditable='true']")) {
    return true;
  }
  return false;
}
