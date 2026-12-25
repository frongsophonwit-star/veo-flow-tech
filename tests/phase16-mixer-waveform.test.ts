import { describe, expect, it } from "vitest";
import type { EditorShot, EditorTrackAudio } from "@/types/studio";
import {
  computeEffectiveTrackAudio,
  computeEffectiveVideoAudio,
  computeEffectiveVoiceAudio,
  DEFAULT_AUDIO_MIXER_STATE,
  isTrackSilencedByMixer,
  type EditorAudioMixerState,
} from "@/lib/audio/mixer-state";
import {
  decodeWaveformPeaks,
  getCachedWaveformPeaks,
  sampleWaveformLevelAt,
} from "@/lib/audio/waveform";

const sampleShot: EditorShot = {
  id: "s1",
  order: 0,
  title: "ช็อตหลัก",
  sourceType: "upload",
  durationSec: 10,
  trimStartSec: 0,
  trimEndSec: 10,
  volume: 0.85,
  muted: false,
  voiceAssetId: "v1",
  voiceOffsetSec: 0,
  voiceVolume: 0.9,
};

const sampleBgm: EditorTrackAudio = {
  id: "t-bgm",
  audioAssetId: "a-bgm",
  trackType: "bgm",
  startTimeSec: 0,
  trimStartSec: 0,
  trimEndSec: 10,
  volume: 0.4,
  muted: false,
};

const sampleSfx: EditorTrackAudio = {
  id: "t-sfx",
  audioAssetId: "a-sfx",
  trackType: "sfx",
  startTimeSec: 2,
  trimStartSec: 0,
  trimEndSec: 1,
  volume: 0.9,
  muted: false,
};

describe("Phase 1.6 — Single Source of Truth Audio Mixer & Waveform", () => {
  it("silences ALL tracks when isMasterMuted is true", () => {
    const mixer: EditorAudioMixerState = {
      ...DEFAULT_AUDIO_MIXER_STATE,
      isMasterMuted: true,
    };
    expect(computeEffectiveVideoAudio(sampleShot, mixer)).toEqual({
      muted: true,
      volume: 0,
    });
    expect(computeEffectiveVoiceAudio(sampleShot, mixer)).toEqual({
      muted: true,
      volume: 0,
    });
    expect(computeEffectiveTrackAudio(sampleBgm, mixer)).toEqual({
      muted: true,
      volume: 0,
    });
    expect(computeEffectiveTrackAudio(sampleSfx, mixer)).toEqual({
      muted: true,
      volume: 0,
    });
  });

  it("respects per-track mute and solo deterministically", () => {
    const soloVoice: EditorAudioMixerState = {
      ...DEFAULT_AUDIO_MIXER_STATE,
      trackSolo: {
        ...DEFAULT_AUDIO_MIXER_STATE.trackSolo,
        a1Voice: true,
      },
    };

    expect(isTrackSilencedByMixer("a1Voice", soloVoice)).toBe(false);
    expect(isTrackSilencedByMixer("v1Audio", soloVoice)).toBe(true);
    expect(isTrackSilencedByMixer("a2Bgm", soloVoice)).toBe(true);
    expect(isTrackSilencedByMixer("a3Sfx", soloVoice)).toBe(true);

    expect(computeEffectiveVoiceAudio(sampleShot, soloVoice)).toEqual({
      muted: false,
      volume: 0.9,
    });
    expect(computeEffectiveVideoAudio(sampleShot, soloVoice)).toEqual({
      muted: true,
      volume: 0,
    });
  });

  it("enforces per-shot muted flag even when mixer is unmuted", () => {
    const mutedShot: EditorShot = { ...sampleShot, muted: true };
    expect(
      computeEffectiveVideoAudio(mutedShot, DEFAULT_AUDIO_MIXER_STATE)
    ).toEqual({
      muted: true,
      volume: 0,
    });
  });

  it("decodes and caches waveform peaks cleanly with deterministic fallback", async () => {
    const blob = new Blob(["fake-audio-data"], { type: "audio/wav" });
    const peaks = await decodeWaveformPeaks("test-audio-key", blob, 32);
    expect(peaks).toHaveLength(32);
    expect(getCachedWaveformPeaks("test-audio-key")).toBe(peaks);
    const sampled = sampleWaveformLevelAt("test-audio-key", 0.5);
    expect(sampled).toBeGreaterThan(0);
    expect(sampled).toBeLessThanOrEqual(1);
  });
});
