import { describe, expect, it } from "vitest";
import type { EditorShot } from "@/types/studio";
import {
  computeTimelineLayout,
  getShotEffectiveDuration,
  getShotSpeed,
} from "@/lib/video/media-helpers";
import {
  buildCssFilter,
  buildFfmpegColorFilters,
  FILTER_PRESETS,
  getShotBrightness,
  getShotContrast,
  getShotFilterPreset,
  getShotSaturation,
  getShotTransitionDuration,
  getShotTransitionOut,
} from "@/lib/video/effects";
import { BUILTIN_SFX_ITEMS } from "@/lib/audio/builtin-sfx";

function makeLegacyShot(overrides?: Partial<EditorShot>): EditorShot {
  return {
    id: "shot-1",
    order: 0,
    title: "ช็อตทดสอบ",
    sourceType: "upload",
    durationSec: 10,
    trimStartSec: 0,
    trimEndSec: 10,
    volume: 1,
    muted: false,
    voiceOffsetSec: 0,
    voiceVolume: 1,
    ...overrides,
  };
}

describe("Phase 1.5 — Effects, Speed, and Built-in SFX", () => {
  it("provides safe defaults for legacy Dexie shots without Phase 1.5 fields", () => {
    const legacy = makeLegacyShot();
    expect(getShotSpeed(legacy)).toBe(1);
    expect(getShotFilterPreset(legacy)).toBe("none");
    expect(getShotBrightness(legacy)).toBe(0);
    expect(getShotContrast(legacy)).toBe(1);
    expect(getShotSaturation(legacy)).toBe(1);
    expect(getShotTransitionOut(legacy)).toBe("none");
    expect(getShotTransitionDuration(legacy)).toBe(0.5);
    expect(buildCssFilter(legacy)).toBe("none");
    expect(buildFfmpegColorFilters(legacy)).toEqual([]);
  });

  it("computes speed-adjusted effective duration accurately", () => {
    const normal = makeLegacyShot({ trimStartSec: 2, trimEndSec: 8 });
    const fast = makeLegacyShot({ trimStartSec: 2, trimEndSec: 8, speed: 2 });
    const slow = makeLegacyShot({ trimStartSec: 2, trimEndSec: 8, speed: 0.5 });

    expect(getShotEffectiveDuration(normal)).toBe(6);
    expect(getShotEffectiveDuration(fast)).toBe(3);
    expect(getShotEffectiveDuration(slow)).toBe(12);

    const layout = computeTimelineLayout([fast, { ...slow, id: "shot-2", order: 1 }]);
    expect(layout.totalDurationSec).toBe(15);
  });

  it("maps all 7 Thai color presets to CSS and FFmpeg filters", () => {
    expect(FILTER_PRESETS.map((p) => p.labelTh)).toEqual([
      "ปกติ",
      "ไซไฟ",
      "ภาพยนตร์",
      "วินเทจ",
      "ขาวดำ",
      "สดใส",
      "กลางคืน",
    ]);

    for (const preset of FILTER_PRESETS) {
      const shot = makeLegacyShot({ filterPreset: preset.id });
      if (preset.id === "none") {
        expect(buildCssFilter(shot)).toBe("none");
        expect(buildFfmpegColorFilters(shot)).toHaveLength(0);
      } else {
        expect(buildCssFilter(shot)).not.toBe("none");
        expect(buildFfmpegColorFilters(shot).length).toBeGreaterThan(0);
      }
    }

    const adjusted = makeLegacyShot({
      filterPreset: "cinema",
      brightness: 0.2,
      contrast: 1.2,
      saturation: 1.3,
    });
    expect(buildCssFilter(adjusted)).toContain("brightness(1.20)");
    expect(buildCssFilter(adjusted)).toContain("contrast(1.20)");
    expect(buildCssFilter(adjusted)).toContain("saturate(1.30)");
    expect(buildFfmpegColorFilters(adjusted).some((f) => f.includes("eq=brightness="))).toBe(true);
  });

  it("synthesizes all 5 built-in SFX as valid 16-bit PCM WAV Blobs", async () => {
    expect(BUILTIN_SFX_ITEMS).toHaveLength(5);

    for (const item of BUILTIN_SFX_ITEMS) {
      const blob = item.createBlob();
      expect(blob.type).toBe("audio/wav");
      expect(blob.size).toBeGreaterThan(44);

      const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
      const riff = String.fromCharCode(header[0], header[1], header[2], header[3]);
      const wave = String.fromCharCode(header[8], header[9], header[10], header[11]);
      expect(riff).toBe("RIFF");
      expect(wave).toBe("WAVE");
    }
  });
});
