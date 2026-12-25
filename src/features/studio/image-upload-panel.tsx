"use client";

import * as React from "react";
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { validateImageFile } from "@/lib/media/image-validator";
import { formatBytes } from "@/hooks/use-storage-estimate";
import type { MediaAssetRecord } from "@/types/studio";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface ImageUploadPanelProps {
  asset: MediaAssetRecord | null;
  previewUrl: string | null;
  disabled?: boolean;
  onUploadFile: (
    file: File,
    dimensions?: { width: number; height: number }
  ) => Promise<void>;
  onRemoveImage: () => Promise<void>;
}

async function readImageDimensions(
  file: File
): Promise<{ width: number; height: number } | undefined> {
  if (typeof window === "undefined") return undefined;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

export function ImageUploadPanel({
  asset,
  previewUrl,
  disabled,
  onUploadFile,
  onRemoveImage,
}: ImageUploadPanelProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const processFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setErrorMessage(
        validation.errorMessageTh ?? "ไฟล์ภาพไม่ผ่านการตรวจสอบ"
      );
      return;
    }

    setBusy(true);
    try {
      const dimensions = await readImageDimensions(file);
      await onUploadFile(file, dimensions);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled || busy) return;
    const file = e.dataTransfer.files?.[0];
    void processFile(file);
  };

  return (
    <Card className="border-slate-800">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">ภาพต้นฉบับสำหรับฉากนี้</CardTitle>
        <CardDescription>
          รองรับ JPG, JPEG, PNG และ WEBP (สูงสุด 15 MB) — บันทึกเฉพาะในเครื่อง (ยังไม่ส่งออกไปยังคลาวด์)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          disabled={disabled || busy}
          onChange={(e) => void processFile(e.target.files?.[0])}
        />

        {asset && previewUrl ? (
          <div className="space-y-3">
            <div className="relative rounded-xl border border-slate-800 bg-[#050811] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={asset.name}
                className="w-full max-h-56 object-contain mx-auto"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="min-w-0">
                <p className="font-medium text-slate-200 truncate">
                  {asset.name}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  {formatBytes(asset.sizeBytes)}
                  {asset.width && asset.height
                    ? ` · ${asset.width}×${asset.height}px`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  เปลี่ยนภาพ
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void onRemoveImage()}
                  className="text-slate-400 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบภาพ
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => !disabled && !busy && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !disabled && !busy) {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`rounded-xl border border-dashed p-6 text-center space-y-2.5 transition-colors cursor-pointer ${
              dragging
                ? "border-blue-500 bg-blue-950/25"
                : "border-slate-700 bg-slate-950/50 hover:border-slate-500"
            }`}
          >
            <div className="mx-auto h-10 w-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
              {dragging ? (
                <UploadCloud className="h-5 w-5 text-blue-400" />
              ) : (
                <ImagePlus className="h-5 w-5 text-slate-400" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-200">
                {busy
                  ? "กำลังบันทึกภาพลงเครื่อง..."
                  : "ลากไฟล์ภาพมาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์"}
              </p>
              <p className="text-xs text-slate-500">
                JPG, JPEG, PNG, WEBP · สูงสุด 15 MB · เชื่อมโยงกับฉากปัจจุบันอัตโนมัติ
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <p className="text-xs text-red-400" role="alert">
            {errorMessage}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
