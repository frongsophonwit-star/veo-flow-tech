import { describe, it, expect } from "vitest";
import {
  computeFitAudioToVideo,
  computeRestoreAudioDuration,
  formatTrimSpeedSummaryThai,
  resolveRangeDisplayValue,
} from "@/lib/video/editor-math";
import {
  inferAudioSourceBadgeThai,
  resolveSmartAudioStartTime,
} from "@/lib/audio/audio-utils";

describe("Phase 4.4 — Smart Audio Placement, Trim/Speed Summary, Restore Audio & Range Draft Lock", () => {
  it("1. resolveSmartAudioStartTime clamps placement to 0 when playhead is within 0.5s of totalVideoDuration", () => {
    const atEnd = resolveSmartAudioStartTime(29.3, 29.5);
    expect(atEnd.clampedToStart).toBe(true);
    expect(atEnd.startTimeSec).toBe(0);
    expect(atEnd.noticeThai).toContain("00:00");

    const pastEnd = resolveSmartAudioStartTime(35.0, 29.5);
    expect(pastEnd.clampedToStart).toBe(true);
    expect(pastEnd.startTimeSec).toBe(0);

    const midClip = resolveSmartAudioStartTime(12.4, 29.5);
    expect(midClip.clampedToStart).toBe(false);
    expect(midClip.startTimeSec).toBe(12.4);
    expect(midClip.noticeThai).toBeUndefined();
  });

  it("2. formatTrimSpeedSummaryThai shows original vs effective duration accurately", () => {
    expect(formatTrimSpeedSummaryThai(44.2, 29.5, 1.5)).toBe(
      "ต้นฉบับ 44.2 วิ → แสดงจริง 29.5 วิ ที่ 1.5x"
    );
    expect(formatTrimSpeedSummaryThai(44.2, 44.2, 1)).toBe("ต้นฉบับ 44.2 วิ");
  });

  it("3. fit-audio-to-video + restore-original-duration restores full source length cleanly", () => {
    const fitted = computeFitAudioToVideo({
      trackStartTimeSec: 0,
      trackTrimStartSec: 0,
      totalVideoDurationSec: 29.5,
    });
    expect(fitted.trimEndSec).toBe(29.5);
    expect(fitted.fadeOutSec).toBe(2);

    const restored = computeRestoreAudioDuration({
      trackTrimStartSec: 0,
      sourceDurationSec: 272.2,
    });
    expect(restored.trimEndSec).toBe(272.2);
    expect(restored.fadeOutSec).toBe(0);
  });

  it("4. resolveRangeDisplayValue locks draftValue while dragging so external prop refreshes never snap back", () => {
    // External prop still at 0.50 while user drags to 0.25 -> must stay 0.25
    expect(resolveRangeDisplayValue(0.5, 0.25, true)).toBe(0.25);
    // Once drag ends, external prop is reflected cleanly
    expect(resolveRangeDisplayValue(0.25, 0.5, false)).toBe(0.25);
  });

  it("5. inferAudioSourceBadgeThai distinguishes extracted, TTS, recorded, and uploaded files", () => {
    expect(
      inferAudioSourceBadgeThai({ name: "เสียง: Screenrecorder-01", category: "voice" })
    ).toBe("ดึงจากวิดีโอ");
    expect(
      inferAudioSourceBadgeThai({ name: "TTS: สวัสดีครับ", category: "voice" })
    ).toBe("TTS");
    expect(
      inferAudioSourceBadgeThai({ name: "เสียงพากย์ ช็อต #1 (12:00:00)", category: "voice" })
    ).toBe("อัดสด");
    expect(
      inferAudioSourceBadgeThai({ name: "Screenrecorder-2026-01", category: "bgm" })
    ).toBe("อัปโหลด");
  });
});
