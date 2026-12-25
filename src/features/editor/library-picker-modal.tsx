"use client";

import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Film, FolderOpen, Plus, X } from "lucide-react";
import { db } from "@/lib/db/database";
import type { GenerationRecord, MediaAssetRecord } from "@/types/studio";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface LibraryVideoChoice {
  key: string;
  title: string;
  durationSec: number;
  videoBlob?: Blob;
  mediaAssetId?: string;
  generationId?: string;
  videoUrlFallback?: string;
  subtitle: string;
}

interface LibraryPickerModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (choices: LibraryVideoChoice[]) => Promise<void>;
}

export function LibraryPickerModal({
  open,
  onClose,
  onImport,
}: LibraryPickerModalProps) {
  const generations = useLiveQuery(
    () =>
      db.generations
        .orderBy("createdAt")
        .reverse()
        .filter((g) => g.status === "completed" && Boolean(g.videoUrl))
        .toArray(),
    []
  );
  const mediaVideos = useLiveQuery(
    () =>
      db.media_assets
        .where("category")
        .equals("generated-video")
        .reverse()
        .toArray(),
    []
  );

  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(
    new Set()
  );
  const [isImporting, setIsImporting] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setSelectedKeys(new Set());
      setIsImporting(false);
    }
  }, [open]);

  const choices = React.useMemo<LibraryVideoChoice[]>(() => {
    const list: LibraryVideoChoice[] = [];

    (mediaVideos ?? []).forEach((asset: MediaAssetRecord) => {
      if (!asset.blob) return;
      list.push({
        key: `asset:${asset.id}`,
        title: asset.name,
        durationSec: asset.durationSeconds ?? 5,
        videoBlob: asset.blob,
        mediaAssetId: asset.id,
        subtitle: `ไฟล์ในเครื่อง (IndexedDB) · ${asset.mimeType}`,
      });
    });

    (generations ?? []).forEach((gen: GenerationRecord) => {
      if (!gen.videoUrl) return;
      list.push({
        key: `gen:${gen.id}`,
        title:
          gen.title || gen.promptTh || gen.enhancedPromptEn || gen.promptEn,
        durationSec: gen.durationSeconds || 5,
        generationId: gen.id,
        videoUrlFallback: gen.videoUrl,
        subtitle: `${gen.modelName || gen.modelId} · ${gen.resolution} · ${gen.durationSeconds}s`,
      });
    });

    return list;
  }, [generations, mediaVideos]);

  if (!open) return null;

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    const picked = choices.filter((c) => selectedKeys.has(c.key));
    if (picked.length === 0) return;
    setIsImporting(true);
    try {
      await onImport(picked);
      onClose();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] rounded-2xl border border-slate-700 bg-[#0B1222] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="h-5 w-5 text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                ดึงคลิปวิดีโอจากคลังผลงาน (Library)
              </h2>
              <p className="text-xs text-slate-400">
                เลือกคลิปที่สร้างเสร็จแล้วจากฐานข้อมูล Dexie เดิมของโปรเจกต์
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          {choices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-10 text-center space-y-2">
              <Film className="h-8 w-8 text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
                ยังไม่มีคลิปวิดีโอที่สร้างเสร็จในคลังผลงาน
              </p>
              <p className="text-xs text-slate-500">
                คุณสามารถสร้างวิดีโอที่หน้า &ldquo;สร้างวิดีโอ&rdquo; หรืออัปโหลดไฟล์ .mp4 /
                .webm จากเครื่องโดยตรงในหน้า Editor ได้ทันที
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {choices.map((item) => {
                const checked = selectedKeys.has(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleSelect(item.key)}
                    className={`w-full text-left rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      checked
                        ? "border-blue-500 bg-blue-600/15"
                        : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-6 w-6 rounded-md border flex items-center justify-center shrink-0 ${
                          checked
                            ? "border-blue-400 bg-blue-600 text-white"
                            : "border-slate-600 bg-slate-950"
                        }`}
                      >
                        {checked && <Check className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="shrink-0 font-mono">
                      {item.durationSec}s
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-800 bg-slate-950/60">
          <span className="text-xs text-slate-400">
            เลือกแล้ว {selectedKeys.size} คลิป
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button
              type="button"
              disabled={selectedKeys.size === 0 || isImporting}
              onClick={() => void handleConfirmImport()}
            >
              <Plus className="h-4 w-4" />
              {isImporting
                ? "กำลังนำเข้า..."
                : `นำเข้าสู่โปรเจกต์ (${selectedKeys.size})`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
