"use client";

import * as React from "react";
import {
  Copy,
  Film,
  Maximize2,
  Mic,
  Music,
  Plus,
  Scissors,
  SkipBack,
  Sparkles,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  computeFitPixelsPerSecond,
  pruneFilmstripCache,
} from "@/lib/video/filmstrip";
import { V1FilmstripBackdrop } from "./v1-filmstrip-backdrop";
import type { TimelineFocusSignal } from "./timeline-panel";
import {
  computeTimelineLayout,
  formatDurationShort,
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
  AudioAsset,
  EditorProject,
  EditorShot,
  EditorTrackAudio,
} from "@/types/studio";
import { cn } from "@/lib/utils";

interface MobileTimelineProps {
  project: EditorProject;
  sortedShots: EditorShot[];
  selectedShotId: string | null;
  audioAssetMap: Map<string, AudioAsset>;
  mediaBlobMap?: Map<string, Blob>;
  currentTimeSec: number;
  focusSignal?: TimelineFocusSignal | null;
  highlightedItemId?: string | null;
  compactLandscape?: boolean;
  onSeekTime: (timeSec: number) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onSplitAtPlayhead: () => void;
  onDuplicateActiveShot?: () => void;
  onDeleteActiveShot?: () => void;
  onAddClipClick: () => void;
  onSelectTextShot: (shotId: string) => void;
  onAddTextAtActiveShot?: () => void;
  onSelectVoiceShot: (shotId: string) => void;
  onSelectBgmTrack: (track: EditorTrackAudio) => void;
  onOpenSeamTransition?: (seamIndex: number) => void;
}

const MIN_PX_PER_SEC = 5;
const MAX_PX_PER_SEC = 76;
const AUDIO_ROW_H = 28;
const LANDSCAPE_AUDIO_ROW_H = 24;

interface PackedAudioItem {
  track: EditorTrackAudio;
  startSec: number;
  endSec: number;
  isSfx: boolean;
  label: string;
}

/**
 * Packs overlapping audio tracks (e.g. multiple tracks starting at 0.0s)
 * into separate non-overlapping horizontal sub-lanes so every track is visible and tappable.
 */
