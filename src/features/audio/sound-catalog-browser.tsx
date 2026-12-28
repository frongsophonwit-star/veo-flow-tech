"use client";

import * as React from "react";
import {
  Check,
  Mic,
  Play,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { createAudioAsset, deleteAudioAsset } from "@/lib/db/database";
import {
  findDuplicateAudioAsset,
  inferAudioSourceBadgeThai,
} from "@/lib/audio/audio-utils";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  formatDurationShort,
  probeAudioDuration,
} from "@/lib/video/media-helpers";
import {
  BUILTIN_SOUND_CATALOG,
  filterSoundCatalog,
  loadExternalCc0Manifest,
  resolveCatalogSoundBlob,
  SOUND_CATEGORY_META,
  type SoundCatalogCategory,
  type SoundCatalogItem,
} from "@/lib/audio/sound-catalog";
import type { AudioAsset } from "@/types/studio";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SoundBrowserTab = "all" | SoundCatalogCategory | "mine";

export interface AddAudioTrackOptions {
  startTimeSec?: number;
  loop?: boolean;
  trackType?: "bgm" | "sfx";
}

interface SoundCatalogBrowserProps {
  mode: "editor" | "library";
  compact?: boolean;
  catalogScope?: "all" | "bgm" | "sfx";
  placedTrackNames?: Set<string>;
  audioAssets: AudioAsset[];
  currentTimeSec?: number;
  selectedShotAvailable?: boolean;
  onAddTrackToTimeline?: (asset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onAttachVoiceToShot?: (asset: AudioAsset) => void;
  onSavedToLibrary?: (asset: AudioAsset) => void;
  onSendToEditor?: (asset: AudioAsset) => void;
}

const FILTER_PILLS: { id: SoundBrowserTab; labelTh: string }[] = [
  { id: "all", labelTh: "ทั้งหมด" },
  { id: "nature", labelTh: "ธรรมชาติ" },
  { id: "cinematic", labelTh: "หนัง/ไซไฟ" },
  { id: "creator", labelTh: "คลิปสั้น/UI" },
  { id: "bgm", labelTh: "เพลง BGM" },
  { id: "mine", labelTh: "ไฟล์ของฉัน" },
];

export function SoundCatalogBrowser({
  mode,
  compact = false,
  catalogScope = "all",
  placedTrackNames,
  audioAssets,
  currentTimeSec = 0,
  selectedShotAvailable = false,
  onAddTrackToTimeline,
  onAttachVoiceToShot,
  onSavedToLibrary,
  onSendToEditor,
}: SoundCatalogBrowserProps) {
  const defaultTab: SoundBrowserTab =
    catalogScope === "bgm"
      ? "bgm"
      : catalogScope === "sfx"
        ? "cinematic"
        : "all";
  const [activeTab, setActiveTab] = React.useState<SoundBrowserTab>(defaultTab);

  React.useEffect(() => {
    if (catalogScope === "bgm") setActiveTab("bgm");
    else if (catalogScope === "sfx") setActiveTab("cinematic");
    else setActiveTab("all");
  }, [catalogScope]);

  const visibleFilterPills = React.useMemo(() => {
    if (catalogScope === "bgm") {
      return FILTER_PILLS.filter(
        (p) => p.id === "bgm" || p.id === "nature" || p.id === "mine"
      );
    }
    if (catalogScope === "sfx") {
      return FILTER_PILLS.filter(
        (p) => p.id === "cinematic" || p.id === "creator" || p.id === "mine"
      );
    }
    return FILTER_PILLS;
  }, [catalogScope]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [externalItems, setExternalItems] = React.useState<SoundCatalogItem[]>([]);
  const [previewingId, setPreviewingId] = React.useState<string | null>(null);
  const [busyItemId, setBusyItemId] = React.useState<string | null>(null);
  const [justAddedId, setJustAddedId] = React.useState<string | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadNotice, setUploadNotice] = React.useState<string | null>(null);
  const [pendingDeleteAsset, setPendingDeleteAsset] =
    React.useState<AudioAsset | null>(null);

  const previewAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = React.useRef<string | null>(null);
  const uploadInputRef = React.useRef<HTMLInputElement | null>(null);

  // Load optional external CC0 manifest once
  React.useEffect(() => {
    let mounted = true;
    void loadExternalCc0Manifest().then((items) => {
      if (mounted && items.length > 0) {
        setExternalItems(items);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const stopPreview = React.useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.onended = null;
      previewAudioRef.current.onerror = null;
      previewAudioRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewingId(null);
  }, []);

  React.useEffect(() => {
    return () => stopPreview();
  }, [stopPreview]);

  const allCatalogItems = React.useMemo(
    () => [...BUILTIN_SOUND_CATALOG, ...externalItems],
    [externalItems]
  );

  const filteredCatalog = React.useMemo(() => {
    if (activeTab === "mine") return [];
    return filterSoundCatalog(allCatalogItems, activeTab, searchQuery);
  }, [allCatalogItems, activeTab, searchQuery]);

  const filteredMine = React.useMemo(() => {
    if (activeTab !== "mine" && activeTab !== "all") return [];
    const q = searchQuery.trim().toLowerCase();
    return audioAssets.filter(
      (a) => !q || a.name.toLowerCase().includes(q)
    );
  }, [audioAssets, activeTab, searchQuery]);

  const playBlobPreview = (id: string, blob: Blob, loop = false) => {
    if (previewingId === id) {
      stopPreview();
      return;
    }
    stopPreview();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.loop = loop;
    previewUrlRef.current = url;
    previewAudioRef.current = audio;
    setPreviewingId(id);
    audio.onended = () => {
      if (!loop) stopPreview();
    };
    audio.onerror = () => stopPreview();
    void audio.play().catch(() => stopPreview());
  };

  const handlePreviewCatalog = async (item: SoundCatalogItem) => {
    if (previewingId === item.id) {
      stopPreview();
      return;
    }
    try {
      const blob = await resolveCatalogSoundBlob(item);
      playBlobPreview(item.id, blob, item.loopable);
    } catch {
      stopPreview();
    }
  };

  /**
   * Persists a built-in sound into Dexie audioAssets ONLY when actually added
   * to the timeline or saved to library (avoids unnecessary IndexedDB bloat).
   */
  const ensureCatalogAssetInDexie = async (
    item: SoundCatalogItem
  ): Promise<AudioAsset> => {
    const existing = audioAssets.find(
      (a) => a.name === item.nameTh && a.category === item.defaultTrack
    );
    if (existing) return existing;

    const blob = await resolveCatalogSoundBlob(item);
    return createAudioAsset({
      name: item.nameTh,
      category: item.defaultTrack,
      mimeType: blob.type || "audio/wav",
      durationSec: item.durationSec,
      blob,
    });
  };

  const flashAdded = (id: string) => {
    setJustAddedId(id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === id ? null : curr));
    }, 1200);
  };

  const handleAddCatalogItem = async (
    item: SoundCatalogItem,
    loopFullClip: boolean
  ) => {
    setBusyItemId(item.id);
    try {
      const asset = await ensureCatalogAssetInDexie(item);
      if (mode === "editor" && onAddTrackToTimeline) {
        onAddTrackToTimeline(asset, {
          startTimeSec: loopFullClip
            ? 0
            : Math.max(0, Math.round(currentTimeSec * 10) / 10),
          loop: loopFullClip,
          trackType: item.defaultTrack,
        });
      } else if (mode === "library") {
        onSavedToLibrary?.(asset);
        if (loopFullClip && onSendToEditor) {
          onSendToEditor(asset);
        }
      }
      flashAdded(item.id);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleUploadLocalAudio = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const durationSec = await probeAudioDuration(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, "") || file.name;
      const existing = findDuplicateAudioAsset(audioAssets, {
        name: cleanName,
        sizeBytes: file.size,
        durationSec,
      });

      const targetAsset =
        existing ??
        (await createAudioAsset({
          name: cleanName,
          category: "bgm",
          mimeType: file.type || "audio/mpeg",
          durationSec,
          blob: file,
        }));

      if (existing) {
        setUploadNotice("ใช้ไฟล์เสียงที่มีอยู่แล้วในคลัง");
        window.setTimeout(() => setUploadNotice(null), 2800);
      }

      if (mode === "editor" && onAddTrackToTimeline) {
        onAddTrackToTimeline(targetAsset, { startTimeSec: 0, trackType: "bgm" });
      } else {
        onSavedToLibrary?.(targetAsset);
      }
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Copyright-Free Badge + Optional Quick Upload */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-950/35 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
          <ShieldCheck className="h-3 w-3 shrink-0" />
          <span>ไร้ลิขสิทธิ์ 100% · ใช้เชิงพาณิชย์ได้</span>
        </div>

        {mode === "editor" && (
          <>
            <input
              ref={uploadInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.ogg,audio/*"
              onChange={handleUploadLocalAudio}
              className="hidden"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-6 px-2 text-[10px] bg-[#1f2430] hover:bg-[#2a303e] border border-[#2d3442]"
              disabled={isUploading}
              onClick={() => uploadInputRef.current?.click()}
            >
              <Upload className="h-3 w-3" />
              {isUploading ? "..." : "อัปโหลด"}
            </Button>
          </>
        )}
      </div>

      {/* Thai Search Input */}
      {uploadNotice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-cyan-500/40 bg-cyan-950/35 px-2.5 py-1.5 text-[11px] text-cyan-200"
        >
          {uploadNotice}
        </div>
      )}
      <div className="relative">
        <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ค้นหาเสียง เช่น ฝน, ทะเล, วูบ, ไซไฟ..."
          className={cn(
            "w-full rounded-lg border border-[#2a303c] bg-[#0f1115] pl-8 pr-2.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500",
            compact ? "h-7 text-[11px]" : "h-9 text-xs"
          )}
        />
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {visibleFilterPills.map((pill) => {
          const active = activeTab === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setActiveTab(pill.id)}
              className={cn(
                "shrink-0 rounded-md border px-2 font-medium transition-colors cursor-pointer",
                compact ? "h-6 text-[10px]" : "h-8 text-xs",
                active
                  ? "border-emerald-500/60 bg-emerald-600/20 text-emerald-200"
                  : "border-[#242933] bg-[#12151b] text-slate-400 hover:text-slate-200"
              )}
            >
              {pill.labelTh}
              {pill.id === "mine" ? ` (${audioAssets.length})` : ""}
            </button>
          );
        })}
      </div>

      {/* Built-in + External CC0 Catalog List */}
      {activeTab !== "mine" && (
        <div
          className={cn(
            compact
              ? "space-y-1.5"
              : "grid grid-cols-1 sm:grid-cols-2 gap-2"
          )}
        >
          {filteredCatalog.length === 0 ? (
            <p className="text-[11px] text-slate-500 text-center py-4 col-span-full">
              ไม่พบเสียงที่ตรงกับคำค้นหา &ldquo;{searchQuery}&rdquo;
            </p>
          ) : (
            filteredCatalog.map((item) => {
              const isPlaying = previewingId === item.id;
              const isBusy = busyItemId === item.id;
              const wasAdded = justAddedId === item.id;
              const catMeta = SOUND_CATEGORY_META[item.category];

              return (
                <div
                  key={item.id}
                  className={cn(
                    "rounded-lg border bg-[#12151b] p-2 space-y-1.5 transition-colors",
                    isPlaying
                      ? "border-emerald-500/60 bg-emerald-950/20"
                      : "border-[#242933] hover:border-slate-700"
                  )}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-start gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => void handlePreviewCatalog(item)}
                        aria-label={
                          isPlaying
                            ? `หยุดฟัง ${item.nameTh}`
                            : `ฟังตัวอย่าง ${item.nameTh}`
                        }
                        title={isPlaying ? "หยุดฟัง" : "ฟังตัวอย่าง"}
                        className={cn(
                          "h-7 w-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors mt-0.5",
                          isPlaying
                            ? "bg-rose-600 text-white"
                            : "bg-[#1d222c] hover:bg-emerald-600/30 text-emerald-300"
                        )}
                      >
                        {isPlaying ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Play className="h-3 w-3 ml-0.5" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[11px] font-semibold text-slate-100 truncate">
                            {item.nameTh}
                          </p>
                          {placedTrackNames?.has(item.nameTh) && (
                            <span className="rounded bg-emerald-600/25 border border-emerald-500/50 px-1.5 py-0.2 text-[9px] font-semibold text-emerald-300 shrink-0">
                              วางแล้ว
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">
                          {catMeta.shortTh} · {item.durationSec.toFixed(1)} วิ
                          {item.loopable ? " · วนลูปเนียน" : ""}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAddCatalogItem(item, false)}
                      className="flex-1 h-6 px-2 rounded bg-[#1d222c] hover:bg-cyan-600/30 border border-[#2d3442] hover:border-cyan-500/50 text-[10px] font-medium text-slate-200 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {wasAdded ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>เพิ่มแล้ว</span>
                        </>
                      ) : mode === "editor" ? (
                        <>
                          <Plus className="h-3 w-3 text-cyan-300" />
                          <span>วางที่หัวอ่าน</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3 text-cyan-300" />
                          <span>บันทึกเข้าคลัง</span>
                        </>
                      )}
                    </button>

                    {item.loopable && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAddCatalogItem(item, true)}
                        title="วางตั้งแต่ 00:00 และวนลูปเต็มความยาวคลิปอัตโนมัติ"
                        className="h-6 px-2 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/45 text-[10px] font-medium text-emerald-200 flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Repeat className="h-3 w-3" />
                        <span>{mode === "editor" ? "วนเต็มคลิป" : "ใช้ใน Editor"}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* User's Saved Audio Files ("ไฟล์ของฉัน") */}
      {(activeTab === "mine" || (activeTab === "all" && mode === "editor" && filteredMine.length > 0)) && (
        <div className="space-y-1.5 pt-2 border-t border-[#242933]">
          <div className="text-[10px] font-semibold text-slate-400">
            ไฟล์เสียงในเครื่องของฉัน ({filteredMine.length})
          </div>
          {filteredMine.length === 0 ? (
            <p className="text-[11px] text-slate-500 text-center py-3">
              ยังไม่มีไฟล์เสียงที่บันทึกไว้ในเครื่อง
            </p>
          ) : (
            <div className="space-y-1.5">
              {filteredMine.map((asset) => {
                const isPlaying = previewingId === asset.id;
                return (
                  <div
                    key={asset.id}
                    className="rounded-lg border border-[#242933] bg-[#12151b] px-2 py-1.5 flex items-center justify-between gap-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => playBlobPreview(asset.id, asset.blob)}
                        aria-label={`ฟังตัวอย่าง ${asset.name}`}
                        className={cn(
                          "h-6 w-6 rounded flex items-center justify-center shrink-0 cursor-pointer",
                          isPlaying
                            ? "bg-rose-600 text-white"
                            : "bg-[#1d222c] text-emerald-300"
                        )}
                      >
                        {isPlaying ? (
                          <Square className="h-2.5 w-2.5 fill-current" />
                        ) : (
                          <Play className="h-2.5 w-2.5 ml-0.5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p
                            title={asset.name}
                            className="text-[11px] font-medium text-slate-100 truncate"
                          >
                            {asset.name}
                          </p>
                          <span className="rounded bg-slate-800/90 border border-slate-700 px-1.5 py-0.2 text-[9px] font-medium text-cyan-300 shrink-0">
                            {inferAudioSourceBadgeThai(asset)}
                          </span>
                        </div>
                        <p className="text-[9px] font-mono text-slate-400">
                          {asset.category.toUpperCase()} ·{" "}
                          {formatDurationShort(asset.durationSec)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {mode === "editor" &&
                      asset.category === "voice" &&
                      selectedShotAvailable &&
                      onAttachVoiceToShot ? (
                        <button
                          type="button"
                          onClick={() => onAttachVoiceToShot(asset)}
                          className="h-6 px-1.5 rounded bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-[10px] text-indigo-200 flex items-center gap-0.5 cursor-pointer"
                        >
                          <Mic className="h-2.5 w-2.5" />
                          พากย์
                        </button>
                      ) : mode === "editor" && onAddTrackToTimeline ? (
                        <button
                          type="button"
                          onClick={() =>
                            onAddTrackToTimeline(asset, {
                              startTimeSec:
                                asset.category === "sfx"
                                  ? Math.max(0, Math.round(currentTimeSec * 10) / 10)
                                  : 0,
                              trackType: asset.category === "sfx" ? "sfx" : "bgm",
                            })
                          }
                          className="h-6 px-1.5 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-[10px] text-emerald-200 flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          เพิ่ม
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setPendingDeleteAsset(asset)}
                        aria-label={`ลบไฟล์เสียง ${asset.name}`}
                        title="ลบไฟล์เสียงออกจากคลัง"
                        className="h-6 w-6 rounded hover:bg-rose-950/50 text-slate-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteAsset)}
        title="ยืนยันลบไฟล์เสียงออกจากคลัง?"
        description={
          pendingDeleteAsset
            ? `ต้องการลบ "${pendingDeleteAsset.name}" ออกจากไฟล์ในเครื่องใช่หรือไม่?`
            : ""
        }
        confirmLabel="ยืนยันลบไฟล์เสียง"
        onConfirm={async () => {
          if (!pendingDeleteAsset) return;
          if (previewingId === pendingDeleteAsset.id) {
            stopPreview();
          }
          await deleteAudioAsset(pendingDeleteAsset.id);
          setPendingDeleteAsset(null);
        }}
        onCancel={() => setPendingDeleteAsset(null)}
      />
    </div>
  );
}
