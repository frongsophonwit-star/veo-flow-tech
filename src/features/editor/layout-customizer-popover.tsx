"use client";

import * as React from "react";
import { RotateCcw, SlidersHorizontal, Sparkles, X } from "lucide-react";
import type {
  EditorUiMode,
  EditorWorkspacePrefs,
  EnabledToolTabs,
  TimelineDensity,
} from "@/hooks/use-editor-workspace-prefs";
import { cn } from "@/lib/utils";

interface LayoutCustomizerPopoverProps {
  prefs: EditorWorkspacePrefs;
  compact?: boolean;
  onSetUiMode: (mode: EditorUiMode) => void;
  onUpdatePrefs: (
    updater: (prev: EditorWorkspacePrefs) => EditorWorkspacePrefs
  ) => void;
  onToggleToolTab: (key: keyof EnabledToolTabs) => void;
  onResetPrefs: () => void;
}

const TOOL_LABELS: { key: keyof EnabledToolTabs; labelTh: string }[] = [
  { key: "trimSpeed", labelTh: "ตัดแต่ง / ความเร็ว" },
  { key: "colorEffects", labelTh: "สี / เอฟเฟกต์" },
  { key: "audio", labelTh: "เสียง / อัดพากย์" },
  { key: "text", labelTh: "ข้อความ / ซับไทย" },
  { key: "transitions", labelTh: "ทรานซิชัน" },
  { key: "bgmSfx", labelTh: "เพลง BGM / SFX" },
  { key: "aiAssist", labelTh: "ผู้ช่วย AI" },
];

export function LayoutCustomizerPopover({
  prefs,
  compact = false,
  onSetUiMode,
  onUpdatePrefs,
  onToggleToolTab,
  onResetPrefs,
}: LayoutCustomizerPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="ปรับหน้าจอและเครื่องมือ"
        title="ปรับหน้าจอ (โหมดเรียบง่าย / โปร / ซ่อนแผง)"
        className={cn(
          "rounded-md border font-medium flex items-center gap-1 transition-colors cursor-pointer shrink-0",
          compact ? "h-8 px-2 text-[11px]" : "h-7 px-2.5 text-[11px]",
          open
            ? "border-cyan-500/60 bg-cyan-600/20 text-cyan-200"
            : "border-[#2a303c] bg-[#1a1e27] text-slate-300 hover:text-white hover:bg-[#232936]"
        )}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
        <span className={compact ? "hidden sm:inline" : ""}>ปรับหน้าจอ</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 z-50 w-72 sm:w-80 rounded-xl border border-[#2d3442] bg-[#12151b]/98 backdrop-blur-md shadow-2xl p-3.5 space-y-3.5 text-slate-200">
          <div className="flex items-center justify-between border-b border-[#242933] pb-2">
            <span className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              ปรับแต่งหน้าจอตัดต่อ
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="ปิดหน้าต่างปรับหน้าจอ"
              className="h-6 w-6 rounded hover:bg-[#1e232d] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 1-Click Mode Switch: Easy vs Pro */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-400">
              รูปแบบหน้าจอทำงาน
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  {
                    id: "easy",
                    title: "โหมดเรียบง่าย",
                    hint: "โล่งตา เหมาะมือใหม่",
                  },
                  {
                    id: "pro",
                    title: "โหมดโปร",
                    hint: "ครบทุกแผงแบบ Premiere",
                  },
                ] as { id: EditorUiMode; title: string; hint: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSetUiMode(m.id)}
                  className={cn(
                    "rounded-lg border p-2 text-left transition-colors cursor-pointer",
                    prefs.uiMode === m.id
                      ? "border-cyan-400 bg-cyan-600/20 text-white"
                      : "border-[#242933] bg-[#161920] text-slate-300 hover:border-slate-600"
                  )}
                >
                  <div className="text-xs font-semibold">{m.title}</div>
                  <div className="text-[10px] text-slate-400">{m.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Desktop Panel Toggles */}
          <div className="hidden lg:block space-y-1.5 border-t border-[#242933] pt-2.5">
            <span className="text-[11px] font-medium text-slate-400">
              แสดง / ซ่อนแผงหน้าจอ (Desktop)
            </span>
            <div className="space-y-1">
              {(
                [
                  { key: "showMediaBin", label: "แผงคลังสื่อและเครื่องมือ (ซ้าย)" },
                  { key: "showInspector", label: "แผงปรับแต่งช็อต (ขวา)" },
                  { key: "showVuMeter", label: "มาตรวัดระดับเสียง (VU Meter)" },
                ] as {
                  key: "showMediaBin" | "showInspector" | "showVuMeter";
                  label: string;
                }[]
              ).map((panel) => (
                <label
                  key={panel.key}
                  className="flex items-center justify-between text-xs py-1 px-1.5 rounded hover:bg-[#1a1f29] cursor-pointer"
                >
                  <span>{panel.label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[panel.key]}
                    onChange={(e) =>
                      onUpdatePrefs((prev) => ({
                        ...prev,
                        [panel.key]: e.target.checked,
                      }))
                    }
                    className="accent-cyan-500 h-3.5 w-3.5 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Timeline Density Toggle */}
          <div className="hidden lg:flex items-center justify-between gap-2 border-t border-[#242933] pt-2.5">
            <span className="text-[11px] font-medium text-slate-400">
              ความสูงไทม์ไลน์
            </span>
            <div className="inline-flex rounded-md border border-[#2a303c] bg-[#0f1115] p-0.5">
              {(
                [
                  { id: "compact", label: "กะทัดรัด" },
                  { id: "normal", label: "ปกติ" },
                ] as { id: TimelineDensity; label: string }[]
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() =>
                    onUpdatePrefs((prev) => ({ ...prev, timelineDensity: d.id }))
                  }
                  className={cn(
                    "h-6 px-2.5 rounded text-[11px] font-medium cursor-pointer transition-colors",
                    prefs.timelineDensity === d.id
                      ? "bg-cyan-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tool Visibility Checkboxes */}
          <div className="space-y-1.5 border-t border-[#242933] pt-2.5">
            <span className="text-[11px] font-medium text-slate-400">
              แสดงเครื่องมือที่ใช้งานบ่อย
            </span>
            <div className="grid grid-cols-2 gap-1">
              {TOOL_LABELS.map((tool) => (
                <label
                  key={tool.key}
                  className="flex items-center gap-1.5 text-[11px] py-1 px-1.5 rounded hover:bg-[#1a1f29] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={prefs.enabledToolTabs[tool.key]}
                    onChange={() => onToggleToolTab(tool.key)}
                    className="accent-cyan-500 h-3.5 w-3.5 cursor-pointer shrink-0"
                  />
                  <span className="truncate">{tool.labelTh}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Reset Button */}
          <div className="border-t border-[#242933] pt-2 flex justify-end">
            <button
              type="button"
              onClick={onResetPrefs}
              className="h-7 px-2.5 rounded-md bg-[#1a1e27] hover:bg-[#242a36] border border-[#2a303c] text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              รีเซ็ตค่าเริ่มต้น
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