function packAudioIntoLanes(
  tracks: EditorTrackAudio[],
  audioAssetMap: Map<string, AudioAsset>,
  totalDurationSec: number
): PackedAudioItem[][] {
  const lanes: PackedAudioItem[][] = [];
  const laneEnds: number[] = [];

  for (const tr of tracks) {
    const asset = audioAssetMap.get(tr.audioAssetId);
    const isSfx = tr.trackType === "sfx" || asset?.category === "sfx";
    const dur = tr.loop
      ? Math.max(totalDurationSec - tr.startTimeSec, 4)
      : Math.max(1, asset?.durationSec ?? 4);
    const item: PackedAudioItem = {
      track: tr,
      startSec: tr.startTimeSec,
      endSec: tr.startTimeSec + dur,
      isSfx,
      label: `${asset?.name ?? (isSfx ? "SFX" : "BGM")}${tr.loop ? " (วน)" : ""}`,
    };

    let placed = false;
    for (let i = 0; i < lanes.length; i += 1) {
      if (item.startSec >= laneEnds[i] - 0.05) {
        lanes[i].push(item);
        laneEnds[i] = item.endSec;
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([item]);
      laneEnds.push(item.endSec);
    }
  }

  return lanes;
}

export function MobileTimeline({
  project,
  sortedShots,
  selectedShotId,
  audioAssetMap,
  mediaBlobMap,
  currentTimeSec,
  focusSignal = null,
  highlightedItemId = null,
  compactLandscape = false,
  onSeekTime,
  onSelectShotAndSeek,
  onSplitAtPlayhead,
  onDuplicateActiveShot,
  onDeleteActiveShot,
  onAddClipClick,
  onSelectTextShot,
  onAddTextAtActiveShot,
  onSelectVoiceShot,
  onSelectBgmTrack,
  onOpenSeamTransition,
}: MobileTimelineProps) {
  const [pxPerSec, setPxPerSec] = React.useState(34);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const scrubbingRef = React.useRef(false);

  const { items: shotTimings, totalDurationSec } = React.useMemo(
    () => computeTimelineLayout(sortedShots),
    [sortedShots]
  );

  const effectiveTimelineDur = React.useMemo(() => {
    let maxEnd = Math.max(totalDurationSec, 6);
    for (const tr of project.bgmTracks) {
      const asset = audioAssetMap.get(tr.audioAssetId);
      const dur = tr.loop
        ? Math.max(totalDurationSec, 6)
        : Math.max(1, asset?.durationSec ?? 4);
      maxEnd = Math.max(maxEnd, tr.startTimeSec + dur);
    }
    return maxEnd;
  }, [totalDurationSec, project.bgmTracks, audioAssetMap]);

  const timelineWidthPx = Math.max(
    320,
    Math.ceil(effectiveTimelineDur * pxPerSec) + 84
  );

  const tickStepSec =
    pxPerSec >= 50 ? 2 : pxPerSec >= 24 ? 5 : pxPerSec >= 10 ? 10 : 15;
  const ticks = React.useMemo(() => {
    const arr: number[] = [];
    for (let s = 0; s <= Math.ceil(effectiveTimelineDur); s += tickStepSec) {
      arr.push(s);
    }
    return arr;
  }, [effectiveTimelineDur, tickStepSec]);

  // Clean up filmstrip cache when shots are removed
  React.useEffect(() => {
    pruneFilmstripCache(sortedShots.map((s) => s.id));
  }, [sortedShots]);

  // Auto-scroll timeline horizontally when focusSignal fires (e.g., new audio/voice placed)
  React.useEffect(() => {
    if (!focusSignal || !scrollRef.current) return;
    const container = scrollRef.current;
    const targetX = focusSignal.targetTimeSec * pxPerSec;
    const desiredLeft = Math.max(0, targetX - container.clientWidth * 0.35);
    if (typeof container.scrollTo === "function") {
      container.scrollTo({ left: desiredLeft, behavior: "smooth" });
    } else {
      container.scrollLeft = desiredLeft;
    }
  }, [focusSignal, pxPerSec]);

  const handleFitToScreen = React.useCallback(() => {
    const containerW = scrollRef.current?.clientWidth ?? 320;
    const fitted = computeFitPixelsPerSecond(
      effectiveTimelineDur,
      containerW,
      MIN_PX_PER_SEC,
      MAX_PX_PER_SEC
    );
    setPxPerSec(fitted);
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
    }
  }, [effectiveTimelineDur]);

  const scrubFromClientX = React.useCallback(
    (clientX: number) => {
      const container = scrollRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const clamped = pixelToTime(
        clientX,
        rect.left,
        container.scrollLeft,
        pxPerSec,
        totalDurationSec
      );
      onSeekTime(clamped);
    },
    [pxPerSec, totalDurationSec, onSeekTime]
  );

  const playheadLeftPx = Math.max(0, currentTimeSec * pxPerSec);

  const voiceItems = shotTimings.filter((it) => Boolean(it.shot.voiceAssetId));
  const textItems = shotTimings.filter((it) =>
    Boolean(it.shot.textOverlay?.text?.trim())
  );

  const packedAudioLanes = React.useMemo(
    () =>
      packAudioIntoLanes(project.bgmTracks, audioAssetMap, totalDurationSec),
    [project.bgmTracks, audioAssetMap, totalDurationSec]
  );

  const effectiveAudioRowH = compactLandscape
    ? LANDSCAPE_AUDIO_ROW_H
    : AUDIO_ROW_H;
  const totalAudioRows = Math.max(
    1,
    (voiceItems.length > 0 ? 1 : 0) + packedAudioLanes.length
  );
  const audioSectionHeightPx = totalAudioRows * effectiveAudioRowH + 8;

  return (
    <div
      className={cn(
        "bg-[#0B101D] overflow-hidden select-none",
        compactLandscape
          ? "h-full flex flex-col border-0 rounded-none"
          : "rounded-xl border border-slate-800/90"
      )}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Compact Pro Timeline Toolbar (strictly locked shrink-0 in Landscape) */}
      <div
        className={cn(
          "flex items-center justify-between gap-1.5 px-2 border-b border-slate-800/90 bg-[#0E1424] shrink-0 overflow-x-auto no-scrollbar",
          compactLandscape ? "h-8 py-0.5" : "py-1.5"
        )}
      >
        <div className="flex items-center gap-1 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => {
              onSeekTime(0);
              if (scrollRef.current) scrollRef.current.scrollLeft = 0;
            }}
            title="ข้ามหัวอ่านกลับไปที่ 00:00"
            className={cn(
              "px-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[10px] font-mono text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer",
              compactLandscape ? "h-7" : "min-h-[36px]"
            )}
          >
            <SkipBack className="h-3 w-3" />
            00:00
          </button>
          <button
            type="button"
            disabled={sortedShots.length === 0}
            onClick={onSplitAtPlayhead}
            className={cn(
              "px-2 rounded-lg border border-blue-500/35 bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-40 text-[11px] font-medium text-blue-200 inline-flex items-center gap-1 shrink-0 cursor-pointer",
              compactLandscape ? "h-7" : "min-h-[36px]"
            )}
          >
            <Scissors className="h-3.5 w-3.5" />
            แบ่งครึ่ง
          </button>
          {onDuplicateActiveShot && (
            <button
              type="button"
              disabled={sortedShots.length === 0 || !selectedShotId}
              onClick={onDuplicateActiveShot}
              title="ทำซ้ำคลิปที่เลือก"
              className={cn(
                "px-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer",
                compactLandscape ? "h-7" : "min-h-[36px]"
              )}
            >
              <Copy className="h-3 w-3" />
              ทำซ้ำ
            </button>
          )}
          {onDeleteActiveShot && (
            <button
              type="button"
              disabled={sortedShots.length === 0 || !selectedShotId}
              onClick={onDeleteActiveShot}
              title="ลบคลิปที่เลือก"
              className={cn(
                "px-2 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/50 disabled:opacity-40 text-[11px] font-medium text-rose-200 inline-flex items-center gap-1 shrink-0 cursor-pointer",
                compactLandscape ? "h-7" : "min-h-[36px]"
              )}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              ลบ
            </button>
          )}
          <button
            type="button"
            onClick={onAddClipClick}
            className={cn(
              "px-2 rounded-lg border border-cyan-500/35 bg-cyan-600/15 hover:bg-cyan-600/25 text-[11px] font-medium text-cyan-200 inline-flex items-center gap-1 shrink-0 cursor-pointer",
              compactLandscape ? "h-7" : "min-h-[36px]"
            )}
          >
            <Plus className="h-3.5 w-3.5" />
            แทรกคลิป
          </button>
          <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0 px-1">
            {formatTimecode(currentTimeSec)} / {formatTimecode(totalDurationSec)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="ย่อไทม์ไลน์"
            onClick={() =>
              setPxPerSec((p) => Math.max(MIN_PX_PER_SEC, p - 6))
            }
            className={cn(
              "w-7 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 flex items-center justify-center cursor-pointer",
              compactLandscape ? "h-7" : "h-8"
            )}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="ขยายไทม์ไลน์"
            onClick={() =>
              setPxPerSec((p) => Math.min(MAX_PX_PER_SEC, p + 6))
            }
            className={cn(
              "w-7 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 flex items-center justify-center cursor-pointer",
              compactLandscape ? "h-7" : "h-8"
            )}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitToScreen}
            title="ปรับซูมให้พอดีหน้าจอ"
            className={cn(
              "px-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[10px] font-medium text-cyan-200 inline-flex items-center gap-1 cursor-pointer",
              compactLandscape ? "h-7" : "h-8"
            )}
          >
            <Maximize2 className="h-3 w-3" />
            พอดีจอ
          </button>
        </div>
      </div>

      {/* Left Track Labels + Right Synchronized Scrollable Tracks */}
      <div
        className={cn(
          "flex",
          compactLandscape && "flex-1 min-h-0 overflow-y-auto"
        )}
      >
        {/* Compact Fixed Track Labels */}
        <div className="w-16 shrink-0 border-r border-slate-800/90 bg-[#0A0F1C] text-[10px] font-semibold text-slate-400">
          <div className="h-7 border-b border-slate-800/80 flex items-center justify-center text-[9px] font-mono text-slate-500">
            เวลา
          </div>
          <div className="h-16 border-b border-slate-800/80 flex flex-col items-center justify-center gap-0.5 text-blue-300">
            <Film className="h-3.5 w-3.5" />
            <span>V1 วิดีโอ</span>
          </div>
          <div className="h-9 border-b border-slate-800/80 flex items-center justify-center gap-1 text-sky-300">
            <Type className="h-3 w-3" />
            <span>V2</span>
          </div>
          <div
            style={{ height: `${audioSectionHeightPx}px` }}
            className="flex flex-col items-center justify-center gap-0.5 text-emerald-300"
          >
            <Music className="h-3 w-3" />
            <span>A1-A3</span>
          </div>
        </div>

        {/* Scrollable Time-Scaled Lanes */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-x-auto relative touch-pan-x"
        >
          <div className="relative" style={{ width: `${timelineWidthPx}px` }}>
            {/* Shared Scrubbable Time Ruler */}
            <div
              role="slider"
              aria-label="แถบเวลาไทม์ไลน์"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalDurationSec)}
              aria-valuenow={Math.round(currentTimeSec)}
              tabIndex={0}
              onPointerDown={(e) => {
                scrubbingRef.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                scrubFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!scrubbingRef.current) return;
                scrubFromClientX(e.clientX);
              }}
              onPointerUp={() => {
                scrubbingRef.current = false;
              }}
              onPointerCancel={() => {
                scrubbingRef.current = false;
              }}
              className="relative h-7 border-b border-slate-800/80 bg-[#0D1322] cursor-ew-resize touch-none"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-slate-700/70 pl-1 flex items-center"
                  style={{ left: `${sec * pxPerSec}px` }}
                >
                  <span className="text-[9px] font-mono text-slate-400">
                    {formatTimecode(sec)}
                  </span>
                </div>
              ))}
            </div>

            {/* V1: Video Clips Lane (h-16 with generous px-3.5 padding so ⋈ never obscures labels) */}
            <div className="relative h-16 border-b border-slate-800/80 bg-[#080C16]">
              {shotTimings.map((it) => {
                const isSelected = it.shot.id === selectedShotId;
                const isHighlighted = highlightedItemId === it.shot.id;
                const leftPx = it.timelineStartSec * pxPerSec;
                const widthPx = Math.max(54, it.effectiveDurationSec * pxPerSec);
                return (
                  <button
                    key={it.shot.id}
                    type="button"
                    draggable={false}
                    onClick={() => onSelectShotAndSeek(it.shot.id)}
                    style={{
                      left: `${leftPx}px`,
                      width: `${widthPx - 2}px`,
                    }}
                    className={cn(
                      "absolute top-1 bottom-1 rounded-lg border overflow-hidden text-left transition-all cursor-pointer",
                      isHighlighted
                        ? "border-cyan-300 ring-2 ring-cyan-300"
                        : isSelected
                          ? "border-blue-400 ring-2 ring-blue-500/45 bg-blue-950/50"
                          : "border-slate-700 bg-slate-900/90"
                    )}
                  >
                    <V1FilmstripBackdrop
                      shot={it.shot}
                      videoBlob={
                        it.shot.mediaAssetId
                          ? mediaBlobMap?.get(it.shot.mediaAssetId)
                          : undefined
                      }
                    />
                    <div className="relative z-10 h-full px-3.5 py-1.5 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span className="text-[11px] font-bold text-white truncate leading-tight">
                          #{it.index + 1} {it.shot.title}
                        </span>
                        {Math.abs(getShotSpeed(it.shot) - 1) >= 0.01 && (
                          <span className="rounded bg-amber-500/90 px-1 py-0.2 text-[9px] font-mono font-bold text-slate-950 shrink-0 leading-tight">
                            {getShotSpeed(it.shot)}x
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-200 leading-tight">
                        {formatDurationShort(it.effectiveDurationSec)}
                      </span>
                    </div>
                  </button>
                );
              })}

              {/* Clickable Transition Seam Connectors between adjacent V1 clips */}
              {onOpenSeamTransition &&
                shotTimings.slice(0, -1).map((it) => {
                  const trans = getShotTransitionOut(it.shot);
                  const dur = getShotTransitionDuration(it.shot);
                  const isActive = trans !== "none";
                  const seamLeftPx = it.timelineEndSec * pxPerSec;
                  const label = isActive
                    ? `ฉากเชื่อม #${it.index + 1}→#${it.index + 2}: ${getTransitionLabelTh(trans)} · ${dur.toFixed(1)} วิ`
                    : `ฉากเชื่อม #${it.index + 1}→#${it.index + 2}: ตัดฉับ`;
                  return (
                    <button
                      key={`m-seam-${it.shot.id}`}
                      type="button"
                      aria-label={label}
                      title={label}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSeamTransition(it.index);
                      }}
                      style={{ left: `${seamLeftPx}px` }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 min-h-[44px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    >
                      <span
                        className={cn(
                          "h-6 w-6 rounded-md border flex items-center justify-center text-[11px] font-bold shadow-md",
                          isActive
                            ? "border-cyan-300 bg-cyan-500 text-slate-950 shadow-[0_0_8px_rgba(34,211,238,0.7)]"
                            : "border-slate-500 bg-[#0B101D]/95 text-slate-200"
                        )}
                      >
                        {isActive ? "⋈" : "|"}
                      </span>
                    </button>
                  );
                })}

              {/* Quick + Add Clip block at end of V1 (44x44px hit area, z-20, stopPropagation) */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onAddClipClick();
                }}
                aria-label="เพิ่มคลิปวิดีโอ"
                title="เพิ่มคลิปวิดีโอ"
                style={{ left: `${totalDurationSec * pxPerSec + 6}px` }}
                className="absolute top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] rounded-lg border border-dashed border-blue-400/70 bg-blue-950/35 hover:bg-blue-900/45 text-blue-200 flex items-center justify-center cursor-pointer"
              >
                <Plus className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* V2: Text / Subtitle Bars Lane (tapping empty lane or bar opens ข้อความ sheet) */}
            <div className="relative h-9 border-b border-slate-800/80 bg-[#0A0F1B]">
              {textItems.length === 0 ? (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddTextAtActiveShot?.();
                  }}
                  className="absolute inset-0 w-full h-full px-3 flex items-center text-[11px] text-slate-400 hover:text-sky-300 text-left cursor-pointer"
                >
                  + แตะเพื่อเพิ่มข้อความ / ซับไตเติล
                </button>
              ) : (
                textItems.map((it) => {
                  const leftPx = it.timelineStartSec * pxPerSec;
                  const widthPx = Math.max(
                    44,
                    it.effectiveDurationSec * pxPerSec
                  );
                  return (
                    <button
                      key={`txt-${it.shot.id}`}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTextShot(it.shot.id);
                      }}
                      style={{ left: `${leftPx}px`, width: `${widthPx - 2}px` }}
                      className="absolute top-1 bottom-1 rounded-md border border-sky-400/60 bg-sky-600/35 px-2 flex items-center gap-1 text-[10px] text-sky-100 truncate cursor-pointer"
                    >
                      <Type className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {it.shot.textOverlay?.text}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* A1-A3: Auto-Stacked Non-Overlapping Audio Lanes */}
            <div
              style={{ height: `${audioSectionHeightPx}px` }}
              className="relative bg-[#071115] py-1"
            >
              {voiceItems.length === 0 && packedAudioLanes.length === 0 && (
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                  แตะ &ldquo;เสียง&rdquo; เพื่อเพิ่มพากย์ / เพลง BGM / SFX
                </span>
              )}

              {/* Row 0 (if voiceovers exist): A1 Voiceovers */}
              {voiceItems.length > 0 && (
                <div
                  className="relative"
                  style={{ height: `${AUDIO_ROW_H}px` }}
                >
                  {voiceItems.map((it) => {
                    const voiceAsset = it.shot.voiceAssetId
                      ? audioAssetMap.get(it.shot.voiceAssetId)
                      : undefined;
                    const leftPx =
                      (it.timelineStartSec + (it.shot.voiceOffsetSec || 0)) *
                      pxPerSec;
                    const dur = Math.min(
                      it.effectiveDurationSec,
                      Math.max(
                        1,
                        voiceAsset?.durationSec ?? it.effectiveDurationSec
                      )
                    );
                    const widthPx = Math.max(44, dur * pxPerSec);
                    return (
                      <button
                        key={`v-${it.shot.id}`}
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectVoiceShot(it.shot.id);
                        }}
                        style={{ left: `${leftPx}px`, width: `${widthPx - 2}px` }}
                        className="absolute top-0.5 bottom-0.5 rounded-md border border-blue-400/60 bg-blue-600/40 px-2 flex items-center gap-1 text-[10px] text-blue-100 truncate cursor-pointer"
                      >
                        <Mic className="h-3 w-3 shrink-0" />
                        <span
                          title={voiceAsset?.name ?? "เสียงพากย์"}
                          className="truncate max-w-[140px]"
                        >
                          {voiceAsset?.name ?? "เสียงพากย์"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Stacked Sub-Lanes for BGM & SFX (overlapping clips never cover each other!) */}
              {packedAudioLanes.map((lane, laneIdx) => (
                <div
                  key={`alane-${laneIdx}`}
                  className="relative"
                  style={{ height: `${AUDIO_ROW_H}px` }}
                >
                  {lane.map((item) => {
                    const leftPx = item.startSec * pxPerSec;
                    const widthPx = Math.max(
                      48,
                      (item.endSec - item.startSec) * pxPerSec
                    );
                    const isHighlighted = highlightedItemId === item.track.id;
                    return (
                      <button
                        key={item.track.id}
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBgmTrack(item.track);
                        }}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx - 2}px`,
                        }}
                        className={cn(
                          "absolute top-0.5 bottom-0.5 rounded-md border px-2 flex items-center gap-1 text-[10px] font-medium truncate cursor-pointer",
                          isHighlighted
                            ? "border-emerald-300 ring-1 ring-emerald-300 bg-emerald-500/45 text-white"
                            : item.isSfx
                              ? "border-teal-400/65 bg-teal-600/40 text-teal-100"
                              : "border-emerald-400/65 bg-emerald-600/40 text-emerald-100"
                        )}
                      >
                        {item.isSfx ? (
                          <Sparkles className="h-3 w-3 shrink-0" />
                        ) : (
                          <Music className="h-3 w-3 shrink-0" />
                        )}
                        <span
                          title={item.label}
                          className="truncate max-w-[140px]"
                        >
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Vertical Blue Playhead Line (pointer-events-none) + Draggable Top Knob */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-cyan-400 z-20 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
              style={{ left: `${playheadLeftPx}px` }}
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
                  scrubbingRef.current = true;
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  scrubFromClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (!scrubbingRef.current) return;
                  scrubFromClientX(e.clientX);
                }}
                onPointerUp={() => {
                  scrubbingRef.current = false;
                }}
                onPointerCancel={() => {
                  scrubbingRef.current = false;
                }}
                className="pointer-events-auto cursor-ew-resize touch-none w-5 h-5 -ml-[9px] flex items-start justify-center"
              >
                <div className="w-3 h-3 rounded-b-sm bg-cyan-400 shadow" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
