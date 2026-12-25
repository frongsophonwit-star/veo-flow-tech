import type { EditorShot, EditorTrackAudio } from "@/types/studio";

export type AudioTrackKey = "v1Audio" | "a1Voice" | "a2Bgm" | "a3Sfx";

export type TrackMuteState = Record<AudioTrackKey, boolean>;
export type TrackSoloState = Record<AudioTrackKey, boolean>;

export interface EditorAudioMixerState {
  isMasterMuted: boolean;
  trackMuted: TrackMuteState;
  trackSolo: TrackSoloState;
}

export const DEFAULT_AUDIO_MIXER_STATE: EditorAudioMixerState = {
  isMasterMuted: false,
  trackMuted: {
    v1Audio: false,
    a1Voice: false,
    a2Bgm: false,
    a3Sfx: false,
  },
  trackSolo: {
    v1Audio: false,
    a1Voice: false,
    a2Bgm: false,
    a3Sfx: false,
  },
};

export function hasAnyTrackSolo(mixer: EditorAudioMixerState): boolean {
  return (
    mixer.trackSolo.v1Audio ||
    mixer.trackSolo.a1Voice ||
    mixer.trackSolo.a2Bgm ||
    mixer.trackSolo.a3Sfx
  );
}

/**
 * Deterministic check: returns true if the given track is silenced by
 * Master Mute, Track Mute, or another track's Solo state.
 */
export function isTrackSilencedByMixer(
  trackKey: AudioTrackKey,
  mixer: EditorAudioMixerState
): boolean {
  if (mixer.isMasterMuted) return true;
  if (mixer.trackMuted[trackKey]) return true;
  if (hasAnyTrackSolo(mixer) && !mixer.trackSolo[trackKey]) return true;
  return false;
}

export function computeEffectiveVideoAudio(
  shot: EditorShot | null,
  mixer: EditorAudioMixerState
): { muted: boolean; volume: number } {
  if (!shot) return { muted: true, volume: 0 };
  const muted =
    isTrackSilencedByMixer("v1Audio", mixer) ||
    Boolean(shot.muted) ||
    shot.volume <= 0;
  return {
    muted,
    volume: muted ? 0 : Math.min(1, Math.max(0, shot.volume)),
  };
}

export function computeEffectiveVoiceAudio(
  shot: EditorShot | null,
  mixer: EditorAudioMixerState
): { muted: boolean; volume: number } {
  if (!shot || !shot.voiceAssetId) return { muted: true, volume: 0 };
  const rawVol = shot.voiceVolume ?? 1;
  const muted = isTrackSilencedByMixer("a1Voice", mixer) || rawVol <= 0;
  return {
    muted,
    volume: muted ? 0 : Math.min(1, Math.max(0, rawVol)),
  };
}

export function computeEffectiveTrackAudio(
  track: EditorTrackAudio,
  mixer: EditorAudioMixerState
): { muted: boolean; volume: number } {
  const trackKey: AudioTrackKey =
    track.trackType === "sfx" ? "a3Sfx" : "a2Bgm";
  const muted =
    isTrackSilencedByMixer(trackKey, mixer) ||
    Boolean(track.muted) ||
    track.volume <= 0;
  return {
    muted,
    volume: muted ? 0 : Math.min(1, Math.max(0, track.volume)),
  };
}
