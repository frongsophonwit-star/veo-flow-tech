"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import {
  computeTourCardPlacement,
  markSpotlightTourCompleted,
  markSpotlightTourSkipped,
  type TourRect,
} from "@/lib/onboarding/onboarding-storage";

export interface SpotlightTourStep {
  target: string;
  titleThai: string;
  bodyThai: string;
}

export const EDITOR_SPOTLIGHT_STEPS: SpotlightTourStep[] = [
  {
    target: "preview-player",
    titleThai: "จอพรีวิวและคุมเสียง",
    bodyThai:
      "กดเล่นเช็กภาพสด และแตะปุ่มลำโพงข้างปุ่มเล่นเมื่อต้องการปิดเสียงชั่วคราว",
  },
  {
    target: "timeline-v1",
    titleThai: "เรียงคลิปและตัดต่อตรงนี้",
    bodyThai:
      "แตะคลิปเพื่อตัดแบ่ง/ปรับความเร็ว/ใส่สี และแตะ + ท้ายแถวเพื่อเพิ่มวิดีโอหรือรูปภาพ",
  },
  {
    target: "audio-entry",
    titleThai: "เพิ่มเสียงให้คลิปมีชีวิต",
    bodyThai:
      "เลือกเพลง/เอฟเฟกต์ฟรี, อัดพากย์สด, ดึงเสียงจากวิดีโอ หรือพิมพ์สคริปต์ให้ AI อ่าน (TTS)",
  },
  {
    target: "more-menu",
    titleThai: "ฟีเจอร์โปรซ่อนอยู่นี่",
    bodyThai:
      "รวมผู้ช่วย AI, สำรองลง Google Drive, ตั้งค่าคีย์ส่วนตัว (BYOK), และคีย์ลัดไว้ไม่ให้รกหน้าจอ",
  },
  {
    target: "export-btn",
    titleThai: "พร้อมแล้วส่งออกได้เลย",
    bodyThai:
      "บันทึกเป็นไฟล์ MP4 ลงเครื่อง หรือกดแชร์ตรงไปยัง TikTok / LINE / YouTube ได้ทันที",
  },
];

interface SpotlightTourProps {
  open: boolean;
  onClose: () => void;
}

function measureTargetRect(targetAttr: string): TourRect | null {
  if (typeof document === "undefined") return null;
  const nodes = document.querySelectorAll<HTMLElement>(
    `[data-tour="${targetAttr}"]`
  );
  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 4 && rect.height > 4) {
      return {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      };
    }
  }
  return null;
}

export function SpotlightTour({ open, onClose }: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = React.useState(0);
  const [targetRect, setTargetRect] = React.useState<TourRect | null>(null);
  const [viewport, setViewport] = React.useState({ w: 1024, h: 768 });

  React.useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const activeStep = EDITOR_SPOTLIGHT_STEPS[stepIdx] ?? EDITOR_SPOTLIGHT_STEPS[0];

  const recalc = React.useCallback(() => {
    if (typeof window === "undefined") return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    setTargetRect(measureTargetRect(activeStep.target));
  }, [activeStep.target]);

  React.useEffect(() => {
    if (!open) return;
    recalc();
    const raf = window.requestAnimationFrame(recalc);
    window.addEventListener("resize", recalc);
    window.addEventListener("orientationchange", recalc);
    window.addEventListener("scroll", recalc, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", recalc);
      window.removeEventListener("orientationchange", recalc);
      window.removeEventListener("scroll", recalc, true);
    };
  }, [open, recalc]);

  const handleSkip = React.useCallback(() => {
    markSpotlightTourSkipped();
    onClose();
  }, [onClose]);

  const handleComplete = React.useCallback(() => {
    markSpotlightTourCompleted();
    onClose();
  }, [onClose]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleSkip]);

  if (!open) return null;

  const isLast = stepIdx === EDITOR_SPOTLIGHT_STEPS.length - 1;
  const placement = computeTourCardPlacement({
    targetRect,
    viewportWidth: viewport.w,
    viewportHeight: viewport.h,
    cardWidth: 320,
    cardHeight: 178,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-tour-title"
      className="fixed inset-0 z-[70]"
    >
      {/* Dimmed Backdrop with optional Spotlight Cutout */}
      {targetRect ? (
        <div
          aria-hidden="true"
          onClick={handleSkip}
          className="fixed inset-0"
          style={{ backgroundColor: "transparent" }}
        >
          <div
            className="fixed rounded-xl border border-sky-300/75 pointer-events-none transition-all duration-200"
            style={{
              top: Math.max(4, targetRect.top - 4),
              left: Math.max(4, targetRect.left - 4),
              width: targetRect.width + 8,
              height: targetRect.height + 8,
              boxShadow: "0 0 0 9999px rgba(4, 7, 13, 0.72), 0 0 24px rgba(125, 211, 252, 0.35)",
            }}
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          onClick={handleSkip}
          className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        />
      )}

      {/* Midnight Ice Glass Tour Card */}
      <div
        className="fixed z-[71] w-[min(320px,calc(100vw-24px))] rounded-2xl border border-white/15 bg-[#0D111A]/92 backdrop-blur-xl p-4 shadow-2xl space-y-3"
        style={{ top: placement.top, left: placement.left }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-6 w-6 rounded-lg bg-sky-300/15 border border-sky-300/35 flex items-center justify-center shrink-0">
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            </span>
            <h3
              id="spotlight-tour-title"
              className="text-sm font-semibold text-white truncate"
            >
              {activeStep.titleThai}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-mono tabular-nums text-sky-300/90">
              {stepIdx + 1}/{EDITOR_SPOTLIGHT_STEPS.length}
            </span>
            <button
              type="button"
              onClick={handleSkip}
              aria-label="ปิดทัวร์แนะนำการใช้งาน"
              className="h-6 w-6 rounded-md hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          {activeStep.bodyThai}
        </p>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleSkip}
            className="h-8 px-2.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            ข้าม
          </button>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                ย้อนกลับ
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  handleComplete();
                } else {
                  setStepIdx((i) =>
                    Math.min(EDITOR_SPOTLIGHT_STEPS.length - 1, i + 1)
                  );
                }
              }}
              className="h-8 px-3 rounded-lg bg-sky-300/20 border border-sky-300/45 hover:bg-sky-300/30 text-xs font-semibold text-sky-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isLast ? "เริ่มใช้งาน" : "ถัดไป"}</span>
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
