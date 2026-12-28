"use client";

import * as React from "react";
import {
  Film,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  AudioAsset,
  EditorAspectRatio,
  EditorProject,
  EditorShot,
  ShotTextOverlay,
} from "@/types/studio";
import {
  computeTimelineLayout,
  formatTimecode,
  getNextClipBoundary,
  getPrevClipBoundary,
  getShotSpeed,
  resolveSeekTarget,
} from "@/lib/video/media-helpers";
import {
  buildCssFilter,
  getShotAudioFadeIn,
  getShotAudioFadeOut,
  getShotTransitionDuration,
  getShotTransitionOut,
} from "@/lib/video/effects";
import {
  computeEffectiveTrackAudio,
  computeEffectiveVideoAudio,
  computeEffectiveVoiceAudio,
  DEFAULT_AUDIO_MIXER_STATE,
  type EditorAudioMixerState,
} from "@/lib/audio/mixer-state";
import { sampleWaveformLevelAt } from "@/lib/audio/waveform";
import { shouldResyncAudio } from "@/lib/audio/audio-sync";
import { getStableBlobUrl } from "@/lib/video/blob-url-cache";
import { getCachedFilmstrip } from "@/lib/video/filmstrip";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PreviewPlayerProps {
  project: EditorProject;
  audioAssetMap: Map<string, AudioAsset>;
  mediaBlobMap: Map<string, Blob>;
  currentTimeSec: number;
  isPlaying: boolean;
  audioMixer?: EditorAudioMixerState;
  onToggleMasterMute?: () => void;
  hideVideoTrack?: boolean;
  hideTextTrack?: boolean;
  compactMobile?: boolean;
  premiereDesktop?: boolean;
  previewSpeedMultiplier?: number;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSelectShot: (shotId: string) => void;
  onAudioLevelsChange?: (left: number, right: number) => void;
  onQuickAddClip?: () => void;
}

const PREVIEW_TEXT_SIZE_CLASS: Record<ShotTextOverlay["fontSize"], string> = {
  sm: "text-xs sm:text-sm px-2.5 py-1",
  md: "text-sm sm:text-base px-3 py-1.5",
  lg: "text-base sm:text-xl px-4 py-2",
};

const PREVIEW_TEXT_POS_CLASS: Record<ShotTextOverlay["position"], string> = {
  top: "top-[8%]",
  center: "top-1/2 -translate-y-1/2",
  bottom: "bottom-[8%]",
};

