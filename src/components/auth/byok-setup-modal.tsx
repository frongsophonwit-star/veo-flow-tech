"use client";

import * as React from "react";
import {
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  dismissByokPromptForSession,
  getByokKeys,
  saveByokKeys,
} from "@/lib/ai/byok-storage";
import { Button } from "@/components/ui/button";

interface ByokSetupModalProps {
  open: boolean;
  uid: string | null;
  onClose: () => void;
  onSaved: (messageTh: string) => void;
}

function ByokSetupForm({
  uid,
  onClose,
  onSaved,
}: Omit<ByokSetupModalProps, "open">) {
  const [geminiKey, setGeminiKey] = React.useState(
    () => getByokKeys(uid).geminiKey
  );
  const [falKey, setFalKey] = React.useState(() => getByokKeys(uid).falKey);
  const [showGemini, setShowGemini] = React.useState(false);
  const [showFal, setShowFal] = React.useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveByokKeys({ geminiKey, falKey }, uid);
    onSaved("บันทึก API Key เรียบร้อยแล้ว");
    onClose();
  };

  const handleSkip = () => {
    if (uid) {
      dismissByokPromptForSession(uid);
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={handleSkip}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-700/90 bg-[#0B1222] shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700 mb-1" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
              <KeyRound className="h-5 w-5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="byok-modal-title"
                className="text-base sm:text-lg font-semibold text-white leading-snug"
              >
                เชื่อมต่อ API Key ของคุณ (ใช้โควตาส่วนตัว)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                ใส่คีย์ของคุณเพื่อใช้งานผู้ช่วย AI, สร้างภาพ และสร้างวิดีโอด้วยโควตาส่วนตัวได้ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="ปิดหน้าต่างตั้งค่า API Key"
            className="h-8 w-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4">
          {/* 1. Gemini API Key */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="modal-byok-gemini"
                className="text-xs font-medium text-slate-200"
              >
                Gemini API Key (สำหรับผู้ช่วย AI / สร้างภาพ / Veo)
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline shrink-0"
              >
                ขอคีย์ฟรีที่ Google AI Studio
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="relative">
              <input
                id="modal-byok-gemini"
                type={showGemini ? "text" : "password"}
                autoComplete="off"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="วาง Gemini API Key (เช่น AIza...)"
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950/90 pl-3.5 pr-11 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              <button
                type="button"
                onClick={() => setShowGemini((v) => !v)}
                aria-label={showGemini ? "ซ่อนคีย์ Gemini" : "แสดงคีย์ Gemini"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showGemini ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* 2. fal.ai API Key (optional) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="modal-byok-fal"
                className="text-xs font-medium text-slate-200"
              >
                fal.ai API Key (ไม่บังคับ — สำหรับโมเดลสร้างวิดีโอ Image-to-Video)
              </label>
              <a
                href="https://fal.ai/dashboard/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300 hover:underline shrink-0"
              >
                fal.ai Keys
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="relative">
              <input
                id="modal-byok-fal"
                type={showFal ? "text" : "password"}
                autoComplete="off"
                value={falKey}
                onChange={(e) => setFalKey(e.target.value)}
                placeholder="วาง fal.ai API Key (ไม่บังคับ)"
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-950/90 pl-3.5 pr-11 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              <button
                type="button"
                onClick={() => setShowFal((v) => !v)}
                aria-label={showFal ? "ซ่อนคีย์ fal.ai" : "แสดงคีย์ fal.ai"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showFal ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-emerald-100/90 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              คีย์ของคุณจะถูกเก็บไว้ในเครื่องนี้เท่านั้น ไม่ส่งเก็บลงฐานข้อมูลเซิร์ฟเวอร์
            </span>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={handleSkip}
              className="min-h-[44px] w-full sm:w-auto text-slate-300"
            >
              ข้ามไปก่อน (ตั้งค่าทีหลังได้)
            </Button>
            <Button
              type="submit"
              className="min-h-[44px] w-full sm:w-auto bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold"
            >
              <Save className="h-4 w-4" />
              บันทึกและเริ่มใช้งาน
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ByokSetupModal(props: ByokSetupModalProps) {
  if (!props.open) return null;
  return (
    <ByokSetupForm
      key={props.uid ?? "guest"}
      uid={props.uid}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
