"use client";

import * as React from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Film,
  Maximize2,
  Mic,
  MousePointer2,
  Music,
  Scissors,
  SkipBack,
  Sliders,
  Trash2,
  Type,
  Volume2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  AudioAsset,
  EditorProject,
  EditorShot,
  EditorTrackAudio,
} from "@/types/studio";
import {
  computeTimelineLayout,
  formatTimecode,
  getShotSpeed,
  pixelToTime,
} from "@/lib/video/media-helpers";
import {
  getShotTransitionDuration,
  getShotTransitionOut,
  getTransitionLabelTh,
} from "@/lib/video/effects";
import type {
  AudioTrackKey,
  EditorAudioMixerState,
} from "@/lib/audio/mixer-state";
import {
  decodeWaveformPeaks,
  getCachedWaveformPeaks,
} from "@/lib/audio/waveform";
import { cn } from "@/lib/utils";
import type { TimelineDensity } from "@/hooks/use-editor-workspace-prefs";
import { AudioVuMeter } from "./audio-vu-meter";
import { V1FilmstripBackdrop } from "./v1-filmstrip-backdrop";
import {
  computeFitPixelsPerSecond,
  pruneFilmstripCache,
} from "@/lib/video/filmstrip";

const DESKTOP_MIN_PX_PER_SEC = 4;
const DESKTOP_MAX_PX_PER_SEC = 140;

