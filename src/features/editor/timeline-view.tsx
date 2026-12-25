"use client";

import * as React from "react";
import {
  Film,
  Mic,
  Music,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  AudioAsset,
  EditorProject,
} from "@/types/studio";
import {
  computeTimelineLayout,
  formatTimecode,
} from "@/lib/video/media-helpers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TimelineViewProps {
  project: EditorProject;
  selectedShotId: string | null;
  audioAssetMap: Map<string, AudioAsset>;
  currentTimeSec: number;
  onSeek: (timeSec: number) => void;
  onSelectShot: (shotId: string) => void;
}

export function TimelineView({
  project,
  selectedShotId,
  audioAssetMap,
  currentTimeSec,
  onSeek,
  onSelectShot,
}: TimelineViewProps) {
  const [pxPerSec, setPxPerSec] = React.useState(60);
  const trackAreaRef = React.useRef<HTMLDivElement | null>(null);

  const { items, totalDurationSec } = React.useMemo(
    () => computeTimelineLayout(project.shots),
    [project.shots]
  );

  const displayDurationSec = Math.max(10, Math.ceil(totalDurationSec + 2));
  const timelineWidthPx = Math.max(640, Math.round(displayDurationSec * pxPerSec));

  const rulerTicks = React.useMemo(() => {
    const step = pxPerSec >= 80 ? 1 : pxPerSec >= 40 ? 2 : 5;
    const ticks: number[] = [];
    for (let t = 0; t <= displayDurationSec; t += step) {
      ticks.push(t);
    }
    return ticks;
  }, [displayDurationSec, pxPerSec]);

  const handleTrackPointerSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    const sec = Math.max(0, Math.min(totalDurationSec, x / pxPerSec));
    onSeek(sec);
  };

  return (
    <div className="space-y-3">
      {/* Timeline Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">
            โหมดไทม์ไลน์ละเอียด (V1 / A1 / A2)
          </span>
          <span>·</span>
          <span className="font-mono text-blue-300">
            Playhead: {formatTimecode(currentTimeSec)} /{" "}
            {formatTimecode(totalDurationSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="h-9 w-9"
            onClick={() => setPxPerSec((p) => Math.max(20, p - 15))}
            aria-label="ซูมออกไทม์ไลน์"
            title="ซูมออก"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="text-xs font-mono text-slate-400 w-14 text-center">
            {pxPerSec}px/s
          </span>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="h-9 w-9"
            onClick={() => setPxPerSec((p) => Math.min(140, p + 15))}
            aria-label="ซูมเข้าไทม์ไลน์"
            title="ซูมเข้า"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Scrollable Multi-Track Area */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/80 overflow-hidden flex">
        {/* Left Sticky Track Labels */}
        <div className="w-28 sm:w-36 shrink-0 border-r border-slate-800 bg-slate-900/90 z-10 select-none">
          <div className="h-8 border-b border-slate-800 px-3 flex items-center text-[11px] font-mono text-slate-500">
            เวลา (Time)
          </div>
          <div className="h-16 border-b border-slate-800/80 px-3 flex items-center gap-1.5 text-xs font-medium text-blue-300">
            <Film className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">V1 วิดีโอ</span>
          </div>
          <div className="h-12 border-b border-slate-800/80 px-3 flex items-center gap-1.5 text-xs font-medium text-indigo-300">
            <Mic className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">A1 พากย์</span>
          </div>
          <div className="h-12 px-3 flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Music className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">A2 BGM/SFX</span>
          </div>
        </div>

        {/* Right Scrollable Lanes */}
        <div className="flex-1 overflow-x-auto" ref={trackAreaRef}>
          <div
            className="relative select-none"
            style={{ width: `${timelineWidthPx}px` }}
          >
            {/* Time Ruler (clickable to scrub) */}
            <div
              onClick={handleTrackPointerSeek}
              className="relative h-8 border-b border-slate-800 bg-slate-900/60 cursor-pointer"
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 border-l border-slate-700/70 pl-1 text-[10px] font-mono text-slate-400 flex items-center"
                  style={{ left: `${t * pxPerSec}px` }}
                >
                  {formatTimecode(t)}
                </div>
              ))}
            </div>

            {/* V1: Video Shots Lane */}
            <div
              onClick={handleTrackPointerSeek}
              className="relative h-16 border-b border-slate-800/80 bg-slate-950/60"
            >
              {items.map((item) => {
                const leftPx = item.timelineStartSec * pxPerSec;
                const widthPx = Math.max(24, item.effectiveDurationSec * pxPerSec);
                const isSelected = item.shot.id === selectedShotId;
                return (
                  <button
                    key={item.shot.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectShot(item.shot.id);
                      onSeek(item.timelineStartSec);
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "absolute top-2 bottom-2 rounded-lg border px-2 text-left overflow-hidden transition-colors cursor-pointer",
                      isSelected
                        ? "border-blue-400 bg-blue-600/35 text-white ring-1 ring-blue-400/50"
                        : "border-blue-500/40 bg-blue-950/60 text-blue-100 hover:bg-blue-900/60"
                    )}
                  >
                    <div className="text-[11px] font-semibold truncate">
                      #{item.index + 1} {item.shot.title}
                    </div>
                    <div className="text-[10px] font-mono text-blue-200/80">
                      {item.effectiveDurationSec.toFixed(1)}s
                    </div>
                  </button>
                );
              })}
            </div>

            {/* A1: Per-Shot Voiceover Lane */}
            <div
              onClick={handleTrackPointerSeek}
              className="relative h-12 border-b border-slate-800/80 bg-slate-950/40"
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
                const widthPx = Math.max(28, durSec * pxPerSec);
                return (
                  <button
                    key={`voice-${item.shot.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectShot(item.shot.id);
                      onSeek(startSec);
                    }}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className="absolute top-1.5 bottom-1.5 rounded-md border border-indigo-400/50 bg-indigo-600/30 px-2 text-left overflow-hidden hover:bg-indigo-600/45 cursor-pointer"
                  >
                    <div className="text-[10px] font-medium text-indigo-100 truncate">
                      {voice?.name ?? "เสียงพากย์"}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* A2: BGM / SFX Lane */}
            <div
              onClick={handleTrackPointerSeek}
              className="relative h-12 bg-slate-950/30"
            >
              {project.bgmTracks.map((track) => {
                const asset = audioAssetMap.get(track.audioAssetId);
                const durSec = Math.max(
                  0.5,
                  track.trimEndSec - track.trimStartSec || asset?.durationSec || 5
                );
                const leftPx = track.startTimeSec * pxPerSec;
                const widthPx = Math.max(28, durSec * pxPerSec);
                return (
                  <div
                    key={track.id}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                    className={cn(
                      "absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center overflow-hidden",
                      track.muted
                        ? "border-slate-700 bg-slate-800/60 text-slate-400 line-through"
                        : "border-emerald-500/50 bg-emerald-600/25 text-emerald-100"
                    )}
                  >
                    <span className="text-[10px] font-medium truncate">
                      [{track.trackType.toUpperCase()}] {asset?.name ?? "เสียงประกอบ"}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Playhead Indicator Line */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500 z-20"
              style={{ left: `${currentTimeSec * pxPerSec}px` }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] rounded-full bg-rose-500 shadow" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
