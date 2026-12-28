"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { resolveRangeDisplayValue } from "@/lib/video/editor-math";
import { cn } from "@/lib/utils";

export interface TouchRangeSliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  showSteppers?: boolean;
  onCommit: (nextVal: number) => void;
}

/**
 * Shared touch-safe range slider for all Mobile Bottom Sheets, Landscape Drawers,
 * and Desktop Inspectors:
 * - Applies `touch-none` + stopPropagation on pointer/touch so parent scroll containers
 *   never steal horizontal drags
 * - Locks display via `isDraggingRef` + `draftValue` so parent re-renders NEVER snap
 *   the thumb back mid-drag
 * - Commits on pointer/touch release, blur, key release, and unmount
 */
export function TouchRangeSlider({
  value,
  min,
  max,
  step,
  disabled,
  ariaLabel,
  className,
  showSteppers = false,
  onCommit,
}: TouchRangeSliderProps) {
  const [dragging, setDragging] = React.useState(false);
  const [localVal, setLocalVal] = React.useState(value);
  const isDraggingRef = React.useRef(false);
  const latestValRef = React.useRef(value);
  const dirtyRef = React.useRef(false);
  const latestCommitRef = React.useRef(onCommit);
  latestCommitRef.current = onCommit;

  React.useEffect(() => {
    if (!isDraggingRef.current) {
      setLocalVal(value);
      latestValRef.current = value;
      dirtyRef.current = false;
    }
  }, [value]);

  const flush = React.useCallback(() => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    latestCommitRef.current(latestValRef.current);
  }, []);

  React.useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        flush();
      }
    };
  }, [flush]);

  const displayed = resolveRangeDisplayValue(value, localVal, dragging);

  const applyStep = (delta: number) => {
    if (disabled) return;
    const raw = Math.round((displayed + delta) * 100) / 100;
    const clamped = Math.max(min, Math.min(max, raw));
    setLocalVal(clamped);
    latestValRef.current = clamped;
    dirtyRef.current = false;
    latestCommitRef.current(clamped);
  };

  const rangeEl = (
    <input
      type="range"
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      value={displayed}
      onPointerDown={(e) => {
        e.stopPropagation();
        isDraggingRef.current = true;
        setDragging(true);
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
        isDraggingRef.current = true;
        setDragging(true);
      }}
      onTouchMove={(e) => {
        e.stopPropagation();
      }}
      onChange={(e) => {
        const next = parseFloat(e.target.value);
        if (Number.isFinite(next)) {
          setLocalVal(next);
          latestValRef.current = next;
          dirtyRef.current = true;
        }
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        isDraggingRef.current = false;
        setDragging(false);
        flush();
      }}
      onTouchEnd={(e) => {
        e.stopPropagation();
        isDraggingRef.current = false;
        setDragging(false);
        flush();
      }}
      onBlur={() => {
        isDraggingRef.current = false;
        setDragging(false);
        flush();
      }}
      onKeyUp={() => flush()}
      className={cn("touch-none cursor-pointer", className)}
    />
  );

  if (!showSteppers) return rangeEl;

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={disabled || displayed <= min + 0.001}
        aria-label={`ลด ${ariaLabel ?? "ค่า"}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          applyStep(-step);
        }}
        className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 text-slate-200 flex items-center justify-center shrink-0 touch-manipulation cursor-pointer"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <div className="flex-1 min-w-0 flex items-center">{rangeEl}</div>
      <button
        type="button"
        disabled={disabled || displayed >= max - 0.001}
        aria-label={`เพิ่ม ${ariaLabel ?? "ค่า"}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          applyStep(step);
        }}
        className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-35 text-slate-200 flex items-center justify-center shrink-0 touch-manipulation cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
