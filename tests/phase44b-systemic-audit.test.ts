import { describe, it, expect } from "vitest";
import { buildActiveVoiceDuckingIntervals } from "@/lib/audio/audio-utils";
import { DEFAULT_AUDIO_MIXER_STATE } from "@/lib/audio/mixer-state";
import {
  computeAudioOverflowSec,
  shouldIgnoreEditorShortcut,
} from "@/lib/video/editor-math";
import { formatDurationShort, formatTimecode } from "@/lib/video/media-helpers";

describe("Phase 4.4b — Systemic Audit Regression Suite", () => {
  it("1. buildActiveVoiceDuckingIntervals ignores muted, zero-volume, and non-soloed voice tracks", () => {
    const sampleItems = [
      {
        shot: { voiceAssetId: "v1", voiceOffsetSec: 0.5, voiceVolume: 1 },
        timelineStartSec: 0,
        effectiveDurationSec: 5,
      },
      {
        shot: { voiceAssetId: "v2", voiceOffsetSec: 0, voiceVolume: 0 },
        timelineStartSec: 5,
        effectiveDurationSec: 5,
      },
    ];

    // Active A1 track -> only unmuted v1 creates a ducking interval (v2 has volume 0)
    const activeIntervals = buildActiveVoiceDuckingIntervals({
      items: sampleItems,
      audioMixer: DEFAULT_AUDIO_MIXER_STATE,
    });
    expect(activeIntervals).toEqual([{ startSec: 0.5, endSec: 5.5 }]);

    // Muted A1 track -> ZERO ducking intervals
    const mutedA1 = buildActiveVoiceDuckingIntervals({
      items: sampleItems,
      audioMixer: {
        ...DEFAULT_AUDIO_MIXER_STATE,
        trackMuted: { ...DEFAULT_AUDIO_MIXER_STATE.trackMuted, a1Voice: true },
      },
    });
    expect(mutedA1).toEqual([]);

    // Soloed A2 BGM (so A1 is excluded by Solo) -> ZERO ducking intervals
    const soloedBgm = buildActiveVoiceDuckingIntervals({
      items: sampleItems,
      audioMixer: {
        ...DEFAULT_AUDIO_MIXER_STATE,
        trackSolo: { ...DEFAULT_AUDIO_MIXER_STATE.trackSolo, a2Bgm: true },
      },
    });
    expect(soloedBgm).toEqual([]);
  });

  it("2. formatTimecode and formatDurationShort handle 0, NaN, Infinity, and negative numbers safely", () => {
    expect(formatTimecode(0)).toBe("00:00");
    expect(formatTimecode(Number.NaN)).toBe("00:00");
    expect(formatTimecode(Number.POSITIVE_INFINITY)).toBe("00:00");
    expect(formatTimecode(-12.5)).toBe("00:00");

    expect(formatDurationShort(0)).toBe("0.0 วิ");
    expect(formatDurationShort(Number.NaN)).toBe("0.0 วิ");
    expect(formatDurationShort(Number.POSITIVE_INFINITY)).toBe("0.0 วิ");
    expect(formatDurationShort(-3)).toBe("0.0 วิ");
  });

  it("3. computeAudioOverflowSec detects overflow beyond totalVideoDuration and returns 0 when within bounds", () => {
    expect(
      computeAudioOverflowSec({
        trackStartTimeSec: 0,
        trackTrimStartSec: 0,
        trackTrimEndSec: 55.8,
        totalVideoDurationSec: 44.2,
      })
    ).toBe(11.6);

    expect(
      computeAudioOverflowSec({
        trackStartTimeSec: 0,
        trackTrimStartSec: 0,
        trackTrimEndSec: 30,
        totalVideoDurationSec: 44.2,
      })
    ).toBe(0);

    // Looped BGM auto-clamps to video duration on export, so overflow is 0
    expect(
      computeAudioOverflowSec({
        trackStartTimeSec: 0,
        trackTrimStartSec: 0,
        trackTrimEndSec: 120,
        totalVideoDurationSec: 44.2,
        loop: true,
      })
    ).toBe(0);
  });

  it("4. shouldIgnoreEditorShortcut ignores input, textarea, select, and contentEditable targets", () => {
    expect(shouldIgnoreEditorShortcut({ tagName: "INPUT" })).toBe(true);
    expect(shouldIgnoreEditorShortcut({ tagName: "TEXTAREA" })).toBe(true);
    expect(shouldIgnoreEditorShortcut({ tagName: "SELECT" })).toBe(true);
    expect(
      shouldIgnoreEditorShortcut({ tagName: "DIV", isContentEditable: true })
    ).toBe(true);
    expect(
      shouldIgnoreEditorShortcut({
        tagName: "SPAN",
        getAttribute: () => null,
        closest: (sel: string) =>
          sel === "[contenteditable='true']" ? {} : null,
      })
    ).toBe(true);
    expect(shouldIgnoreEditorShortcut({ tagName: "BODY" })).toBe(false);
    expect(shouldIgnoreEditorShortcut({ tagName: "BUTTON" })).toBe(false);
    expect(shouldIgnoreEditorShortcut(null)).toBe(false);
  });
});