function WaveformBars({
  cacheKey,
  blob,
  muted,
}: {
  cacheKey: string;
  blob?: Blob;
  muted?: boolean;
}) {
  const [peaks, setPeaks] = React.useState<number[]>(
    () => getCachedWaveformPeaks(cacheKey) ?? []
  );

  React.useEffect(() => {
    let active = true;
    const cached = getCachedWaveformPeaks(cacheKey);
    if (cached) {
      setPeaks(cached);
      return;
    }
    if (!blob) return;
    void decodeWaveformPeaks(cacheKey, blob, 48).then((decoded) => {
      if (active) setPeaks(decoded);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, blob]);

  if (peaks.length === 0) return null;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${peaks.length * 2} 24`}
      preserveAspectRatio="none"
      className={cn(
        "absolute inset-0 w-full h-full pointer-events-none",
        muted ? "opacity-25" : "opacity-55"
      )}
    >
      {peaks.map((peak, i) => {
        const barH = Math.max(2, peak * 20);
        const y = (24 - barH) / 2;
        return (
          <rect
            key={i}
            x={i * 2}
            y={y}
            width={1.3}
            height={barH}
            rx={0.5}
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

export type TimelineTrackId = "v2" | "v1" | "a1" | "a2" | "a3";

export interface TimelineZoomCommand {
  nonce: number;
  type: "in" | "out" | "fit";
}

export interface TimelineFocusSignal {
  nonce: number;
  targetTimeSec: number;
  targetLane: TimelineTrackId;
  highlightItemId: string;
}

interface TimelinePanelProps {
  project: EditorProject;
  selectedShotId: string | null;
  selectedTrackId: string | null;
  audioAssetMap: Map<string, AudioAsset>;
  mediaBlobMap?: Map<string, Blob>;
  currentTimeSec: number;
  isPlaying: boolean;
  audioMixer: EditorAudioMixerState;
  hideVideoTrack: boolean;
  hideTextTrack: boolean;
  vuLeft: number;
  vuRight: number;
  showVuMeter?: boolean;
  density?: TimelineDensity;
  showEditShotButton?: boolean;
  focusedTrack?: TimelineTrackId;
  activeTool?: "select" | "razor";
  zoomCommand?: TimelineZoomCommand | null;
  focusSignal?: TimelineFocusSignal | null;
  highlightedItemId?: string | null;
  onFocusTrack?: (track: TimelineTrackId) => void;
  onActiveToolChange?: (tool: "select" | "razor") => void;
  onOpenShotInspector?: () => void;
  onSeek: (timeSec: number) => void;
  onSelectShot: (shotId: string) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onSelectTrack: (trackId: string | null) => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onSplitAtPlayhead: () => void;
  onOpenSeamTransition?: (seamIndex: number) => void;
  onDuplicateSelectedShot: () => void;
  onDeleteSelectedItem: () => void;
  onAddMusicQuick: () => void;
  onToggleTrackMute: (key: AudioTrackKey) => void;
  onToggleTrackSolo: (key: AudioTrackKey) => void;
  onToggleVideoTrackVisibility: () => void;
  onToggleTextTrackVisibility: () => void;
}

export function TimelinePanel({
  project,
  selectedShotId,
  selectedTrackId,
  audioAssetMap,
  mediaBlobMap,
  currentTimeSec,
  isPlaying,
  audioMixer,
  hideVideoTrack,
  hideTextTrack,
  vuLeft,
  vuRight,
  showVuMeter = true,
  density = "normal",
  showEditShotButton = false,
  focusedTrack = "v1",
  activeTool: controlledActiveTool,
  zoomCommand = null,
  focusSignal = null,
  highlightedItemId = null,
  onFocusTrack,
  onActiveToolChange,
  onOpenShotInspector,
  onSeek,
  onSelectShot,
  onSelectShotAndSeek,
  onSelectTrack,
  onUpdateShot,
  onSplitAtPlayhead,
  onOpenSeamTransition,
  onDuplicateSelectedShot,
  onDeleteSelectedItem,
  onAddMusicQuick,
  onToggleTrackMute,
  onToggleTrackSolo,
  onToggleVideoTrackVisibility,
  onToggleTextTrackVisibility,
}: TimelinePanelProps) {
  const [pxPerSec, setPxPerSec] = React.useState(64);
  const [internalTool, setInternalTool] = React.useState<"select" | "razor">(
    "select"
  );
  const activeTool = controlledActiveTool ?? internalTool;
  const setActiveTool = React.useCallback(
    (next: "select" | "razor") => {
      setInternalTool(next);
      onActiveToolChange?.(next);
    },
    [onActiveToolChange]
  );
  const lanesContainerRef = React.useRef<HTMLDivElement | null>(null);
  const headerScrollRef = React.useRef<HTMLDivElement | null>(null);
  const rulerRef = React.useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = React.useRef(false);

  const handleLanesScroll = React.useCallback(() => {
    if (headerScrollRef.current && lanesContainerRef.current) {
      headerScrollRef.current.scrollTop = lanesContainerRef.current.scrollTop;
    }
  }, []);

  const { items, totalDurationSec } = React.useMemo(
    () => computeTimelineLayout(project.shots),
    [project.shots]
  );

  const displayDurationSec = Math.max(15, Math.ceil(totalDurationSec + 4));
  const timelineWidthPx = Math.max(
    760,
    Math.round(displayDurationSec * pxPerSec)
  );

  const rulerTicks = React.useMemo(() => {
    const step =
      pxPerSec >= 90 ? 1 : pxPerSec >= 45 ? 2 : pxPerSec >= 18 ? 5 : pxPerSec >= 9 ? 10 : 15;
    const ticks: number[] = [];
    for (let t = 0; t <= displayDurationSec; t += step) {
      ticks.push(t);
    }
    return ticks;
  }, [displayDurationSec, pxPerSec]);

  // Clean up filmstrip cache when shots are deleted
  React.useEffect(() => {
    pruneFilmstripCache(project.shots.map((s) => s.id));
  }, [project.shots]);

  const seekFromClientX = React.useCallback(
    (clientX: number, targetEl?: HTMLElement) => {
      const scrollEl = lanesContainerRef.current;
      if (scrollEl) {
        const rect = scrollEl.getBoundingClientRect();
        const sec = pixelToTime(
          clientX,
          rect.left,
          scrollEl.scrollLeft,
          pxPerSec,
          totalDurationSec
        );
        onSeek(sec);
        return;
      }
      if (!targetEl) return;
      const rect = targetEl.getBoundingClientRect();
      const sec = pixelToTime(clientX, rect.left, 0, pxPerSec, totalDurationSec);
      onSeek(sec);
    },
    [pxPerSec, totalDurationSec, onSeek]
  );

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isScrubbingRef.current = true;
    seekFromClientX(e.clientX, e.currentTarget);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    seekFromClientX(e.clientX, e.currentTarget);
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isScrubbingRef.current) {
      isScrubbingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  // Drag left/right edge trim handles directly on V1 clip blocks
  const startEdgeTrim = (
    e: React.PointerEvent,
    shot: EditorShot,
    edge: "start" | "end"
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const initialTrimStart = shot.trimStartSec;
    const initialTrimEnd = shot.trimEndSec;
    const speed = getShotSpeed(shot);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const deltaTimelineSec = dx / pxPerSec;
      const deltaSourceSec = deltaTimelineSec * speed;

      if (edge === "start") {
        const maxStart = Math.max(0, initialTrimEnd - 0.2);
        const nextStart =
          Math.round(
            Math.max(0, Math.min(maxStart, initialTrimStart + deltaSourceSec)) *
              10
          ) / 10;
        onUpdateShot(shot.id, { trimStartSec: nextStart });
      } else {
        const minEnd = Math.min(shot.durationSec, initialTrimStart + 0.2);
        const nextEnd =
          Math.round(
            Math.max(
              minEnd,
              Math.min(shot.durationSec, initialTrimEnd + deltaSourceSec)
            ) * 10
          ) / 10;
        onUpdateShot(shot.id, { trimEndSec: nextEnd });
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleFitToScreen = React.useCallback(() => {
    const containerW = lanesContainerRef.current?.clientWidth ?? 800;
    const computed = computeFitPixelsPerSecond(
      totalDurationSec,
      containerW,
      DESKTOP_MIN_PX_PER_SEC,
      DESKTOP_MAX_PX_PER_SEC
    );
    setPxPerSec(computed);
    if (lanesContainerRef.current) {
      lanesContainerRef.current.scrollLeft = 0;
    }
  }, [totalDurationSec]);

  React.useEffect(() => {
    if (!zoomCommand) return;
    if (zoomCommand.type === "in") {
      setPxPerSec((p) => Math.min(DESKTOP_MAX_PX_PER_SEC, p + 12));
    } else if (zoomCommand.type === "out") {
      setPxPerSec((p) => Math.max(DESKTOP_MIN_PX_PER_SEC, p - 12));
    } else if (zoomCommand.type === "fit") {
      handleFitToScreen();
    }
  }, [zoomCommand, handleFitToScreen]);

  const bgmOnlyTracks: EditorTrackAudio[] = project.bgmTracks.filter(
    (t) => t.trackType === "bgm"
  );
  const sfxOnlyTracks: EditorTrackAudio[] = project.bgmTracks.filter(
    (t) => t.trackType === "sfx"
  );

  // Explicit shared pixel row heights applied identically to left Track Headers & right Track Lanes
  const isCompact = density === "compact";
  const RULER_H = 28;
  const V2_H = isCompact ? 28 : 32;
  const V1_H = isCompact ? 52 : 64;
  const A1_H = isCompact ? 36 : 44;
  const A2_H = isCompact ? 36 : 44;
  const A3_H = isCompact ? 36 : 44;
  const TOTAL_LANES_H = RULER_H + V2_H + V1_H + A1_H + A2_H + A3_H;

  // Smoothly scroll timeline horizontally to playhead/target time & vertically to target track
  React.useEffect(() => {
    if (!focusSignal || !lanesContainerRef.current) return;
    const container = lanesContainerRef.current;
    const targetX = focusSignal.targetTimeSec * pxPerSec;
    const desiredLeft = Math.max(0, targetX - container.clientWidth * 0.35);

    const laneTopMap: Record<TimelineFocusSignal["targetLane"], number> = {
      v2: RULER_H,
      v1: RULER_H + V2_H,
      a1: RULER_H + V2_H + V1_H,
      a2: RULER_H + V2_H + V1_H + A1_H,
      a3: RULER_H + V2_H + V1_H + A1_H + A2_H,
    };
    const laneTop = laneTopMap[focusSignal.targetLane];
    const desiredTop = Math.max(0, laneTop - container.clientHeight * 0.4);

    if (typeof container.scrollTo === "function") {
      container.scrollTo({
        left: desiredLeft,
        top: desiredTop,
        behavior: "smooth",
      });
    } else {
      container.scrollLeft = desiredLeft;
      container.scrollTop = desiredTop;
    }
  }, [focusSignal, pxPerSec, RULER_H, V2_H, V1_H, A1_H, A2_H]);

  const renderMuteSoloButtons = (trackKey: AudioTrackKey) => {
    const isMuted = audioMixer.trackMuted[trackKey];
    const isSolo = audioMixer.trackSolo[trackKey];
    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onToggleTrackMute(trackKey)}
          title={isMuted ? "ยกเลิกปิดเสียงแทร็กนี้" : "ปิดเสียงแทร็กนี้ (Mute)"}
          className={cn(
            "h-5 w-5 rounded text-[10px] font-bold transition-colors cursor-pointer",
            isMuted
              ? "bg-rose-600 text-white"
              : "bg-[#1e232d] text-slate-400 hover:text-white"
          )}
        >
          M
        </button>
        <button
          type="button"
          onClick={() => onToggleTrackSolo(trackKey)}
          title={isSolo ? "ยกเลิกฟังเฉพาะแทร็กนี้" : "ฟังเฉพาะแทร็กนี้ (Solo)"}
          className={cn(
            "h-5 w-5 rounded text-[10px] font-bold transition-colors cursor-pointer",
            isSolo
              ? "bg-amber-500 text-slate-950"
              : "bg-[#1e232d] text-slate-400 hover:text-white"
          )}
        >
          S
        </button>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col bg-[#161920] overflow-hidden select-none">
      {/* Timeline Toolbar (h-9) */}
      <div className="h-9 px-2.5 border-b border-[#242933] bg-[#12151b] flex items-center justify-between gap-2 shrink-0">
        {/* Left: NLE Tools */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTool("select")}
            title="เครื่องมือเลือก (V)"
            className={cn(
              "h-7 px-2 rounded text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer",
              activeTool === "select"
                ? "bg-cyan-600/25 text-cyan-200 border border-cyan-500/40"
                : "text-slate-400 hover:text-white hover:bg-[#1e232d] border border-transparent"
            )}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            <span>เลือก (V)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTool("razor");
              onSplitAtPlayhead();
            }}
            disabled={items.length === 0}
            title="ตัดแบ่งช็อตที่ตำแหน่งหัวอ่าน (C)"
            className={cn(
              "h-7 px-2 rounded text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40",
              activeTool === "razor"
                ? "bg-cyan-600/25 text-cyan-200 border border-cyan-500/40"
                : "text-slate-300 hover:text-white hover:bg-[#1e232d] border border-transparent"
            )}
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>ตัดแบ่งที่หัวอ่าน (C)</span>
          </button>

          <div className="w-px h-4 bg-[#242933] mx-1" />

          <button
            type="button"
            disabled={!selectedShotId}
            onClick={onDuplicateSelectedShot}
            title="ทำซ้ำช็อตที่เลือก"
            className="h-7 px-2 rounded text-[11px] text-slate-300 hover:text-white hover:bg-[#1e232d] flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>ทำซ้ำ</span>
          </button>

          <button
            type="button"
            disabled={!selectedShotId && !selectedTrackId}
            onClick={onDeleteSelectedItem}
            title="ลบรายการที่เลือก (Delete)"
            className="h-7 px-2 rounded text-[11px] text-slate-300 hover:text-rose-300 hover:bg-rose-950/30 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{selectedTrackId ? "ลบแทร็กเสียง" : "ลบช็อต"}</span>
          </button>

          <button
            type="button"
            onClick={onAddMusicQuick}
            title="จัดการหรือเพิ่มเพลง BGM / SFX"
            className="h-7 px-2 rounded text-[11px] text-emerald-300 hover:bg-emerald-950/30 flex items-center gap-1 cursor-pointer"
          >
            <Music className="h-3.5 w-3.5" />
            <span>แยก/เพิ่มเพลง</span>
          </button>

          {showEditShotButton && onOpenShotInspector && (
            <button
              type="button"
              disabled={!selectedShotId}
              onClick={onOpenShotInspector}
              title="เปิดแผงปรับแต่งช็อตที่เลือก"
              className="h-7 px-2.5 rounded bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-[11px] font-medium text-cyan-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>ปรับแต่งช็อต</span>
            </button>
          )}
        </div>

        {/* Right: Jump 00:00 + Zoom Controls + Fit + Total Duration */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSeek(0);
              if (lanesContainerRef.current) {
                lanesContainerRef.current.scrollLeft = 0;
              }
            }}
            title="ข้ามหัวอ่านกลับไปที่ 00:00"
            className="h-6 px-2 rounded bg-[#1d222c] hover:bg-[#2a3140] text-[10px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <SkipBack className="h-3 w-3" />
            00:00
          </button>
          <span className="text-[11px] font-mono text-slate-400 mr-1">
            รวม {formatTimecode(totalDurationSec)}
          </span>
          <button
            type="button"
            onClick={() =>
              setPxPerSec((p) => Math.max(DESKTOP_MIN_PX_PER_SEC, p - 10))
            }
            aria-label="ซูมออกไทม์ไลน์"
            className="h-6 w-6 rounded bg-[#1d222c] hover:bg-[#2a3140] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            aria-label="ระดับการซูมไทม์ไลน์"
            min={DESKTOP_MIN_PX_PER_SEC}
            max={DESKTOP_MAX_PX_PER_SEC}
            step={2}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-20 accent-cyan-500 h-1 cursor-pointer"
          />
          <button
            type="button"
            onClick={() =>
              setPxPerSec((p) => Math.min(DESKTOP_MAX_PX_PER_SEC, p + 10))
            }
            aria-label="ซูมเข้าไทม์ไลน์"
            className="h-6 w-6 rounded bg-[#1d222c] hover:bg-[#2a3140] flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitToScreen}
            title="ปรับซูมให้พอดีหน้าจอ"
            className="h-6 px-2 rounded bg-[#1d222c] hover:bg-[#2a3140] text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="h-3 w-3" />
            พอดีจอ
          </button>
        </div>
      </div>

      {/* 3-Column Timeline Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Fixed Track Headers (w-36, synced vertical scroll with Track Lanes) */}
        <div
          ref={headerScrollRef}
          className="w-36 shrink-0 border-r border-[#242933] bg-[#12151b] flex flex-col overflow-hidden"
        >
          {/* Ruler Header Spacer */}
          <div
            style={{ height: `${RULER_H}px` }}
            className="box-border border-b border-[#242933] px-2.5 flex items-center text-[10px] font-mono text-slate-500 shrink-0"
          >
            เวลา (MM:SS)
          </div>

          {/* V2: Text */}
          <div
            onClick={() => onFocusTrack?.("v2")}
            style={{ height: `${V2_H}px` }}
            className={cn(
              "box-border border-b border-[#242933] px-2 flex items-center justify-between gap-1 shrink-0 overflow-hidden cursor-pointer transition-colors",
              focusedTrack === "v2"
                ? "border-l-2 border-l-cyan-400 bg-[#1a2230]"
                : "border-l-2 border-l-transparent hover:bg-[#171b24]"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-purple-300">
              <Type className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">V2 · ข้อความ</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleTextTrackVisibility();
              }}
              title={hideTextTrack ? "แสดงแทร็กข้อความ (H)" : "ซ่อนแทร็กข้อความ (H)"}
              className={cn(
                "h-5 w-5 rounded flex items-center justify-center cursor-pointer",
                hideTextTrack
                  ? "text-slate-600 bg-[#1a1e27]"
                  : "text-purple-300 hover:bg-[#1e232d]"
              )}
            >
              {hideTextTrack ? (
                <EyeOff className="h-3 w-3" />
              ) : (
                <Eye className="h-3 w-3" />
              )}
            </button>
          </div>

          {/* V1: Video */}
          <div
            onClick={() => onFocusTrack?.("v1")}
            style={{ height: `${V1_H}px` }}
            className={cn(
              "box-border border-b border-[#242933] px-2 flex items-center justify-between gap-1 shrink-0 overflow-hidden cursor-pointer transition-colors",
              focusedTrack === "v1"
                ? "border-l-2 border-l-cyan-400 bg-[#1a2230]"
                : "border-l-2 border-l-transparent hover:bg-[#171b24]"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-cyan-300">
              <Film className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">V1 · วิดีโอ</span>
            </div>
            <div
              className="flex items-center gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={onToggleVideoTrackVisibility}
                title={hideVideoTrack ? "แสดงแทร็กวิดีโอ (H)" : "ซ่อนแทร็กวิดีโอ (H)"}
                className={cn(
                  "h-5 w-5 rounded flex items-center justify-center cursor-pointer",
                  hideVideoTrack
                    ? "text-slate-600 bg-[#1a1e27]"
                    : "text-cyan-300 hover:bg-[#1e232d]"
                )}
              >
                {hideVideoTrack ? (
                  <EyeOff className="h-3 w-3" />
                ) : (
                  <Eye className="h-3 w-3" />
                )}
              </button>
              {renderMuteSoloButtons("v1Audio")}
            </div>
          </div>

          {/* A1: Voiceover */}
          <div
            onClick={() => onFocusTrack?.("a1")}
            style={{ height: `${A1_H}px` }}
            className={cn(
              "box-border border-b border-[#242933] px-2 flex items-center justify-between gap-1 shrink-0 overflow-hidden cursor-pointer transition-colors",
              focusedTrack === "a1"
                ? "border-l-2 border-l-cyan-400 bg-[#1a2230]"
                : "border-l-2 border-l-transparent hover:bg-[#171b24]"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-teal-300">
              <Mic className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">A1 · พากย์</span>
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              {renderMuteSoloButtons("a1Voice")}
            </div>
          </div>

          {/* A2: BGM */}
          <div
            onClick={() => onFocusTrack?.("a2")}
            style={{ height: `${A2_H}px` }}
            className={cn(
              "box-border border-b border-[#242933] px-2 flex items-center justify-between gap-1 shrink-0 overflow-hidden cursor-pointer transition-colors",
              focusedTrack === "a2"
                ? "border-l-2 border-l-cyan-400 bg-[#1a2230]"
                : "border-l-2 border-l-transparent hover:bg-[#171b24]"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-emerald-300">
              <Music className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">A2 · BGM</span>
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              {renderMuteSoloButtons("a2Bgm")}
            </div>
          </div>

          {/* A3: SFX */}
          <div
            onClick={() => onFocusTrack?.("a3")}
            style={{ height: `${A3_H}px` }}
            className={cn(
              "box-border px-2 flex items-center justify-between gap-1 shrink-0 overflow-hidden cursor-pointer transition-colors",
              focusedTrack === "a3"
                ? "border-l-2 border-l-cyan-400 bg-[#1a2230]"
                : "border-l-2 border-l-transparent hover:bg-[#171b24]"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-teal-200">
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">A3 · SFX</span>
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              {renderMuteSoloButtons("a3Sfx")}
            </div>
          </div>
        </div>

        {/* Center Scrollable Time-Scaled Tracks */}
        <div
          ref={lanesContainerRef}
          onScroll={handleLanesScroll}
          className="flex-1 min-w-0 overflow-x-auto overflow-y-auto bg-[#0f1115]"
        >
          <div
            className="relative flex flex-col"
            style={{ width: `${timelineWidthPx}px`, minHeight: `${TOTAL_LANES_H}px` }}
          >
            {/* Time Ruler (Click or Drag to scrub playhead) */}
            <div
              ref={rulerRef}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              style={{ height: `${RULER_H}px` }}
              className="sticky top-0 z-20 box-border border-b border-[#242933] bg-[#141820] cursor-ew-resize shrink-0"
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 border-l border-[#2a303c] pl-1 text-[10px] font-mono text-slate-400 flex items-center pointer-events-none"
                  style={{ left: `${t * pxPerSec}px` }}
                >
                  {formatTimecode(t)}
                </div>
              ))}
            </div>

            {/* V2: Text Overlay Lane */}
            <div
              onClick={(e) => seekFromClientX(e.clientX, e.currentTarget)}
              style={{ height: `${V2_H}px` }}
              className={cn(
                "relative box-border border-b border-[#1d222b] bg-[#11141a] shrink-0 overflow-hidden",
                hideTextTrack && "opacity-35"
              )}
            >
              {items.map((item) => {
                const text = item.shot.textOverlay?.text?.trim();
                if (!text) return null;
                const leftPx = item.timelineStartSec * pxPerSec;
                const widthPx = Math.max(36, item.effectiveDurationSec * pxPerSec);
                const isSelected = item.shot.id === selectedShotId;
                return (
                  <button
                    key={`v2-${item.shot.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTrack(null);
                      onSelectShotAndSeek(item.shot.id);
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "absolute top-1.5 bottom-1.5 rounded border px-2 text-left overflow-hidden cursor-pointer transition-colors",
                      isSelected
                        ? "border-purple-300 bg-purple-600/45 text-white"
                        : "border-purple-500/50 bg-purple-700/30 text-purple-100 hover:bg-purple-600/40"
                    )}
                  >
                    <span className="text-[10px] font-medium truncate block">
                      {text}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* V1: Video Shots Lane (Thumbnails + Edge Trim Handles) */}
            <div
              onClick={(e) => seekFromClientX(e.clientX, e.currentTarget)}
              style={{ height: `${V1_H}px` }}
              className={cn(
                "relative box-border border-b border-[#1d222b] bg-[#101319] shrink-0 overflow-hidden",
                hideVideoTrack && "opacity-35"
              )}
            >
              {items.map((item) => {
                const leftPx = item.timelineStartSec * pxPerSec;
                const widthPx = Math.max(40, item.effectiveDurationSec * pxPerSec);
                const isSelected = item.shot.id === selectedShotId && !selectedTrackId;
                const isHighlighted = item.shot.id === highlightedItemId;
                const speed = getShotSpeed(item.shot);
                const trans = getShotTransitionOut(item.shot);

                return (
                  <div
                    key={item.shot.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTrack(null);
                      if (activeTool === "razor") {
                        seekFromClientX(
                          e.clientX,
                          e.currentTarget.parentElement as HTMLElement
                        );
                        onSelectShot(item.shot.id);
                      } else {
                        onSelectShotAndSeek(item.shot.id);
                      }
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "group absolute top-1.5 bottom-1.5 rounded-md border overflow-hidden cursor-pointer flex items-stretch transition-all",
                      isHighlighted &&
                        "ring-2 ring-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.7)] animate-pulse z-20",
                      isSelected
                        ? "border-cyan-400 bg-cyan-950/60 ring-1 ring-cyan-400/50 z-10"
                        : "border-blue-500/45 bg-[#192338] hover:border-blue-400"
                    )}
                  >
                    {/* Left Trim Handle */}
                    <div
                      role="slider"
                      aria-label={`ตัดหัวช็อต ${item.shot.title}`}
                      aria-valuenow={item.shot.trimStartSec}
                      onPointerDown={(e) => startEdgeTrim(e, item.shot, "start")}
                      title="ลากเพื่อตัดจุดเริ่มต้นคลิป"
                      className="w-2 shrink-0 bg-cyan-400/20 hover:bg-cyan-400/80 cursor-ew-resize z-20 transition-colors"
                    />

                    {/* Filmstrip Backdrop + Label */}
                    <div className="relative flex-1 min-w-0 overflow-hidden flex items-center px-1.5 gap-1.5">
                      <V1FilmstripBackdrop
                        shot={item.shot}
                        videoBlob={
                          item.shot.mediaAssetId
                            ? mediaBlobMap?.get(item.shot.mediaAssetId)
                            : undefined
                        }
                      />
                      <div className="relative z-10 min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-cyan-200 shrink-0">
                            #{item.index + 1}
                          </span>
                          <span className="text-[11px] font-medium text-white truncate">
                            {item.shot.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[9px] font-mono text-slate-300">
                          <span>{item.effectiveDurationSec.toFixed(1)}s</span>
                          {speed !== 1 && (
                            <span className="rounded bg-cyan-500/25 px-1 text-cyan-200">
                              {speed}x
                            </span>
                          )}
                          {item.shot.muted && (
                            <span className="text-rose-300">MUTE</span>
                          )}
                        </div>
                      </div>

                      {trans !== "none" && (
                        <span
                          title={`ทรานซิชัน: ${trans}`}
                          className="relative z-10 h-4 px-1 rounded bg-purple-500/35 border border-purple-400/50 text-[9px] text-purple-100 flex items-center gap-0.5 shrink-0"
                        >
                          <Wand2 className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>

                    {/* Right Trim Handle */}
                    <div
                      role="slider"
                      aria-label={`ตัดท้ายช็อต ${item.shot.title}`}
                      aria-valuenow={item.shot.trimEndSec}
                      onPointerDown={(e) => startEdgeTrim(e, item.shot, "end")}
                      title="ลากเพื่อตัดจุดสิ้นสุดคลิป"
                      className="w-2 shrink-0 bg-cyan-400/20 hover:bg-cyan-400/80 cursor-ew-resize z-20 transition-colors"
                    />
                  </div>
                );
              })}

              {/* Clickable Scene Transition Connectors on every seam between clip[i] and clip[i+1] */}
              {onOpenSeamTransition &&
                items.slice(0, -1).map((item) => {
                  const trans = getShotTransitionOut(item.shot);
                  const dur = getShotTransitionDuration(item.shot);
                  const isActive = trans !== "none";
                  const seamLeftPx = item.timelineEndSec * pxPerSec;
                  const tooltip = isActive
                    ? `ฉากเชื่อม #${item.index + 1}→#${item.index + 2}: ${getTransitionLabelTh(trans)} · ${dur.toFixed(1)} วิ`
                    : `ฉากเชื่อม #${item.index + 1}→#${item.index + 2}: ตัดฉับ (คลิกเพื่อเพิ่มทรานซิชัน)`;
                  return (
                    <button
                      key={`seam-${item.shot.id}`}
                      type="button"
                      title={tooltip}
                      aria-label={tooltip}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSeamTransition(item.index);
                      }}
                      style={{ left: `${seamLeftPx}px` }}
                      className={cn(
                        "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 h-6 w-6 rounded-md border flex items-center justify-center text-[11px] font-bold shadow-md transition-transform hover:scale-110 cursor-pointer",
                        isActive
                          ? "border-cyan-300 bg-cyan-500 text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.65)]"
                          : "border-slate-500/80 bg-[#0f131b]/95 text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
                      )}
                    >
                      {isActive ? "⋈" : "|"}
                    </button>
                  );
                })}
            </div>

            {/* A1: Voiceover Lane (Emerald/Teal Waveform Bars) */}
            <div
              onClick={(e) => seekFromClientX(e.clientX, e.currentTarget)}
              style={{ height: `${A1_H}px` }}
              className="relative box-border border-b border-[#1d222b] bg-[#0e1217] shrink-0 overflow-hidden"
            >
              {items.map((item) => {
                if (!item.shot.voiceAssetId) return null;
                const voice = audioAssetMap.get(item.shot.voiceAssetId);
                const startSec =
                  item.timelineStartSec + Math.max(0, item.shot.voiceOffsetSec);
                const durSec = Math.max(
                  0.5,
                  voice?.durationSec || item.effectiveDurationSec
                );
                const leftPx = startSec * pxPerSec;
                const widthPx = Math.max(32, durSec * pxPerSec);
                const isSilenced =
                  audioMixer.isMasterMuted || audioMixer.trackMuted.a1Voice;
                const isHighlighted = highlightedItemId === `a1-${item.shot.id}`;

                return (
                  <button
                    key={`a1-${item.shot.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTrack(null);
                      onSelectShot(item.shot.id);
                      onSeek(startSec);
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "absolute top-1.5 bottom-1.5 rounded border px-2 text-left overflow-hidden cursor-pointer transition-all",
                      isHighlighted &&
                        "ring-2 ring-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.7)] animate-pulse z-20",
                      isSilenced
                        ? "border-slate-700 bg-slate-800/50 text-slate-400"
                        : "border-teal-400/80 bg-teal-600/70 text-teal-50 hover:bg-teal-600/85"
                    )}
                  >
                    <WaveformBars
                      cacheKey={item.shot.voiceAssetId}
                      blob={voice?.blob}
                      muted={isSilenced}
                    />
                    <span className="relative z-10 text-[10px] font-medium truncate block drop-shadow">
                      {voice?.name ?? "เสียงพากย์"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* A2: BGM Lane (Emerald/Teal Waveform Bars) */}
            <div
              onClick={(e) => seekFromClientX(e.clientX, e.currentTarget)}
              style={{ height: `${A2_H}px` }}
              className="relative box-border border-b border-[#1d222b] bg-[#0d1116] shrink-0 overflow-hidden"
            >
              {bgmOnlyTracks.map((track) => {
                const asset = audioAssetMap.get(track.audioAssetId);
                const baseDur = Math.max(
                  0.5,
                  track.trimEndSec - track.trimStartSec || asset?.durationSec || 5
                );
                const durSec = track.loop
                  ? Math.max(baseDur, Math.max(0.5, totalDurationSec - track.startTimeSec))
                  : baseDur;
                const leftPx = track.startTimeSec * pxPerSec;
                const widthPx = Math.max(36, durSec * pxPerSec);
                const isSelected = selectedTrackId === track.id;
                const isHighlighted = highlightedItemId === track.id;
                const isSilenced =
                  audioMixer.isMasterMuted ||
                  audioMixer.trackMuted.a2Bgm ||
                  track.muted;

                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTrack(track.id);
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "absolute top-1.5 bottom-1.5 rounded border px-2 text-left overflow-hidden cursor-pointer transition-all",
                      isHighlighted &&
                        "ring-2 ring-emerald-200 shadow-[0_0_16px_rgba(52,211,153,0.85)] animate-pulse z-20",
                      !isHighlighted && isSelected && "ring-2 ring-white/70",
                      isSilenced
                        ? "border-slate-700 bg-slate-800/50 text-slate-400 line-through"
                        : "border-emerald-400/80 bg-emerald-600/70 text-emerald-50 hover:bg-emerald-600/85"
                    )}
                  >
                    <WaveformBars
                      cacheKey={track.audioAssetId}
                      blob={asset?.blob}
                      muted={isSilenced}
                    />
                    <span className="relative z-10 text-[10px] font-medium truncate flex items-center gap-1 drop-shadow">
                      {track.loop && (
                        <span className="rounded bg-black/40 px-1 text-[9px] text-emerald-200 shrink-0">
                          ∞ วนลูป
                        </span>
                      )}
                      <span className="truncate">
                        {asset?.name ?? "เพลง BGM"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* A3: SFX Lane (Teal Waveform Bars) */}
            <div
              onClick={(e) => seekFromClientX(e.clientX, e.currentTarget)}
              style={{ height: `${A3_H}px` }}
              className="relative box-border bg-[#0c1015] shrink-0 overflow-hidden"
            >
              {sfxOnlyTracks.map((track) => {
                const asset = audioAssetMap.get(track.audioAssetId);
                const durSec = Math.max(
                  0.4,
                  track.trimEndSec - track.trimStartSec || asset?.durationSec || 1
                );
                const leftPx = track.startTimeSec * pxPerSec;
                const widthPx = Math.max(32, durSec * pxPerSec);
                const isSelected = selectedTrackId === track.id;
                const isHighlighted = highlightedItemId === track.id;
                const isSilenced =
                  audioMixer.isMasterMuted ||
                  audioMixer.trackMuted.a3Sfx ||
                  track.muted;

                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTrack(track.id);
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "absolute top-1.5 bottom-1.5 rounded border px-2 text-left overflow-hidden cursor-pointer transition-all",
                      isHighlighted &&
                        "ring-2 ring-teal-200 shadow-[0_0_16px_rgba(45,212,191,0.85)] animate-pulse z-20",
                      !isHighlighted && isSelected && "ring-2 ring-white/70",
                      isSilenced
                        ? "border-slate-700 bg-slate-800/50 text-slate-400 line-through"
                        : "border-teal-300/80 bg-teal-500/65 text-teal-50 hover:bg-teal-500/80"
                    )}
                  >
                    <WaveformBars
                      cacheKey={track.audioAssetId}
                      blob={asset?.blob}
                      muted={isSilenced}
                    />
                    <span className="relative z-10 text-[10px] font-medium truncate block drop-shadow">
                      {asset?.name ?? "SFX"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Continuous Playhead Line (pointer-events-none) + Draggable Top Knob */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] bg-cyan-400 z-30 shadow-[0_0_6px_rgba(34,211,238,0.8)]"
              style={{ left: `${currentTimeSec * pxPerSec}px` }}
            >
              <div
                role="slider"
                aria-label="ลากหัวอ่านไทม์ไลน์"
                aria-valuemin={0}
                aria-valuemax={Math.round(totalDurationSec)}
                aria-valuenow={Math.round(currentTimeSec)}
                tabIndex={0}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handleRulerPointerDown(e);
                }}
                onPointerMove={handleRulerPointerMove}
                onPointerUp={handleRulerPointerUp}
                onPointerCancel={handleRulerPointerUp}
                className="pointer-events-auto cursor-ew-resize touch-none w-5 h-5 -ml-[9px] flex items-start justify-center"
              >
                <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[9px] border-l-transparent border-r-transparent border-t-cyan-400" />
              </div>
            </div>
          </div>
        </div>

        {/* Right Fixed Column: Live Stereo VU Meter (w-10, toggleable in workspace prefs) */}
        {showVuMeter && (
          <AudioVuMeter
            leftLevel={vuLeft}
            rightLevel={vuRight}
            isMuted={audioMixer.isMasterMuted}
            isPlaying={isPlaying}
          />
        )}
      </div>
    </div>
  );
}
