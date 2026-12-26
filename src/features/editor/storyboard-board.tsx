"use client";

import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Film,
  FolderOpen,
  GripVertical,
  Mic,
  Scissors,
  Trash2,
  Upload,
  VolumeX,
} from "lucide-react";
import type { AudioAsset, EditorShot } from "@/types/studio";
import {
  formatDurationShort,
  getShotEffectiveDuration,
} from "@/lib/video/media-helpers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface StoryboardBoardProps {
  shots: EditorShot[];
  selectedShotId: string | null;
  audioAssetMap: Map<string, AudioAsset>;
  isImporting: boolean;
  onSelectShot: (shotId: string) => void;
  onUploadVideos: (files: FileList) => void;
  onOpenLibraryPicker: () => void;
  onReorderShot: (fromIndex: number, toIndex: number) => void;
  onDuplicateShot: (shotId: string) => void;
  onSplitShot: (shotId: string) => void;
  onDeleteShot: (shotId: string) => void;
}

export function StoryboardBoard({
  shots,
  selectedShotId,
  audioAssetMap,
  isImporting,
  onSelectShot,
  onUploadVideos,
  onOpenLibraryPicker,
  onReorderShot,
  onDuplicateShot,
  onSplitShot,
  onDeleteShot,
}: StoryboardBoardProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [draggedIndex, setDraggedIndex] = React.useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = React.useState<number | null>(null);

  const sortedShots = React.useMemo(
    () => [...shots].sort((a, b) => a.order - b.order),
    [shots]
  );

  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            การ์ดช็อตเรียงลำดับ ({sortedShots.length} ช็อต)
          </h2>
          <span className="hidden sm:inline text-xs text-slate-500">
            ลากวางเพื่อสลับลำดับ หรือใช้ปุ่มลูกศรซ้าย/ขวาบนมือถือ
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,.mp4,.webm"
            multiple
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadVideos(e.target.files);
              }
              e.target.value = "";
            }}
            className="hidden"
          />
          <Button
            type="button"
            size="sm"
            className="min-h-11 lg:min-h-9 flex-1 sm:flex-none"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            {isImporting ? "กำลังนำเข้า..." : "อัปโหลดคลิป (.mp4/.webm)"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-11 lg:min-h-9 flex-1 sm:flex-none"
            onClick={onOpenLibraryPicker}
          >
            <FolderOpen className="h-4 w-4" />
            ดึงคลิปจาก Library
          </Button>
        </div>
      </div>

      {/* Cards Grid / Horizontal Track */}
      {sortedShots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-10 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
            <Film className="h-6 w-6 text-slate-500" />
          </div>
          <p className="text-sm font-medium text-slate-300">
            เริ่มสร้างสตอรี่บอร์ดของคุณ
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            อัปโหลดคลิปวิดีโอหลายไฟล์พร้อมกัน หรือดึงคลิปที่สร้างไว้จากคลังผลงาน (Library)
            เพื่อนำมาเรียงลำดับ ตัดแต่ง และใส่เสียงพากย์ไทย
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {sortedShots.map((shot, idx) => {
            const isSelected = shot.id === selectedShotId;
            const voiceAsset = shot.voiceAssetId
              ? audioAssetMap.get(shot.voiceAssetId)
              : undefined;
            const effectiveDur = getShotEffectiveDuration(shot);

            return (
              <div
                key={shot.id}
                draggable
                onDragStart={(e) => {
                  setDraggedIndex(idx);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(idx));
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from =
                    draggedIndex ??
                    Number.parseInt(e.dataTransfer.getData("text/plain"), 10);
                  if (Number.isInteger(from) && from !== idx) {
                    onReorderShot(from, idx);
                  }
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                onClick={() => onSelectShot(shot.id)}
                className={cn(
                  "rounded-xl border bg-slate-950/75 overflow-hidden transition-all cursor-pointer flex flex-col",
                  isSelected
                    ? "border-blue-500 ring-2 ring-blue-500/30 shadow-lg shadow-blue-950/40"
                    : "border-slate-800 hover:border-slate-700",
                  dragOverIndex === idx &&
                    draggedIndex !== idx &&
                    "border-emerald-400 ring-2 ring-emerald-400/30"
                )}
              >
                {/* Thumbnail */}
                <div className="relative aspect-video bg-[#050811] border-b border-slate-800/80 flex items-center justify-center overflow-hidden">
                  {shot.thumbnailDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={shot.thumbnailDataUrl}
                      alt={shot.title}
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  ) : (
                    <Film className="h-7 w-7 text-slate-600" />
                  )}

                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    <span className="rounded-md bg-black/75 border border-slate-700 px-2 py-0.5 text-xs font-bold text-white flex items-center gap-1">
                      <GripVertical className="h-3 w-3 text-slate-400" />#{idx + 1}
                    </span>
                  </div>

                  <div className="absolute bottom-2 right-2 flex items-center gap-1">
                    {shot.muted && (
                      <span className="rounded bg-red-950/85 border border-red-500/40 px-1.5 py-0.5 text-[10px] text-red-300 flex items-center gap-0.5">
                        <VolumeX className="h-2.5 w-2.5" />
                        Mute
                      </span>
                    )}
                    <span className="rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-mono text-slate-100">
                      {formatDurationShort(effectiveDur)}
                    </span>
                  </div>
                </div>

                {/* Card Meta */}
                <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {shot.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {voiceAsset ? (
                        <Badge variant="default" className="text-[11px] max-w-full">
                          <Mic className="h-3 w-3 shrink-0" />
                          <span className="truncate">{voiceAsset.name}</span>
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[11px] text-slate-400">
                          <Mic className="h-3 w-3 shrink-0 opacity-60" />
                          ยังไม่มีเสียงพากย์
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Card Actions (Touch-Friendly >= 44px on mobile) */}
                  <div
                    className="flex items-center justify-between gap-1 pt-2 border-t border-slate-800/80"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 lg:h-8 lg:w-8"
                        disabled={idx === 0}
                        onClick={() => onReorderShot(idx, idx - 1)}
                        aria-label="เลื่อนช็อตไปทางซ้าย"
                        title="เลื่อนซ้าย"
                      >
                        <ArrowLeft className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 lg:h-8 lg:w-8"
                        disabled={idx === sortedShots.length - 1}
                        onClick={() => onReorderShot(idx, idx + 1)}
                        aria-label="เลื่อนช็อตไปทางขวา"
                        title="เลื่อนขวา"
                      >
                        <ArrowRight className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 lg:h-8 lg:w-8"
                        onClick={() => onDuplicateShot(shot.id)}
                        aria-label="ทำซ้ำช็อต"
                        title="ทำซ้ำ (Duplicate)"
                      >
                        <Copy className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 lg:h-8 lg:w-8"
                        disabled={effectiveDur < 0.4}
                        onClick={() => onSplitShot(shot.id)}
                        aria-label="แบ่งครึ่งช็อต"
                        title="แบ่งครึ่งช็อต (Split)"
                      >
                        <Scissors className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 lg:h-8 lg:w-8 text-slate-400 hover:text-red-400"
                        onClick={() => onDeleteShot(shot.id)}
                        aria-label="ลบช็อต"
                        title="ลบช็อต"
                      >
                        <Trash2 className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
