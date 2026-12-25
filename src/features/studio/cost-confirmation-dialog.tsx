"use client";

import * as React from "react";
import { AlertTriangle, DollarSign, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { DurationOption, StudioMode } from "@/types/studio";

export interface CostConfirmationDetails {
  modelName: string;
  mode: StudioMode;
  durationSeconds: DurationOption;
  resolution: "480P" | "768P" | "1080P";
  generateAudio: boolean;
  estimatedCostUsd: number;
  disclaimerTh: string;
}

interface CostConfirmationDialogProps {
  open: boolean;
  submitting: boolean;
  details: CostConfirmationDetails;
  onConfirm: () => void;
  onCancel: () => void;
}

export function CostConfirmationDialog({
  open,
  submitting,
  details,
  onConfirm,
  onCancel,
}: CostConfirmationDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cost-confirm-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !submitting && onCancel()}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0B1222] shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <DollarSign className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <h2
                id="cost-confirm-title"
                className="text-base font-semibold text-white"
              >
                ยืนยันค่าใช้จ่ายก่อนสร้างวิดีโอ
              </h2>
              <p className="text-xs text-slate-400">
                กรุณาตรวจสอบรายละเอียดก่อนส่งคำสั่งไปยัง fal.ai
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={submitting}
            onClick={onCancel}
            aria-label="ปิดหน้าต่างยืนยัน"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2.5 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">โมเดลที่เลือก</span>
            <span className="font-medium text-slate-100">{details.modelName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">ประเภทการสร้าง</span>
            <Badge variant="secondary">
              {details.mode === "text-to-video"
                ? "ข้อความเป็นวิดีโอ (Text-to-Video)"
                : "ภาพเป็นวิดีโอ (Image-to-Video)"}
            </Badge>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">ความยาววิดีโอ</span>
            <span className="font-mono text-slate-100">
              {details.durationSeconds} วินาที
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">ความละเอียด</span>
            <span className="font-mono text-slate-100">{details.resolution}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">การสร้างเสียงประกอบ</span>
            <span className="text-slate-100">
              {details.generateAudio ? "เปิด (Generate Audio)" : "ปิด (ไม่มีเสียง)"}
            </span>
          </div>
          <div className="pt-2.5 mt-2 border-t border-slate-800 flex items-center justify-between">
            <span className="font-medium text-slate-200">ประมาณการค่าใช้จ่าย</span>
            <span className="text-lg font-bold font-mono text-blue-300">
              ${details.estimatedCostUsd.toFixed(2)} USD
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-3 flex items-start gap-2 text-xs text-amber-200/90 leading-relaxed">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{details.disclaimerTh}</span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button
            type="button"
            variant="ghost"
            disabled={submitting}
            onClick={onCancel}
          >
            ยกเลิก
          </Button>
          <Button type="button" disabled={submitting} onClick={onConfirm}>
            <Sparkles className="h-4 w-4" />
            {submitting ? "กำลังส่งคำสั่ง..." : "ยืนยันและส่งสร้างวิดีโอ"}
          </Button>
        </div>
      </div>
    </div>
  );
}
