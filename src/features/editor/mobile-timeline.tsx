"use client";

import * as React from "react";
import {
  Film,
  Mic,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Type,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  computeTimelineLayout,
  formatDurationShort,
  formatTimecode,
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
  currentTimeSec: number;
  highlightedItemId?: string | null;
  onSeekTime: (timeSec: number) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onSplitAtPlayhead: () => void;
  onAddClipClick: () => void;
  onSelectTextShot: (shotId: string) => void;
  onSelectVoiceShot: (shotId: string) => void;
  onSelectBgmTrack: (track: EditorTrackAudio) => void;
  onOpenSeamTransition?: (seamIndex: number) => void;
}

const MIN_PX_PER_SEC = 18;
const MAX_PX_PER_SEC = 76;

export function MobileTimeline({
  project,
  sortedShots,
  selectedShotId,
  audioAssetMap,
  currentTimeSec,
  highlightedItemId = null,
  onSeekTime,
  onSelectShotAndSeek,
  onSplitAtPlayhead,
  onAddClipClick,
  onSelectTextShot,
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

  // Include audio track ends in total scrollable timeline length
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
    Math.ceil(effectiveTimelineDur * pxPerSec) + 72
  );

  const tickStepSec = pxPerSec >= 50 ? 2 : pxPerSec >= 28 ? 5 : 10;
  const ticks = React.useMemo(() => {
    const arr: number[] = [];
    for (let s = 0; s <= Math.ceil(effectiveTimelineDur); s += tickStepSec) {
      arr.push(s);
    }
    return arr;
  }, [effectiveTimelineDur, tickStepSec]);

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

  return (
    <div
      className="rounded-xl border border-slate-800/90 bg-[#0B101D] overflow-hidden select-none"
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Compact Pro Timeline Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-slate-800/90 bg-[#0E1424]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={sortedShots.length === 0}
            onClick={onSplitAtPlayhead}
            className="min-h-[36px] px-2.5 rounded-lg border border-blue-500/35 bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-40 text-xs font-medium text-blue-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <Scissors className="h-3.5 w-3.5" />
            แบ่งครึ่ง
          </button>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {formatTimecode(currentTimeSec)} / {formatTimecode(totalDurationSec)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="ย่อไทม์ไลน์"
            onClick={() =>
              setPxPerSec((p) => Math.max(MIN_PX_PER_SEC, p - 8))
            }
            className="h-8 w-8 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="ขยายไทม์ไลน์"
            onClick={() =>
              setPxPerSec((p) => Math.min(MAX_PX_PER_SEC, p + 8))
            }
            className="h-8 w-8 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Left Track Labels + Right Synchronized Scrollable Tracks */}
      <div className="flex">
        {/* Compact Fixed Track Labels */}
        <div className="w-16 shrink-0 border-r border-slate-800/90 bg-[#0A0F1C] text-[10px] font-semibold text-slate-400">
          <div className="h-7 border-b border-slate-800/80 flex items-center justify-center text-[9px] font-mono text-slate-500">
            เวลา
          </div>
          <div className="h-14 border-b border-slate-800/80 flex flex-col items-center justify-center gap-0.5 text-blue-300">
            <Film className="h-3.5 w-3.5" />
            <span>V1 วิดีโอ</span>
          </div>
          <div className="h-8 border-b border-slate-800/80 flex items-center justify-center gap-1 text-sky-300">
            <Type className="h-3 w-3" />
            <span>V2</span>
          </div>
          <div className="h-10 flex items-center justify-center gap-1 text-emerald-300">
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

            {/* V1: Video Clips Lane (Proportional Widths) */}
            <div className="relative h-14 border-b border-slate-800/80 bg-[#080C16]">
              {shotTimings.map((it) => {
                const isSelected = it.shot.id === selectedShotId;
                const isHighlighted = highlightedItemId === it.shot.id;
                const leftPx = it.timelineStartSec * pxPerSec;
                const widthPx = Math.max(38, it.effectiveDurationSec * pxPerSec);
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
                    {it.shot.thumbnailDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={it.shot.thumbnailDataUrl}
                        alt=""
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none select-none"
                      />
                    )}
                    <div className="relative z-10 h-full px-1.5 py-1 flex flex-col justify-between bg-gradient-to-t from-black/75 via-black/20 to-black/45">
                      <span className="text-[10px] font-bold text-white truncate">
                        #{it.index + 1} {it.shot.title}
                      </span>
                      <span className="text-[9px] font-mono text-slate-200">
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

              {/* Quick + Add Clip block at end of V1 */}
              <button
                type="button"
                onClick={onAddClipClick}
                aria-label="เพิ่มคลิปวิดีโอ"
                style={{ left: `${totalDurationSec * pxPerSec + 4}px` }}
                className="absolute top-1 bottom-1 w-12 rounded-lg border border-dashed border-blue-500/50 bg-blue-950/20 text-blue-300 flex items-center justify-center cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* V2: Text / Subtitle Bars Lane */}
            <div className="relative h-8 border-b border-slate-800/80 bg-[#0A0F1B]">
              {textItems.length === 0 && (
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-600">
                  ยังไม่มีซับไตเติล
                </span>
              )}
              {textItems.map((it) => {
                const leftPx = it.timelineStartSec * pxPerSec;
                const widthPx = Math.max(36, it.effectiveDurationSec * pxPerSec);
                return (
                  <button
                    key={`txt-${it.shot.id}`}
                    type="button"
                    onClick={() => onSelectTextShot(it.shot.id)}
                    style={{ left: `${leftPx}px`, width: `${widthPx - 2}px` }}
                    className="absolute top-1 bottom-1 rounded-md border border-sky-400/50 bg-sky-600/30 px-1.5 flex items-center gap-1 text-[10px] text-sky-100 truncate cursor-pointer"
                  >
                    <Type className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">
                      {it.shot.textOverlay?.text}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* A1-A3: Voiceover + BGM + SFX Audio Lane */}
            <div className="relative h-10 bg-[#071115]">
              {voiceItems.length === 0 && project.bgmTracks.length === 0 && (
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-600">
                  แตะ &ldquo;เสียง&rdquo; เพื่อเพิ่มพากย์ / เพลง BGM / SFX
                </span>
              )}

              {/* Voiceover blocks (A1) */}
              {voiceItems.map((it) => {
                const voiceAsset = it.shot.voiceAssetId
                  ? audioAssetMap.get(it.shot.voiceAssetId)
                  : undefined;
                const leftPx =
                  (it.timelineStartSec + (it.shot.voiceOffsetSec || 0)) *
                  pxPerSec;
                const dur = Math.min(
                  it.effectiveDurationSec,
                  Math.max(1, voiceAsset?.durationSec ?? it.effectiveDurationSec)
                );
                const widthPx = Math.max(36, dur * pxPerSec);
                return (
                  <button
                    key={`v-${it.shot.id}`}
                    type="button"
                    onClick={() => onSelectVoiceShot(it.shot.id)}
                    style={{ left: `${leftPx}px`, width: `${widthPx - 2}px` }}
                    className="absolute top-1 h-3.5 rounded border border-blue-400/50 bg-blue-600/40 px-1 flex items-center gap-1 text-[9px] text-blue-100 truncate cursor-pointer"
                  >
                    <Mic className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">
                      {voiceAsset?.name ?? "เสียงพากย์"}
                    </span>
                  </button>
                );
              })}

              {/* BGM / SFX blocks (A2/A3) */}
              {project.bgmTracks.map((tr) => {
                const asset = audioAssetMap.get(tr.audioAssetId);
                const isSfx = tr.trackType === "sfx" || asset?.category === "sfx";
                const dur = tr.loop
                  ? Math.max(totalDurationSec - tr.startTimeSec, 4)
                  : Math.max(1, asset?.durationSec ?? 4);
                const leftPx = tr.startTimeSec * pxPerSec;
                const widthPx = Math.max(40, dur * pxPerSec);
                const isHighlighted = highlightedItemId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onSelectBgmTrack(tr)}
                    style={{ left: `${leftPx}px`, width: `${widthPx - 2}px` }}
                    className={cn(
                      "absolute bottom-1 h-4.5 rounded border px-1.5 flex items-center gap-1 text-[9px] font-medium truncate cursor-pointer",
                      isHighlighted
                        ? "border-emerald-300 ring-1 ring-emerald-300 bg-emerald-500/40 text-white"
                        : isSfx
                          ? "border-teal-400/60 bg-teal-600/35 text-teal-100"
                          : "border-emerald-400/60 bg-emerald-600/35 text-emerald-100"
                    )}
                  >
                    {isSfx ? (
                      <Sparkles className="h-2.5 w-2.5 shrink-0" />
                    ) : (
                      <Music className="h-2.5 w-2.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {asset?.name ?? (isSfx ? "SFX" : "BGM")}
                      {tr.loop ? " (วน)" : ""}
                    </span>
                  </button>
                );
              })}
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
