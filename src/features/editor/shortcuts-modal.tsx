"use client";

import * as React from "react";
import { Keyboard, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  labelTh: string;
}

interface ShortcutCategory {
  titleTh: string;
  items: ShortcutItem[];
}

const SHORTCUT_CATEGORIES: ShortcutCategory[] = [
  {
    titleTh: "การเล่นและหัวอ่าน (Playback)",
    items: [
      { keys: ["Space"], labelTh: "เล่น / หยุดชั่วคราว" },
      { keys: ["←", "→"], labelTh: "เลื่อนหัวอ่านทีละ 0.1 วินาที" },
      { keys: ["Shift", "← / →"], labelTh: "กระโดดหัวอ่านทีละ 1.0 วินาที" },
      { keys: ["J", "K", "L"], labelTh: "ย้อนกลับ / หยุด / เล่น (กด L ซ้ำเพื่อเร่ง 2x)" },
      { keys: ["Home", "End"], labelTh: "ไปจุดเริ่มเรื่อง (00:00) / ท้ายคลิป" },
    ],
  },
  {
    titleTh: "เครื่องมือตัดต่อ (Editing)",
    items: [
      { keys: ["V"], labelTh: "สลับเป็นเครื่องมือเลือก (Select)" },
      { keys: ["C"], labelTh: "ตัดแบ่งคลิปที่ตำแหน่งหัวอ่าน (Split)" },
      { keys: ["Delete", "Backspace"], labelTh: "ลบคลิปหรือแทร็กเสียงที่เลือก" },
      { keys: ["Ctrl / Cmd", "D"], labelTh: "ทำซ้ำช็อตที่เลือก (Duplicate)" },
      { keys: ["Ctrl / Cmd", "Z"], labelTh: "ย้อนกลับ (Undo)" },
      { keys: ["Ctrl / Cmd", "Shift", "Z"], labelTh: "ทำซ้ำคำสั่ง (Redo หรือ Ctrl+Y)" },
    ],
  },
  {
    titleTh: "ควบคุมแทร็ก (V2 / V1 / A1 / A2 / A3)",
    items: [
      { keys: ["1", "–", "5"], labelTh: "โฟกัสแทร็ก (1=V2, 2=V1, 3=A1, 4=A2, 5=A3)" },
      { keys: ["M"], labelTh: "เปิด/ปิดเสียง (Mute) แทร็กที่โฟกัสอยู่" },
      { keys: ["S"], labelTh: "ฟังเฉพาะแทร็กที่โฟกัส (Solo)" },
      { keys: ["H"], labelTh: "ซ่อน/แสดงภาพ (Eye) บนแทร็ก V1 หรือ V2" },
      { keys: ["Shift", "M"], labelTh: "ปิดเสียงทั้งหมด (Mute All)" },
    ],
  },
  {
    titleTh: "ซูมไทม์ไลน์และช่วยเหลือ",
    items: [
      { keys: ["+", "-"], labelTh: "ซูมเข้า / ซูมออกไทม์ไลน์" },
      { keys: ["\\", "Shift + Z"], labelTh: "ปรับซูมให้พอดีความยาวทั้งโปรเจกต์" },
      { keys: ["?"], labelTh: "เปิด / ปิดหน้าต่างคีย์ลัดนี้" },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="คีย์ลัดสำหรับห้องตัดต่อวิดีโอ"
        className="w-full max-w-2xl max-h-[85vh] rounded-2xl border border-[#2d3442] bg-[#12151b] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#242933] bg-[#161920]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-cyan-600/20 border border-cyan-500/35 flex items-center justify-center">
              <Keyboard className="h-4 w-4 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                คีย์ลัดห้องตัดต่อ (Keyboard Shortcuts)
              </h2>
              <p className="text-[11px] text-slate-400">
                คีย์ลัดปุ่มเดียวจะถูกปิดอัตโนมัติขณะพิมพ์ในช่องข้อความหรือค้นหา
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-slate-400 hover:text-white"
            onClick={onClose}
            aria-label="ปิดหน้าต่างคีย์ลัด"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {SHORTCUT_CATEGORIES.map((category) => (
            <div
              key={category.titleTh}
              className="rounded-xl border border-[#242933] bg-[#0f1115] p-3.5 space-y-2.5"
            >
              <h3 className="text-xs font-semibold text-cyan-300 border-b border-[#242933] pb-1.5">
                {category.titleTh}
              </h3>
              <div className="space-y-2">
                {category.items.map((item) => (
                  <div
                    key={item.labelTh}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-300 leading-snug">
                      {item.labelTh}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <kbd
                          key={`${k}-${idx}`}
                          className="rounded border border-[#2f3644] bg-[#1a1f29] px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-100 shadow-xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#242933] bg-[#161920] flex items-center justify-between text-[11px] text-slate-400">
          <span>กด Esc หรือ ? เพื่อปิดหน้าต่างนี้</span>
          <Button type="button" size="sm" className="h-7 px-3 text-xs" onClick={onClose}>
            เข้าใจแล้ว
          </Button>
        </div>
      </div>
    </div>
  );
}
