"use client";

import * as React from "react";
import { Sparkles, X } from "lucide-react";
import type { ActiveMicroHint } from "@/lib/onboarding/onboarding-storage";

interface MicroHintPillProps {
  hint: ActiveMicroHint | null;
  onDismiss: (hintId: ActiveMicroHint["id"]) => void;
}

/**
 * Layer 3 — One-time contextual Midnight Ice glass micro-hint pill.
 * Non-blocking and shown at most once per device.
 */
export function MicroHintPill({ hint, onDismiss }: MicroHintPillProps) {
  if (!hint) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] rounded-full border border-sky-300/35 bg-[#0D111A]/88 backdrop-blur-xl px-3.5 py-1.5 shadow-xl flex items-center gap-2 text-xs text-sky-100"
    >
      <Sparkles className="h-3.5 w-3.5 text-sky-300 shrink-0" />
      <span className="truncate">{hint.messageThai}</span>
      <button
        type="button"
        onClick={() => onDismiss(hint.id)}
        aria-label="ปิดคำแนะนำ"
        className="h-5 w-5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
