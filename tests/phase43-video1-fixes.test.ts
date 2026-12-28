import { describe, it, expect } from "vitest";
import { computePostDeleteState } from "@/lib/video/editor-math";
import {
  buildAudioDuplicateKey,
  findDuplicateAudioAsset,
  formatThaiVolumeLabel,
} from "@/lib/audio/audio-utils";
import type { AudioAsset, EditorShot } from "@/types/studio";

function makeShot(id: string, order: number, durationSec: number): EditorShot {
  return {
    id,
    order,
    title: `ช็อต ${order + 1}`,
    sourceType: "upload",
    mediaType: "video",
    durationSec,
    trimStartSec: 0,
    trimEndSec: durationSec,
    volume: 1,
    muted: false,
    voiceOffsetSec: 0,
    voiceVolume: 1,
    speed: 1,
  };
}

describe("Phase 4.3 — Post-Delete Clamp, Duplicate Audio Detection & Thai Volume Label", () => {
  it("1. computePostDeleteState clamps playhead inside [0, newTotalDuration] and selects a valid adjacent shot", () => {
    const shots = [
      makeShot("s1", 0, 5),
      makeShot("s2", 1, 6),
      makeShot("s3", 2, 4),
    ];

    // Delete middle shot s2 -> s3 becomes index 1 at timeline 5.0s
    const afterMid = computePostDeleteState(shots, "s2", 8.5);
    expect(afterMid.remainingShots.map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(afterMid.nextSelectedShotId).toBe("s3");
    expect(afterMid.newTotalDurationSec).toBe(9);
    expect(afterMid.nextPlayheadSec).toBe(5);
    expect(afterMid.nextPlayheadSec).toBeLessThanOrEqual(
      afterMid.newTotalDurationSec
    );

    // Delete last shot s3 from [s1, s3] -> selects adjacent s1 at 0.0s
    const afterLast = computePostDeleteState(afterMid.remainingShots, "s3", 8);
    expect(afterLast.remainingShots.map((s) => s.id)).toEqual(["s1"]);
    expect(afterLast.nextSelectedShotId).toBe("s1");
    expect(afterLast.newTotalDurationSec).toBe(5);
    expect(afterLast.nextPlayheadSec).toBe(0);

    // Delete final remaining shot -> null selection & 0s playhead
    const afterEmpty = computePostDeleteState(
      afterLast.remainingShots,
      "s1",
      3
    );
    expect(afterEmpty.remainingShots).toHaveLength(0);
    expect(afterEmpty.nextSelectedShotId).toBeNull();
    expect(afterEmpty.nextPlayheadSec).toBe(0);
    expect(afterEmpty.newTotalDurationSec).toBe(0);
  });

  it("2. duplicate audio detection key matches identical (name, size, duration) and distinguishes different files", () => {
    const k1 = buildAudioDuplicateKey({
      name: "Screenrecorder-2026-01.mp3",
      sizeBytes: 102400,
      durationSec: 44.24,
    });
    const k2 = buildAudioDuplicateKey({
      name: "  screenrecorder-2026-01.mp3 ",
      sizeBytes: 102400,
      durationSec: 44.21,
    });
    const kDifferentSize = buildAudioDuplicateKey({
      name: "Screenrecorder-2026-01.mp3",
      sizeBytes: 204800,
      durationSec: 44.2,
    });
    const kDifferentDuration = buildAudioDuplicateKey({
      name: "Screenrecorder-2026-01.mp3",
      sizeBytes: 102400,
      durationSec: 12.0,
    });

    expect(k1).toBe(k2);
    expect(k1).not.toBe(kDifferentSize);
    expect(k1).not.toBe(kDifferentDuration);

    const existingAsset: AudioAsset = {
      id: "aud-1",
      name: "Screenrecorder-2026-01",
      category: "bgm",
      mimeType: "audio/mpeg",
      durationSec: 44.2,
      blob: new Blob(["x".repeat(500)], { type: "audio/mpeg" }),
      createdAt: Date.now(),
    };

    const matched = findDuplicateAudioAsset([existingAsset], {
      name: "Screenrecorder-2026-01",
      sizeBytes: 500,
      durationSec: 44.2,
    });
    expect(matched?.id).toBe("aud-1");

    const notMatched = findDuplicateAudioAsset([existingAsset], {
      name: "Screenrecorder-2026-01",
      sizeBytes: 999,
      durationSec: 44.2,
    });
    expect(notMatched).toBeNull();
  });

  it("3. formatThaiVolumeLabel outputs natural Thai and never uses awkward wording", () => {
    expect(formatThaiVolumeLabel(0)).toBe("0% (ปิดเสียง)");
    expect(formatThaiVolumeLabel(0.55)).toBe("55%");
    expect(formatThaiVolumeLabel(1)).toBe("100% (ปกติ)");
    expect(formatThaiVolumeLabel(1.05)).toBe("105% (เร่งเสียง)");
    expect(formatThaiVolumeLabel(1.5)).toBe("150% (เร่งเสียง)");

    for (const v of [0, 0.25, 0.55, 1, 1.05, 1.5, 2]) {
      expect(formatThaiVolumeLabel(v)).not.toContain("พุ่ง");
    }
  });
});
