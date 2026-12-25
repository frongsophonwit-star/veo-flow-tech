"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface AudioVuMeterProps {
  leftLevel: number; // 0 - 1
  rightLevel: number; // 0 - 1
  isMuted: boolean;
  isPlaying: boolean;
}

const SEGMENTS = 16;

function getSegmentColorClass(segmentIndexFromBottom: number, active: boolean): string {
  if (!active) return "bg-[#1e232d]";
  if (segmentIndexFromBottom >= 13) return "bg-rose-500 shadow-[0_0_4px_rgba(244,63,94,0.6)]";
  if (segmentIndexFromBottom >= 10) return "bg-amber-400";
  return "bg-emerald-400";
}

export function AudioVuMeter({
  leftLevel,
  rightLevel,
  isMuted,
  isPlaying,
}: AudioVuMeterProps) {
  const effectiveL = isMuted || !isPlaying ? 0 : Math.min(1, Math.max(0, leftLevel));
  const effectiveR = isMuted || !isPlaying ? 0 : Math.min(1, Math.max(0, rightLevel));

  const activeBarsL = Math.round(effectiveL * SEGMENTS);
  const activeBarsR = Math.round(effectiveR * SEGMENTS);

  const segmentIndices = React.useMemo(
    () => Array.from({ length: SEGMENTS }, (_, idx) => SEGMENTS - 1 - idx),
    []
  );

  return (
    <div
      aria-label="มาตรวัดระดับเสียง (Audio VU Meter)"
      className="w-10 shrink-0 border-l border-[#242933] bg-[#12151b] flex flex-col items-center justify-between py-2 px-1.5 select-none"
    >
      <span className="text-[9px] font-mono text-slate-500 leading-none">
        dB
      </span>

      <div className="flex-1 w-full flex items-stretch justify-center gap-1 py-1.5">
        {/* Left Channel */}
        <div className="flex flex-col justify-between gap-[2px] w-2">
          {segmentIndices.map((segIdx) => (
            <div
              key={`L-${segIdx}`}
              className={cn(
                "flex-1 rounded-[1px] transition-colors duration-75",
                getSegmentColorClass(segIdx, segIdx < activeBarsL)
              )}
            />
          ))}
        </div>

        {/* Right Channel */}
        <div className="flex flex-col justify-between gap-[2px] w-2">
          {segmentIndices.map((segIdx) => (
            <div
              key={`R-${segIdx}`}
              className={cn(
                "flex-1 rounded-[1px] transition-colors duration-75",
                getSegmentColorClass(segIdx, segIdx < activeBarsR)
              )}
            />
          ))}
        </div>
      </div>

      <span
        className={cn(
          "text-[9px] font-mono leading-none",
          isMuted ? "text-rose-400 font-semibold" : "text-slate-500"
        )}
      >
        {isMuted ? "MUTE" : "L R"}
      </span>
    </div>
  );
}
