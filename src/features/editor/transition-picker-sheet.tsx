"use client";

import * as React from "react";
import { Play, Sparkles, Wand2 } from "lucide-react";
import {
  clampTransitionDurationForPair,
  getShotTransitionDuration,
  getShotTransitionOut,
  TRANSITION_DURATION_PRESETS,
  TRANSITION_OPTIONS,
} from "@/lib/video/effects";
import { getShotEffectiveDuration } from "@/lib/video/media-helpers";
import type { EditorShot, ShotTransitionType } from "@/types/studio";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { cn } from "@/lib/utils";

interface TransitionPickerSheetProps {
  open: boolean;
  seamIndex: number | null;
  sortedShots: EditorShot[];
  onClose: () => void;
  onUpdateSeam: (
    seamIndex: number,
    transitionOut: ShotTransitionType,
    durationSec: number
  ) => void;
  onApplyAllSeams: (
    transitionOut: ShotTransitionType,
    durationSec: number
  ) => void;
  onPreviewSeam: (seamIndex: number) => void;
}

export function TransitionPickerSheet({
  open,
  seamIndex,
  sortedShots,
  onClose,
  onUpdateSeam,
  onApplyAllSeams,
  onPreviewSeam,
}: TransitionPickerSheetProps) {
  if (!open || seamIndex === null || seamIndex < 0 || seamIndex >= sortedShots.length - 1) {
    return null;
  }

  const shotA = sortedShots[seamIndex];
  const shotB = sortedShots[seamIndex + 1];
  const activeType = getShotTransitionOut(shotA);
  const activeDur = getShotTransitionDuration(shotA);
  const durA = getShotEffectiveDuration(shotA);
  const durB = getShotEffectiveDuration(shotB);
  const maxSafeDur = Math.max(0.1, Math.min(1.0, Math.min(durA, durB) * 0.5));

  const handleSelectType = (type: ShotTransitionType) => {
    const safeDur =
      type === "none"
        ? 0.5
        : clampTransitionDurationForPair(activeDur, durA, durB);
    onUpdateSeam(seamIndex, type, safeDur);
  };

  const handleSelectDuration = (dur: number) => {
    const safeDur = clampTransitionDurationForPair(dur, durA, durB);
    onUpdateSeam(seamIndex, activeType, safeDur);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`ฉากเชื่อม: #${seamIndex + 1} → #${seamIndex + 2}`}
      subtitle={`${shotA.title} → ${shotB.title}`}
      doneLabel="เสร็จสิ้น"
      footerExtra={
        <button
          type="button"
          onClick={() => {
            onApplyAllSeams(activeType, activeDur);
            onClose();
          }}
          className="min-h-[44px] px-3.5 rounded-xl border border-cyan-500/40 bg-cyan-950/35 hover:bg-cyan-900/40 text-xs font-semibold text-cyan-200 whitespace-nowrap touch-manipulation cursor-pointer"
        >
          ใช้กับทุกจุดเชื่อม
        </button>
      }
    >
      {/* Quick Preview Cut Button */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
        <div className="text-xs text-slate-300 flex items-center gap-1.5 min-w-0">
          <Wand2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <span className="truncate">
            จุดเชื่อมระหว่างช็อต #{seamIndex + 1} และ #{seamIndex + 2}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onPreviewSeam(seamIndex)}
          className="min-h-[36px] px-3 rounded-lg bg-blue-600/25 border border-blue-500/40 hover:bg-blue-600/35 text-xs font-semibold text-blue-200 inline-flex items-center gap-1.5 shrink-0 touch-manipulation cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          ลองเล่นจุดเชื่อม
        </button>
      </div>

      {/* 7 Thai Transition Options Grid */}
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-300">
          เลือกเอฟเฟกต์เปลี่ยนฉาก
        </span>
        <div className="grid grid-cols-2 gap-2">
          {TRANSITION_OPTIONS.map((opt) => {
            const selected = activeType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectType(opt.id)}
                className={cn(
                  "min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium text-left flex items-center justify-between gap-2 transition-all touch-manipulation cursor-pointer",
                  selected
                    ? "border-cyan-400 bg-cyan-600/20 text-white ring-1 ring-cyan-400/40"
                    : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                )}
              >
                <span className="truncate">{opt.labelTh}</span>
                {selected && (
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Duration Pill Selector */}
      {activeType !== "none" && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">
              ระยะเวลาทรานซิชัน
            </span>
            <span className="font-mono text-cyan-300">
              {activeDur.toFixed(1)} วิ (สูงสุด {maxSafeDur.toFixed(1)} วิ)
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {TRANSITION_DURATION_PRESETS.map((dur) => {
              const effective = clampTransitionDurationForPair(dur, durA, durB);
              const selected = Math.abs(activeDur - effective) < 0.05;
              return (
                <button
                  key={dur}
                  type="button"
                  onClick={() => handleSelectDuration(dur)}
                  className={cn(
                    "min-h-[42px] rounded-xl border text-xs font-mono font-semibold transition-colors touch-manipulation cursor-pointer",
                    selected
                      ? "border-cyan-400 bg-cyan-600/25 text-white"
                      : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                  )}
                >
                  {dur.toFixed(1)} วิ
                </button>
              );
            })}
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
