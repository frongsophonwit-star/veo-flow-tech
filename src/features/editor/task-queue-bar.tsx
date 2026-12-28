"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  editorTaskQueue,
  useEditorTaskQueue,
} from "@/lib/queue/task-queue";
import { formatTimecode } from "@/lib/video/media-helpers";
import { cn } from "@/lib/utils";

/**
 * Non-blocking slim animated Task Queue Bar docked directly beneath the Top Bar.
 * Shows active job + max 2-slot queue badge, expandable details card,
 * elapsed seconds, and amber timeout warning with Retry & Cancel/Clear actions.
 */
export function TaskQueueBar({ className }: { className?: string }) {
  const { jobs, activeCount, maxCapacity, lastCompletedNotice } =
    useEditorTaskQueue();
  const [expanded, setExpanded] = React.useState(false);

  const runningJob = jobs[0] ?? null;
  const waitingJob = jobs[1] ?? null;

  // Auto-collapse when queue becomes completely idle
  React.useEffect(() => {
    if (jobs.length === 0 && expanded) {
      setExpanded(false);
    }
  }, [jobs.length, expanded]);

  if (!runningJob && !lastCompletedNotice) {
    return null;
  }

  if (!runningJob && lastCompletedNotice) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "w-full border-b border-sky-300/25 bg-[#0D111A]/85 backdrop-blur-xl px-3 py-1.5 flex items-center justify-center gap-2 text-xs text-sky-200 shrink-0",
          className
        )}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-sky-300 shrink-0" />
        <span className="truncate">
          เสร็จสิ้น: {lastCompletedNotice.labelThai}
        </span>
      </div>
    );
  }

  if (!runningJob) return null;

  const isWarning = runningJob.status === "warning";
  const pct =
    runningJob.progressPct !== null
      ? Math.max(4, Math.min(100, runningJob.progressPct))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "w-full border-b shrink-0 relative z-30 transition-colors backdrop-blur-xl",
        isWarning
          ? "border-amber-400/40 bg-amber-950/35"
          : "border-white/[0.08] bg-[#0D111A]/85",
        className
      )}
    >
      {/* Collapsed slim bar */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {isWarning ? (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 animate-pulse" />
          ) : (
            <Loader2 className="h-3.5 w-3.5 text-cyan-400 animate-spin shrink-0" />
          )}
          <span
            className={cn(
              "text-xs font-medium truncate",
              isWarning ? "text-amber-200" : "text-cyan-100"
            )}
          >
            {runningJob.labelThai}
            {runningJob.detailThai ? `: ${runningJob.detailThai}` : ""} ·{" "}
            {formatTimecode(runningJob.elapsedSec)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {pct !== null && (
            <span className="text-[10px] font-mono text-cyan-300 tabular-nums">
              {pct}%
            </span>
          )}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-semibold border",
              isWarning
                ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                : "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
            )}
          >
            คิว {activeCount}/{maxCapacity}
          </span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          )}
        </div>
      </button>

      {/* Slim animated progress line */}
      <div className="h-0.5 w-full bg-slate-800/90 overflow-hidden">
        {pct !== null ? (
          <div
            className={cn(
              "h-full transition-all duration-300",
              isWarning
                ? "bg-amber-400"
                : "bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400"
            )}
            style={{ width: `${pct}%` }}
          />
        ) : (
          <div
            className={cn(
              "h-full w-1/3 animate-pulse rounded-full",
              isWarning ? "bg-amber-400 w-full" : "bg-cyan-400"
            )}
          />
        )}
      </div>

      {/* Expandable Details Card */}
      {expanded && (
        <div className="px-3 py-2.5 bg-[#0A101E] border-t border-slate-800/90 space-y-2.5 text-xs">
          {/* Active Job Row */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-white truncate">
                  งานปัจจุบัน: {runningJob.labelThai}
                </p>
                {runningJob.detailThai && (
                  <p className="text-[11px] text-slate-400 truncate">
                    {runningJob.detailThai}
                  </p>
                )}
              </div>
              <span className="text-[11px] font-mono text-slate-300 shrink-0 tabular-nums">
                {formatTimecode(runningJob.elapsedSec)}
              </span>
            </div>

            {isWarning && (
              <p className="text-[11px] text-amber-300 leading-relaxed">
                งานนี้ใช้เวลานานกว่าปกติ ({runningJob.elapsedSec} วิ) คุณสามารถลองใหม่หรือยกเลิกเพื่อล้างคิวได้ทันที
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {isWarning && (
                <button
                  type="button"
                  onClick={() => editorTaskQueue.retryCurrentJob()}
                  className="min-h-[34px] px-2.5 rounded-lg border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  ลองใหม่
                </button>
              )}
              {runningJob.canCancel && (
                <button
                  type="button"
                  onClick={() => editorTaskQueue.cancelAll()}
                  className="min-h-[34px] px-2.5 rounded-lg border border-rose-500/45 bg-rose-950/40 hover:bg-rose-900/50 text-rose-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  ยกเลิกและล้างคิว
                </button>
              )}
            </div>
          </div>

          {/* Waiting Job Row (Slot 2) */}
          {waitingJob && (
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-200 truncate">
                  รอคิว (2/2): {waitingJob.labelThai}
                </p>
                {waitingJob.detailThai && (
                  <p className="text-[10px] text-slate-400 truncate">
                    {waitingJob.detailThai}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => editorTaskQueue.removeQueuedJob(waitingJob.id)}
                className="min-h-[32px] px-2 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-rose-300 text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                ลบออกจากคิว
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