function formatSmpteTimecode(seconds: number, fps = 30): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(frames).padStart(2, "0")}`;
}

function computeShotFadeMultiplier(
  shot: EditorShot,
  localTimeSec: number,
  effectiveDurationSec: number
): number {
  const fadeIn = getShotAudioFadeIn(shot);
  const fadeOut = getShotAudioFadeOut(shot);
  let gain = 1;
  if (fadeIn > 0 && localTimeSec < fadeIn) {
    gain = Math.min(gain, Math.max(0, localTimeSec / fadeIn));
  }
  if (fadeOut > 0 && localTimeSec > effectiveDurationSec - fadeOut) {
    gain = Math.min(
      gain,
      Math.max(0, (effectiveDurationSec - localTimeSec) / fadeOut)
    );
  }
  return Math.min(1, Math.max(0, gain));
}

export function PreviewPlayer({
  project,
  audioAssetMap,
  mediaBlobMap,
  currentTimeSec,
  isPlaying,
  audioMixer = DEFAULT_AUDIO_MIXER_STATE,
  onToggleMasterMute,
  hideVideoTrack = false,
  hideTextTrack = false,
  compactMobile = false,
  premiereDesktop = false,
  previewSpeedMultiplier = 1,
  onTimeChange,
  onPlayingChange,
  onSelectShot,
  onAudioLevelsChange,
  onQuickAddClip,
}: PreviewPlayerProps) {
  const { items, totalDurationSec } = React.useMemo(
    () => computeTimelineLayout(project.shots),
    [project.shots]
  );

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const voiceAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const bgmAudioRefs = React.useRef<Map<string, HTMLAudioElement>>(new Map());
  const [activeImageSrc, setActiveImageSrc] = React.useState<string | null>(null);
  const [videoFrameReady, setVideoFrameReady] = React.useState(false);

  const currentShotIdRef = React.useRef<string | null>(null);
  const currentVoiceAssetIdRef = React.useRef<string | null>(null);
  const playheadRef = React.useRef<number>(currentTimeSec);
  const lastPlaybackClockTimeRef = React.useRef<number>(currentTimeSec);
  const isSeekingRef = React.useRef<boolean>(false);
  const seekUnlockTimerRef = React.useRef<number | null>(null);
  const isPlayingRef = React.useRef<boolean>(isPlaying);

  // Always-fresh refs for Single Source of Truth audio mute enforcement (prevents stale closures)
  const audioMixerRef = React.useRef<EditorAudioMixerState>(audioMixer);
  audioMixerRef.current = audioMixer;

  React.useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Find active shot at currentTimeSec
  const activeItem = React.useMemo(() => {
    if (items.length === 0) return null;
    const clamped = Math.max(0, Math.min(currentTimeSec, totalDurationSec));
    const found = items.find(
      (it) => clamped >= it.timelineStartSec && clamped < it.timelineEndSec
    );
    return found ?? items[items.length - 1];
  }, [items, currentTimeSec, totalDurationSec]);

  const activeItemRef = React.useRef(activeItem);
  activeItemRef.current = activeItem;

  const previousItem = React.useMemo(() => {
    if (!activeItem || activeItem.index <= 0) return null;
    return items[activeItem.index - 1] ?? null;
  }, [items, activeItem]);

  /**
   * Authoritative helper: enforces effective muted & volume on the active <video> element
   * reading from live refs so onLoadedMetadata / onCanPlay / play() NEVER unmute a muted clip.
   */
  const enforceVideoAudioElement = React.useCallback(
    (localTimeSec?: number) => {
      const videoEl = videoRef.current;
      const item = activeItemRef.current;
      if (!videoEl) return;

      if (!item) {
        videoEl.muted = true;
        videoEl.volume = 0;
        return;
      }

      const eff = computeEffectiveVideoAudio(item.shot, audioMixerRef.current);
      if (eff.muted) {
        videoEl.muted = true;
        videoEl.volume = 0;
        return;
      }

      const localT =
        localTimeSec ??
        Math.max(0, playheadRef.current - item.timelineStartSec);
      const fadeMult = computeShotFadeMultiplier(
        item.shot,
        localT,
        item.effectiveDurationSec
      );
      const finalVol = Math.min(1, Math.max(0, eff.volume * fadeMult));
      videoEl.muted = finalVol <= 0.001;
      videoEl.volume = videoEl.muted ? 0 : finalVol;
    },
    []
  );

  // Manage BGM/SFX HTMLAudioElement pool using stable Blob URLs
  React.useEffect(() => {
    const activeTrackIds = new Set(project.bgmTracks.map((t) => t.id));

    for (const [trackId, el] of bgmAudioRefs.current.entries()) {
      if (!activeTrackIds.has(trackId)) {
        el.pause();
        el.onerror = null;
        el.removeAttribute("src");
        el.load();
        bgmAudioRefs.current.delete(trackId);
      }
    }

    for (const track of project.bgmTracks) {
      const asset = audioAssetMap.get(track.audioAssetId);
      if (!asset) continue;
      if (!bgmAudioRefs.current.has(track.id)) {
        const url = getStableBlobUrl(asset.blob);
        const el = new Audio(url);
        el.preload = "auto";
        const eff = computeEffectiveTrackAudio(track, audioMixerRef.current);
        el.muted = eff.muted;
        el.volume = eff.volume;
        bgmAudioRefs.current.set(track.id, el);
      }
    }
  }, [project.bgmTracks, audioAssetMap]);

  // Pause & detach audio elements on unmount (keep WeakMap Blob URLs alive across Strict Mode / HMR)
  React.useEffect(() => {
    const bgmEls = bgmAudioRefs.current;
    return () => {
      for (const el of bgmEls.values()) {
        el.pause();
        el.onerror = null;
      }
      bgmEls.clear();
    };
  }, []);

  // Dedicated reactive effect: immediately apply mute/solo/volume changes to ALL media elements
  React.useEffect(() => {
    enforceVideoAudioElement();

    const voiceEl = voiceAudioRef.current;
    if (voiceEl) {
      const effVoice = computeEffectiveVoiceAudio(
        activeItem?.shot ?? null,
        audioMixer
      );
      voiceEl.muted = effVoice.muted;
      voiceEl.volume = effVoice.volume;
    }

    for (const track of project.bgmTracks) {
      const el = bgmAudioRefs.current.get(track.id);
      if (!el) continue;
      const effTrack = computeEffectiveTrackAudio(track, audioMixer);
      el.muted = effTrack.muted;
      el.volume = effTrack.volume;
    }

    if (audioMixer.isMasterMuted || !isPlaying) {
      onAudioLevelsChange?.(0, 0);
    }
  }, [
    audioMixer,
    activeItem,
    project.bgmTracks,
    isPlaying,
    enforceVideoAudioElement,
    onAudioLevelsChange,
  ]);

  // Manage active image shot URL via stable WeakMap cache
  React.useEffect(() => {
    if (!activeItem || activeItem.shot.mediaType !== "image") {
      setActiveImageSrc(null);
      return;
    }

    const shot = activeItem.shot;
    if (shot.imageBlob) {
      setActiveImageSrc(getStableBlobUrl(shot.imageBlob));
    } else if (shot.thumbnailDataUrl) {
      setActiveImageSrc(shot.thumbnailDataUrl);
    } else {
      setActiveImageSrc(null);
    }
  }, [activeItem]);

  // Load active shot video source when active shot changes
  React.useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (!activeItem || activeItem.shot.mediaType === "image") {
      currentShotIdRef.current = null;
      videoEl.pause();
      videoEl.onloadedmetadata = null;
      videoEl.oncanplay = null;
      videoEl.onerror = null;
      videoEl.removeAttribute("src");
      videoEl.load();
      return;
    }

    const shot = activeItem.shot;
    const speed = getShotSpeed(shot);
    const sourceChanged = currentShotIdRef.current !== shot.id;
    const localTimelineOffset = Math.max(
      0,
      Math.min(
        activeItem.effectiveDurationSec,
        playheadRef.current - activeItem.timelineStartSec
      )
    );
    const targetSourceTime = shot.trimStartSec + localTimelineOffset * speed;

    if (sourceChanged) {
      let nextSrc = "";
      if (shot.videoBlob) {
        nextSrc = getStableBlobUrl(shot.videoBlob);
      } else if (shot.mediaAssetId && mediaBlobMap.has(shot.mediaAssetId)) {
        nextSrc = getStableBlobUrl(mediaBlobMap.get(shot.mediaAssetId)!);
      } else if (shot.videoUrlFallback) {
        nextSrc = shot.videoUrlFallback;
      }

      currentShotIdRef.current = shot.id;
      setVideoFrameReady(false);
      enforceVideoAudioElement(localTimelineOffset);

      if (nextSrc) {
        videoEl.src = nextSrc;
        videoEl.onloadedmetadata = () => {
          videoEl.playbackRate = speed;
          enforceVideoAudioElement();
          try {
            // Paint nudge at 00:00 (0.05s) so mobile Chrome hardware decoder paints frame 1 without staying black
            const paintTime =
              targetSourceTime <= 0.01 &&
              Number.isFinite(videoEl.duration) &&
              videoEl.duration > 0.1
                ? 0.05
                : targetSourceTime;
            videoEl.currentTime = paintTime;
          } catch {
            // ignore seek error before ready
          }
          if (isPlayingRef.current) {
            enforceVideoAudioElement();
            void videoEl.play().catch(() => {});
          }
        };
        videoEl.onloadeddata = () => {
          setVideoFrameReady(true);
        };
        videoEl.oncanplay = () => {
          setVideoFrameReady(true);
          enforceVideoAudioElement();
        };
      }
    } else {
      if (Math.abs(videoEl.playbackRate - speed) > 0.01) {
        videoEl.playbackRate = speed;
      }
      if (Math.abs(videoEl.currentTime - targetSourceTime) > 0.28) {
        try {
          videoEl.currentTime = targetSourceTime;
        } catch {
          // ignore
        }
      }
      enforceVideoAudioElement(localTimelineOffset);
    }
  }, [activeItem, mediaBlobMap, enforceVideoAudioElement]);

  // Recover paused video frame after PWA resume or Portrait <-> Landscape rotation
  React.useEffect(() => {
    const nudgeFramePaint = () => {
      if (document.visibilityState === "hidden") return;
      const videoEl = videoRef.current;
      const item = activeItemRef.current;
      if (!videoEl || !item || item.shot.mediaType === "image") return;
      if (videoEl.readyState < 2) {
        setVideoFrameReady(false);
      }
      if (videoEl.readyState < 2 || (!isPlayingRef.current && videoEl.currentTime <= 0.01)) {
        try {
          if (videoEl.readyState >= 1) {
            const target =
              videoEl.currentTime <= 0.01 &&
              Number.isFinite(videoEl.duration) &&
              videoEl.duration > 0.1
                ? 0.05
                : videoEl.currentTime;
            videoEl.currentTime = target;
          } else if (videoEl.src) {
            videoEl.load();
          }
        } catch {
          // ignore
        }
      }
    };

    document.addEventListener("visibilitychange", nudgeFramePaint);
    window.addEventListener("orientationchange", nudgeFramePaint);
    return () => {
      document.removeEventListener("visibilitychange", nudgeFramePaint);
      window.removeEventListener("orientationchange", nudgeFramePaint);
    };
  }, []);

  const lockSeekGuard = React.useCallback(() => {
    isSeekingRef.current = true;
    if (seekUnlockTimerRef.current !== null) {
      window.clearTimeout(seekUnlockTimerRef.current);
    }
    seekUnlockTimerRef.current = window.setTimeout(() => {
      isSeekingRef.current = false;
      seekUnlockTimerRef.current = null;
    }, 150);
  }, []);

  React.useEffect(() => {
    return () => {
      if (seekUnlockTimerRef.current !== null) {
        window.clearTimeout(seekUnlockTimerRef.current);
      }
    };
  }, []);

  const applyVideoSeek = React.useCallback(
    (videoEl: HTMLVideoElement, targetSourceTime: number) => {
      const safeTime = Math.max(0, targetSourceTime);
      const perform = () => {
        try {
          if (Math.abs(videoEl.currentTime - safeTime) > 0.03) {
            videoEl.currentTime = safeTime;
          }
        } catch {
          // Ignore seek errors on unready media
        }
      };

      videoEl.onseeked = () => {
        isSeekingRef.current = false;
        if (seekUnlockTimerRef.current !== null) {
          window.clearTimeout(seekUnlockTimerRef.current);
          seekUnlockTimerRef.current = null;
        }
      };

      if (videoEl.readyState >= 1) {
        perform();
      } else {
        videoEl.addEventListener("loadedmetadata", perform, { once: true });
      }
    },
    []
  );

  // Sync voiceover audio element for active shot using stable Blob URL
  React.useEffect(() => {
    const voiceEl = voiceAudioRef.current;
    if (!voiceEl) return;

    const voiceId = activeItem?.shot.voiceAssetId ?? null;
    const asset = voiceId ? audioAssetMap.get(voiceId) : undefined;

    if (!asset || !activeItem) {
      voiceEl.pause();
      currentVoiceAssetIdRef.current = null;
      voiceEl.removeAttribute("src");
      return;
    }

    if (currentVoiceAssetIdRef.current !== asset.id) {
      currentVoiceAssetIdRef.current = asset.id;
      voiceEl.src = getStableBlobUrl(asset.blob);
    }

    const effVoice = computeEffectiveVoiceAudio(
      activeItem.shot,
      audioMixerRef.current
    );
    voiceEl.muted = effVoice.muted;
    voiceEl.volume = effVoice.volume;
  }, [activeItem, audioAssetMap]);

  // Sync ALL audio elements & compute live VU meter levels at a given global timeline time
  const syncAudioAtTime = React.useCallback(
    (globalTime: number, playing: boolean) => {
      const mixer = audioMixerRef.current;
      const item = activeItemRef.current;

      let peakLeft = 0;
      let peakRight = 0;

      // 0. Video clip original audio
      if (item) {
        const localTime = Math.max(0, globalTime - item.timelineStartSec);
        enforceVideoAudioElement(localTime);
        const effVid = computeEffectiveVideoAudio(item.shot, mixer);
        if (playing && !effVid.muted) {
          const fadeMult = computeShotFadeMultiplier(
            item.shot,
            localTime,
            item.effectiveDurationSec
          );
          const vLevel =
            effVid.volume *
            fadeMult *
            (0.42 + 0.24 * Math.abs(Math.sin(globalTime * 9.3)));
          peakLeft = Math.max(peakLeft, vLevel);
          peakRight = Math.max(peakRight, vLevel * 0.94);
        }
      }

      // 1. Voiceover for active shot
      const voiceEl = voiceAudioRef.current;
      let isVoiceActivelyPlaying = false;
      if (voiceEl && item && item.shot.voiceAssetId) {
        const localOffset = globalTime - item.timelineStartSec;
        const voiceTime =
          localOffset - Math.max(0, item.shot.voiceOffsetSec);
        const effVoice = computeEffectiveVoiceAudio(item.shot, mixer);
        voiceEl.muted = effVoice.muted;
        voiceEl.volume = effVoice.volume;

        const asset = audioAssetMap.get(item.shot.voiceAssetId);
        const dur =
          Number.isFinite(voiceEl.duration) && voiceEl.duration > 0
            ? voiceEl.duration
            : asset?.durationSec || 5;

        if (playing && voiceTime >= 0 && voiceTime < dur) {
          if (shouldResyncAudio(voiceEl.currentTime, voiceTime)) {
            try {
              voiceEl.currentTime = voiceTime;
            } catch {
              // ignore
            }
          }
          if (voiceEl.paused) {
            voiceEl.muted = effVoice.muted;
            voiceEl.volume = effVoice.volume;
            void voiceEl.play().catch(() => {});
          }
          if (!effVoice.muted) {
            isVoiceActivelyPlaying = true;
            const sample = sampleWaveformLevelAt(
              item.shot.voiceAssetId,
              voiceTime / Math.max(0.1, dur)
            );
            const lvl = Math.min(1, sample * effVoice.volume);
            peakLeft = Math.max(peakLeft, lvl);
            peakRight = Math.max(peakRight, lvl * 0.97);
          }
        } else {
          if (!voiceEl.paused) voiceEl.pause();
        }
      } else if (voiceEl && !voiceEl.paused) {
        voiceEl.pause();
      }

      // 2. BGM / SFX tracks (supports seamless loop + Auto-Ducking during voiceover)
      const autoDuckingEnabled = Boolean(project.autoDucking);
      const duckMultiplier = Math.min(
        0.5,
        Math.max(0.1, project.duckingLevel ?? 0.25)
      );

      for (const track of project.bgmTracks) {
        const el = bgmAudioRefs.current.get(track.id);
        if (!el) continue;
        const effTrack = computeEffectiveTrackAudio(track, mixer);
        const shouldDuck =
          autoDuckingEnabled &&
          isVoiceActivelyPlaying &&
          track.trackType === "bgm" &&
          !effTrack.muted;
        const targetVol = effTrack.muted
          ? 0
          : Math.min(1, Math.max(0, effTrack.volume * (shouldDuck ? duckMultiplier : 1)));

        el.muted = effTrack.muted || targetVol <= 0.001;
        el.volume = el.muted ? 0 : targetVol;
        el.loop = Boolean(track.loop);

        const asset = audioAssetMap.get(track.audioAssetId);
        const clipLen =
          Number.isFinite(el.duration) && el.duration > 0.1
            ? el.duration
            : asset?.durationSec || 6;

        const baseDur = Math.max(0.1, track.trimEndSec - track.trimStartSec);
        const trackDuration = track.loop
          ? Math.max(baseDur, Math.max(0.1, totalDurationSec - track.startTimeSec))
          : baseDur;

        const rel = globalTime - track.startTimeSec;
        const inRange = rel >= 0 && rel < trackDuration;

        // Smooth fade-out envelope in preview (matches FFmpeg export afade)
        let fadeOutMult = 1;
        if (!track.loop && track.fadeOutSec && track.fadeOutSec > 0.05 && inRange) {
          const fadeDur = Math.min(track.fadeOutSec, trackDuration / 2);
          const timeLeft = trackDuration - rel;
          if (timeLeft < fadeDur) {
            fadeOutMult = Math.max(0, Math.min(1, timeLeft / fadeDur));
          }
        }
        const finalTrackVol = effTrack.muted
          ? 0
          : Math.min(1, Math.max(0, targetVol * fadeOutMult));
        el.muted = effTrack.muted || finalTrackVol <= 0.001;
        el.volume = el.muted ? 0 : finalTrackVol;

        if (playing && inRange && !effTrack.muted) {
          const targetTrackTime = track.loop
            ? rel % clipLen
            : track.trimStartSec + rel;
          // Avoid seeking right at the loop wrap boundary so native looping stays click-free
          const nearWrapBoundary =
            track.loop && (targetTrackTime < 0.25 || clipLen - targetTrackTime < 0.25);
          if (!nearWrapBoundary && shouldResyncAudio(el.currentTime, targetTrackTime)) {
            try {
              el.currentTime = targetTrackTime;
            } catch {
              // ignore
            }
          }
          if (el.paused) {
            el.muted = effTrack.muted || targetVol <= 0.001;
            el.volume = el.muted ? 0 : targetVol;
            void el.play().catch(() => {});
          }
          const progress01 = track.loop
            ? (rel % clipLen) / clipLen
            : rel / trackDuration;
          const sample = sampleWaveformLevelAt(track.audioAssetId, progress01);
          const lvl = Math.min(1, sample * targetVol);
          peakLeft = Math.max(peakLeft, lvl * 0.96);
          peakRight = Math.max(peakRight, lvl);
        } else {
          if (!el.paused) el.pause();
        }
      }

      if (!playing || mixer.isMasterMuted) {
        onAudioLevelsChange?.(0, 0);
      } else {
        onAudioLevelsChange?.(
          Math.min(1, peakLeft),
          Math.min(1, peakRight)
        );
      }
    },
    [audioAssetMap, enforceVideoAudioElement, onAudioLevelsChange, project.bgmTracks]
  );

  // Unified Seek Function (single source of truth for ruler, progress bar, skip, and clip tap)
  const seekToTime = React.useCallback(
    (targetTimeSec: number) => {
      const resolved = resolveSeekTarget(project.shots, targetTimeSec);
      if (!resolved) return;

      lockSeekGuard();
      playheadRef.current = resolved.clampedTimeSec;
      lastPlaybackClockTimeRef.current = resolved.clampedTimeSec;
      onTimeChange(resolved.clampedTimeSec);
      onSelectShot(resolved.clipId);

      const videoEl = videoRef.current;
      if (videoEl && currentShotIdRef.current === resolved.clipId) {
        applyVideoSeek(videoEl, resolved.localVideoTimeSec);
      }

      syncAudioAtTime(resolved.clampedTimeSec, isPlayingRef.current);
    },
    [
      project.shots,
      lockSeekGuard,
      onTimeChange,
      onSelectShot,
      applyVideoSeek,
      syncAudioAtTime,
    ]
  );

  // React immediately to EXTERNAL seeks (Desktop/Mobile Time Ruler, Clip Tap, Keyboard)
  React.useEffect(() => {
    const isExternalSeek =
      Math.abs(currentTimeSec - lastPlaybackClockTimeRef.current) > 0.04;
    playheadRef.current = currentTimeSec;
    if (!isExternalSeek) return;

    lastPlaybackClockTimeRef.current = currentTimeSec;
    const resolved = resolveSeekTarget(project.shots, currentTimeSec);
    lockSeekGuard();

    const videoEl = videoRef.current;
    if (videoEl && resolved && currentShotIdRef.current === resolved.clipId) {
      applyVideoSeek(videoEl, resolved.localVideoTimeSec);
    }
    syncAudioAtTime(currentTimeSec, isPlayingRef.current);
  }, [
    currentTimeSec,
    project.shots,
    lockSeekGuard,
    applyVideoSeek,
    syncAudioAtTime,
  ]);

  // Master playback RAF loop
  React.useEffect(() => {
    const videoEl = videoRef.current;

    if (!isPlaying || items.length === 0 || totalDurationSec <= 0) {
      if (videoEl && !videoEl.paused) videoEl.pause();
      syncAudioAtTime(playheadRef.current, false);
      return;
    }

    if (videoEl && activeItem) {
      const effectiveRate = Math.min(
        4,
        Math.max(0.25, getShotSpeed(activeItem.shot) * previewSpeedMultiplier)
      );
      videoEl.playbackRate = effectiveRate;
      enforceVideoAudioElement();
      if (videoEl.paused && videoEl.src) {
        void videoEl.play().catch(() => {});
      }
    }

    let rafId = 0;
    let lastTimestamp = performance.now();

    const tick = (now: number) => {
      if (isSeekingRef.current) {
        lastTimestamp = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.1, (now - lastTimestamp) / 1000) * previewSpeedMultiplier;
      lastTimestamp = now;

      const nextTime = playheadRef.current + dt;
      if (nextTime >= totalDurationSec) {
        playheadRef.current = totalDurationSec;
        lastPlaybackClockTimeRef.current = totalDurationSec;
        onTimeChange(totalDurationSec);
        onPlayingChange(false);
        onAudioLevelsChange?.(0, 0);
        return;
      }

      playheadRef.current = nextTime;
      lastPlaybackClockTimeRef.current = nextTime;
      onTimeChange(nextTime);
      syncAudioAtTime(nextTime, true);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    isPlaying,
    items.length,
    totalDurationSec,
    activeItem,
    previewSpeedMultiplier,
    enforceVideoAudioElement,
    onTimeChange,
    onPlayingChange,
    onAudioLevelsChange,
    syncAudioAtTime,
  ]);

  const handleTogglePlay = () => {
    if (items.length === 0) return;
    if (!isPlaying && currentTimeSec >= totalDurationSec - 0.05) {
      seekToTime(0);
    }
    // Always enforce mute state immediately before toggling play
    enforceVideoAudioElement();
    onPlayingChange(!isPlaying);
  };

  const handleJumpStart = () => {
    if (items.length === 0) return;
    seekToTime(0);
  };

  const handlePrevShot = () => {
    const prev = getPrevClipBoundary(project.shots, playheadRef.current);
    if (!prev) return;
    seekToTime(prev.timeSec);
  };

  const handleNextShot = () => {
    const next = getNextClipBoundary(project.shots, playheadRef.current);
    if (!next) return;
    seekToTime(next.timeSec);
    if (next.reachedEnd) {
      onPlayingChange(false);
    }
  };

  const isPortrait = (ratio: EditorAspectRatio) => ratio === "9:16";

  // Live visual transition style (fade-black, flash-white, crossfade, slide-left/right, zoom-in)
  const { videoVisualStyle, flashWhiteOpacity } = React.useMemo<{
    videoVisualStyle: React.CSSProperties;
    flashWhiteOpacity: number;
  }>(() => {
    if (!activeItem) return { videoVisualStyle: {}, flashWhiteOpacity: 0 };
    const shot = activeItem.shot;
    const cssFilter = buildCssFilter(shot);
    const localTime = Math.max(0, currentTimeSec - activeItem.timelineStartSec);
    const dur = activeItem.effectiveDurationSec;

    let opacity = hideVideoTrack ? 0 : 1;
    let translateXPercent = 0;
    let scaleVal = 1;
    let whiteFlash = 0;

    if (!hideVideoTrack && previousItem) {
      const prevTrans = getShotTransitionOut(previousItem.shot);
      const inDur = Math.min(
        getShotTransitionDuration(previousItem.shot),
        dur * 0.45
      );
      if (inDur > 0 && localTime < inDur) {
        const inProgress = Math.max(0, Math.min(1, localTime / inDur));
        if (prevTrans === "fade-black") {
          opacity = Math.min(opacity, inProgress);
        } else if (prevTrans === "flash-white") {
          whiteFlash = Math.max(whiteFlash, (1 - inProgress) * 0.92);
        } else if (prevTrans === "crossfade") {
          opacity = Math.min(opacity, 0.2 + inProgress * 0.8);
        } else if (prevTrans === "slide-left") {
          translateXPercent = (1 - inProgress) * 100;
        } else if (prevTrans === "slide-right") {
          translateXPercent = -(1 - inProgress) * 100;
        } else if (prevTrans === "zoom-in") {
          scaleVal = 1.25 - inProgress * 0.25;
        }
      }
    }

    const transOut = getShotTransitionOut(shot);
    if (!hideVideoTrack && transOut !== "none") {
      const outDur = Math.min(getShotTransitionDuration(shot), dur * 0.45);
      const remaining = dur - localTime;
      if (outDur > 0 && remaining >= 0 && remaining < outDur) {
        const progress = 1 - remaining / outDur;
        if (transOut === "fade-black") {
          opacity = Math.min(opacity, Math.max(0, 1 - progress));
        } else if (transOut === "flash-white") {
          whiteFlash = Math.max(whiteFlash, progress * 0.92);
        } else if (transOut === "crossfade") {
          opacity = Math.min(opacity, Math.max(0.15, 1 - progress * 0.85));
        } else if (transOut === "slide-left") {
          translateXPercent = -progress * 100;
          opacity = Math.min(opacity, Math.max(0.4, 1 - progress * 0.5));
        } else if (transOut === "slide-right") {
          translateXPercent = progress * 100;
          opacity = Math.min(opacity, Math.max(0.4, 1 - progress * 0.5));
        } else if (transOut === "zoom-in") {
          scaleVal = 1 + progress * 0.35;
          opacity = Math.min(opacity, Math.max(0.25, 1 - progress * 0.75));
        }
      }
    }

    const transforms: string[] = [];
    if (translateXPercent !== 0) {
      transforms.push(`translateX(${translateXPercent.toFixed(1)}%)`);
    }
    if (Math.abs(scaleVal - 1) > 0.005) {
      transforms.push(`scale(${scaleVal.toFixed(3)})`);
    }

    return {
      videoVisualStyle: {
        filter: cssFilter !== "none" ? cssFilter : undefined,
        opacity,
        transform: transforms.length > 0 ? transforms.join(" ") : undefined,
      },
      flashWhiteOpacity: whiteFlash,
    };
  }, [activeItem, previousItem, currentTimeSec, hideVideoTrack]);

  const activeTextOverlay = activeItem?.shot.textOverlay;
  const hasOverlayText =
    !hideTextTrack && Boolean(activeTextOverlay?.text?.trim());
  const activeSpeed = activeItem ? getShotSpeed(activeItem.shot) : 1;
  const activeFrameFit = activeItem?.shot.frameFit ?? "contain";
  const isMasterMuted = audioMixer.isMasterMuted;

  const isImageShot = activeItem?.shot.mediaType === "image";
  const fallbackPosterSrc = React.useMemo(() => {
    if (!activeItem) return undefined;
    if (activeItem.shot.thumbnailDataUrl) return activeItem.shot.thumbnailDataUrl;
    const cachedStrip = getCachedFilmstrip(activeItem.shot.id);
    return cachedStrip?.[0];
  }, [activeItem]);

  const renderVideoLayer = () => (
    <>
      {activeFrameFit === "blur-bg" && !hideVideoTrack && (
        (isImageShot ? activeImageSrc : fallbackPosterSrc) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={(isImageShot ? activeImageSrc : fallbackPosterSrc) ?? ""}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-110 blur-xl brightness-75"
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-800/80 via-slate-900 to-black blur-xl"
          />
        )
      )}
      {isImageShot && activeImageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activeImageSrc}
          alt={activeItem?.shot.title ?? "ภาพนิ่ง"}
          style={videoVisualStyle}
          className={cn(
            "relative z-[1] w-full h-full transition-none",
            activeFrameFit === "cover" ? "object-cover" : "object-contain"
          )}
        />
      ) : null}
      {/* Persistent Thumbnail Poster Layer behind <video> to prevent black flash during src switch / seek / 00:00 */}
      {!isImageShot && fallbackPosterSrc && !hideVideoTrack && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={fallbackPosterSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          style={videoVisualStyle}
          className={cn(
            "pointer-events-none select-none absolute inset-0 z-0 w-full h-full transition-none opacity-100",
            activeFrameFit === "cover" ? "object-cover" : "object-contain"
          )}
        />
      )}
      <video
        ref={videoRef}
        playsInline
        poster={fallbackPosterSrc}
        onLoadedData={() => setVideoFrameReady(true)}
        onPlaying={() => setVideoFrameReady(true)}
        onTimeUpdate={() => {
          if (videoRef.current && videoRef.current.readyState >= 2) {
            setVideoFrameReady(true);
          }
        }}
        style={{
          ...videoVisualStyle,
          opacity:
            !videoFrameReady && fallbackPosterSrc
              ? 0
              : videoVisualStyle.opacity,
        }}
        className={cn(
          "relative z-[1] w-full h-full transition-none",
          activeFrameFit === "cover" ? "object-cover" : "object-contain",
          isImageShot && "hidden"
        )}
      />
      {flashWhiteOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-white z-[5]"
          style={{ opacity: flashWhiteOpacity }}
        />
      )}
      {hideVideoTrack && (
        <div className="pointer-events-none absolute inset-0 z-[6] flex items-center justify-center p-4 bg-black/55">
          <span className="rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2 text-xs font-medium text-slate-200 text-center shadow-lg">
            ซ่อนแทร็กวิดีโอ (V1) อยู่ — แตะรูปตาเพื่อแสดงภาพ
          </span>
        </div>
      )}
    </>
  );

  // =========================================================================
  // Premiere-Style Full-Height Desktop Monitor
  // =========================================================================
  if (premiereDesktop) {
    return (
      <div
        data-tour="preview-player"
        className="h-full flex flex-col bg-[#0F141E] overflow-hidden"
      >
        <audio ref={voiceAudioRef} preload="auto" className="hidden" />

        {/* Panel Header */}
        <div className="h-8 px-3 border-b border-[#242933] bg-[#12151b] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-slate-300">
              จอพรีวิว
            </span>
            {activeItem && (
              <span className="rounded bg-[#1f2430] border border-[#2d3442] px-1.5 py-0.5 text-[10px] font-medium text-cyan-300 truncate max-w-[260px]">
                #{activeItem.index + 1} · {activeItem.shot.title}
                {activeSpeed !== 1 ? ` (${activeSpeed}x)` : ""}
                {previewSpeedMultiplier > 1 ? ` · พรีวิว ${previewSpeedMultiplier}x` : ""}
              </span>
            )}
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            {project.aspectRatio}
          </span>
        </div>

        {/* Letterboxed Dark Video Canvas */}
        <div className="flex-1 min-h-0 bg-[#0b0d11] flex items-center justify-center p-2.5 overflow-hidden">
          <div
            className={cn(
              "relative bg-black rounded-sm overflow-hidden border border-[#242933] flex items-center justify-center shadow-2xl",
              isPortrait(project.aspectRatio)
                ? "aspect-[9/16] h-full max-h-full"
                : "aspect-video max-h-full max-w-full w-auto h-full"
            )}
          >
            {activeItem ? (
              <>
                {renderVideoLayer()}

                {hasOverlayText && activeTextOverlay && (
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-x-3 flex justify-center z-10",
                      PREVIEW_TEXT_POS_CLASS[activeTextOverlay.position]
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[90%] rounded-lg font-semibold text-center whitespace-pre-wrap break-words leading-snug",
                        PREVIEW_TEXT_SIZE_CLASS[activeTextOverlay.fontSize]
                      )}
                      style={{
                        color: activeTextOverlay.color || "#ffffff",
                        backgroundColor: `rgba(0, 0, 0, ${Math.min(
                          1,
                          Math.max(0, activeTextOverlay.bgOpacity ?? 0.6)
                        )})`,
                        textShadow: "0 1px 4px rgba(0,0,0,0.85)",
                      }}
                    >
                      {activeTextOverlay.text}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center p-5 space-y-3.5 max-w-sm">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-white">
                    เริ่มตัดต่อใน 3 ขั้นตอน
                  </p>
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
                    <span className="text-sky-300 font-semibold">1. เพิ่มคลิปหรือรูป</span>
                    <span>→</span>
                    <span>2. ใส่เสียง/ข้อความ</span>
                    <span>→</span>
                    <span>3. ส่งออก MP4</span>
                  </div>
                </div>
                {onQuickAddClip ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 px-4 text-xs font-semibold bg-sky-300/20 hover:bg-sky-300/30 border border-sky-300/45 text-sky-100"
                    onClick={onQuickAddClip}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เพิ่มคลิปหรือรูป
                  </Button>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    อัปโหลดหรือดึงคลิปจากแผงคลังสื่อด้านซ้ายเพื่อเริ่มตัดต่อ
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Premiere-Style Transport Bar */}
        <div className="h-10 px-3 border-t border-[#242933] bg-[#12151b] flex items-center justify-between gap-2 shrink-0">
          {/* Left: Monospace Timecode */}
          <div className="text-[11px] font-mono tabular-nums text-cyan-300 shrink-0">
            {formatSmpteTimecode(currentTimeSec)}{" "}
            <span className="text-slate-500">
              / {formatSmpteTimecode(totalDurationSec)}
            </span>
          </div>

          {/* Center: Transport Controls */}
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-300 hover:text-white"
              disabled={items.length === 0}
              onClick={handleJumpStart}
              aria-label="กลับจุดเริ่มเรื่อง"
              title="เริ่มเรื่อง"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-300 hover:text-white"
              disabled={items.length === 0}
              onClick={handlePrevShot}
              aria-label="ช็อตก่อนหน้า"
              title="ช็อตก่อนหน้า"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="default"
              size="icon"
              className="h-7 w-10 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white"
              disabled={items.length === 0}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? "หยุดชั่วคราว (Space)" : "เล่น (Space)"}
              title={isPlaying ? "หยุด (Space)" : "เล่น (Space)"}
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 ml-0.5" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-300 hover:text-white"
              disabled={items.length === 0}
              onClick={handleNextShot}
              aria-label="ช็อตถัดไป"
              title="ช็อตถัดไป"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Right: Master Mute Button (Red when muted) */}
          <button
            type="button"
            onClick={onToggleMasterMute}
            aria-label={isMasterMuted ? "เปิดเสียงหลัก (M)" : "ปิดเสียงหลัก (M)"}
            title={isMasterMuted ? "ปิดเสียงหลักอยู่ — คลิกเพื่อเปิด (M)" : "ปิดเสียงหลัก (M)"}
            className={cn(
              "h-7 px-2.5 rounded-md border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
              isMasterMuted
                ? "border-rose-500/70 bg-rose-600/25 text-rose-200 hover:bg-rose-600/35"
                : "border-[#2a303c] bg-[#1a1e27] text-slate-300 hover:text-white hover:border-slate-600"
            )}
          >
            {isMasterMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                <span>ปิดเสียงอยู่</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>เสียงเปิด</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Compact Mobile / Standard Layout
  // =========================================================================
  return (
    <div
      data-tour="preview-player"
      className={cn(
        "border-white/[0.08] bg-[#0F141E]/90 overflow-hidden flex flex-col",
        compactMobile ? "border-b rounded-none" : "rounded-xl border"
      )}
    >
      <audio ref={voiceAudioRef} preload="auto" className="hidden" />

      <div
        className={cn(
          "relative bg-[#050811] flex items-center justify-center",
          compactMobile
            ? "p-2 h-[30vh] sm:h-[34vh] max-h-[34vh] sm:max-h-[38vh]"
            : "p-3 min-h-[240px] sm:min-h-[300px] lg:min-h-[340px]"
        )}
      >
        <div
          className={cn(
            "relative bg-black rounded-lg overflow-hidden border border-slate-800/90 flex items-center justify-center shadow-xl",
            compactMobile
              ? isPortrait(project.aspectRatio)
                ? "aspect-[9/16] h-full max-h-full"
                : "aspect-video h-full max-w-full"
              : isPortrait(project.aspectRatio)
                ? "aspect-[9/16] h-[300px] sm:h-[340px]"
                : "aspect-video w-full max-w-[600px]"
          )}
        >
          {activeItem ? (
            <>
              {renderVideoLayer()}

              {hasOverlayText && activeTextOverlay && (
                <div
                  className={cn(
                    "pointer-events-none absolute inset-x-3 flex justify-center z-10",
                    PREVIEW_TEXT_POS_CLASS[activeTextOverlay.position]
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[90%] rounded-lg font-semibold text-center whitespace-pre-wrap break-words leading-snug",
                      PREVIEW_TEXT_SIZE_CLASS[activeTextOverlay.fontSize]
                    )}
                    style={{
                      color: activeTextOverlay.color || "#ffffff",
                      backgroundColor: `rgba(0, 0, 0, ${Math.min(
                        1,
                        Math.max(0, activeTextOverlay.bgOpacity ?? 0.6)
                      )})`,
                      textShadow: "0 1px 4px rgba(0,0,0,0.85)",
                    }}
                  >
                    {activeTextOverlay.text}
                  </div>
                </div>
              )}

              <div className="absolute top-1.5 left-1.5 rounded-md bg-black/70 backdrop-blur-xs px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-slate-200 border border-slate-700/70 max-w-[65%] truncate">
                #{activeItem.index + 1} · {activeItem.shot.title}
                {activeSpeed !== 1 ? ` (${activeSpeed}x)` : ""}
              </div>
            </>
          ) : (
            <div className="text-center p-4 space-y-3 max-w-xs">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">
                  เริ่มตัดต่อใน 3 ขั้นตอน
                </p>
                <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-slate-400 flex-wrap">
                  <span className="text-sky-300 font-semibold">1. เพิ่มคลิปหรือรูป</span>
                  <span>→</span>
                  <span>2. ใส่เสียง/ข้อความ</span>
                  <span>→</span>
                  <span>3. ส่งออก MP4</span>
                </div>
              </div>
              {onQuickAddClip ? (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-[40px] px-4 text-xs font-semibold bg-sky-300/20 hover:bg-sky-300/30 border border-sky-300/45 text-sky-100"
                  onClick={onQuickAddClip}
                >
                  <Plus className="h-4 w-4" />
                  เพิ่มคลิปหรือรูป
                </Button>
              ) : (
                <p className="text-[11px] text-slate-500">
                  แตะ &ldquo;+ คลิป&rdquo; ด้านล่างเพื่อเริ่มตัดต่อ
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact Mobile Playback Row */}
      <div className="border-t border-slate-800/90 bg-slate-950/90 px-3 py-1.5 space-y-1">
        <input
          type="range"
          aria-label="เลื่อนเวลาพรีวิว"
          min={0}
          max={Math.max(0.1, totalDurationSec)}
          step={0.05}
          value={Math.min(currentTimeSec, Math.max(0.1, totalDurationSec))}
          disabled={items.length === 0}
          onChange={(e) => seekToTime(parseFloat(e.target.value))}
          className="w-full accent-blue-500 h-2 cursor-pointer block touch-none"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-slate-300 tabular-nums">
            {formatTimecode(currentTimeSec)}{" "}
            <span className="text-slate-500">
              / {formatTimecode(totalDurationSec)}
            </span>
          </span>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              disabled={items.length === 0}
              onClick={handlePrevShot}
              aria-label="ช็อตก่อนหน้า"
            >
              <SkipBack className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="default"
              size="icon"
              className="h-9 w-11 rounded-full"
              disabled={items.length === 0}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? "หยุดชั่วคราว" : "เล่นพรีวิว"}
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 ml-0.5" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              disabled={items.length === 0}
              onClick={handleNextShot}
              aria-label="ช็อตถัดไป"
            >
              <SkipForward className="h-4 w-4" />
            </Button>
          </div>

          <button
            type="button"
            onClick={onToggleMasterMute}
            aria-label={isMasterMuted ? "เปิดเสียงพรีวิว" : "ปิดเสียงพรีวิว"}
            className={cn(
              "min-h-[36px] min-w-[40px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
              isMasterMuted
                ? "border-rose-500/70 bg-rose-600/30 text-rose-100 hover:bg-rose-600/40"
                : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
            )}
          >
            {isMasterMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>ปิดเสียง</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>เปิดเสียง</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
