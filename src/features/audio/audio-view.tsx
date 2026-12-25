"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AudioLines,
  Check,
  Edit3,
  Film,
  Mic,
  Music,
  Pause,
  Play,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { SoundCatalogBrowser } from "./sound-catalog-browser";
import {
  createAudioAsset,
  db,
  deleteAudioAsset,
  renameAudioAsset,
  updateAudioAssetCategory,
} from "@/lib/db/database";
import { logAndFormatError } from "@/lib/errors/studio-error";
import {
  formatDurationShort,
  probeAudioDuration,
} from "@/lib/video/media-helpers";
import type { AudioAsset, AudioAssetCategory } from "@/types/studio";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type CategoryFilter = "all" | AudioAssetCategory;

const CATEGORY_META: Record<
  AudioAssetCategory,
  { label: string; shortLabel: string; badgeVariant: "default" | "warning" | "success" }
> = {
  voice: {
    label: "เสียงพากย์ (Voice)",
    shortLabel: "เสียงพากย์",
    badgeVariant: "default",
  },
  sfx: {
    label: "เอฟเฟกต์ (SFX)",
    shortLabel: "SFX",
    badgeVariant: "warning",
  },
  bgm: {
    label: "ดนตรีประกอบ (BGM)",
    shortLabel: "BGM",
    badgeVariant: "success",
  },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AudioView() {
  const router = useRouter();
  const audioAssets = useLiveQuery(
    () =>
      typeof window === "undefined"
        ? []
        : db.audioAssets.orderBy("createdAt").reverse().toArray(),
    []
  );

  const [activeFilter, setActiveFilter] = React.useState<CategoryFilter>("all");
  const [uploadCategory, setUploadCategory] =
    React.useState<AudioAssetCategory>("voice");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isUploading, setIsUploading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState("");
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );

  // Audio preview state with strict ObjectURL cleanup
  const [playingId, setPlayingId] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const currentUrlRef = React.useRef<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const stopPreview = React.useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    if (currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current);
      currentUrlRef.current = null;
    }
    setPlayingId(null);
  }, []);

  React.useEffect(() => {
    return () => {
      stopPreview();
    };
  }, [stopPreview]);

  const handleTogglePreview = (asset: AudioAsset) => {
    if (playingId === asset.id) {
      stopPreview();
      return;
    }

    stopPreview();
    const url = URL.createObjectURL(asset.blob);
    currentUrlRef.current = url;

    const el = audioRef.current ?? new Audio();
    audioRef.current = el;
    el.src = url;
    el.onended = () => {
      stopPreview();
    };
    el.onerror = () => {
      setErrorMessage("ไม่สามารถเล่นพรีวิวไฟล์เสียงนี้ได้");
      stopPreview();
    };

    setPlayingId(asset.id);
    void el.play().catch(() => {
      setErrorMessage("เบราว์เซอร์บล็อกการเล่นเสียงอัตโนมัติ กรุณากดเล่นอีกครั้ง");
      stopPreview();
    });
  };

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      let addedCount = 0;
      for (const file of Array.from(files)) {
        const durationSec = await probeAudioDuration(file);
        const cleanName = file.name.replace(/\.[^/.]+$/, "");
        await createAudioAsset({
          name: cleanName || file.name,
          category: uploadCategory,
          mimeType: file.type || "audio/mpeg",
          durationSec,
          blob: file,
        });
        addedCount += 1;
      }
      setStatusMessage(
        `อัปโหลดไฟล์เสียงสำเร็จ ${addedCount} ไฟล์ (${CATEGORY_META[uploadCategory].shortLabel})`
      );
    } catch (err) {
      const formatted = logAndFormatError(
        "AudioView.upload",
        err,
        "ไม่สามารถอัปโหลดไฟล์เสียงได้ กรุณาตรวจสอบรูปแบบไฟล์ (.mp3, .wav, .m4a)"
      );
      setErrorMessage(formatted.userMessageTh);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveRename = async (assetId: string) => {
    if (!renameDraft.trim()) return;
    await renameAudioAsset(assetId, renameDraft.trim());
    setRenamingId(null);
  };

  const handleDelete = async (assetId: string) => {
    if (playingId === assetId) {
      stopPreview();
    }
    await deleteAudioAsset(assetId);
    setConfirmDeleteId(null);
  };

  const handleSendToEditor = (asset: AudioAsset) => {
    stopPreview();
    router.push(`/editor?audioAssetId=${encodeURIComponent(asset.id)}`);
  };

  const counts = React.useMemo(() => {
    const list = audioAssets ?? [];
    return {
      all: list.length,
      voice: list.filter((a) => a.category === "voice").length,
      sfx: list.filter((a) => a.category === "sfx").length,
      bgm: list.filter((a) => a.category === "bgm").length,
    };
  }, [audioAssets]);

  const filteredAssets = React.useMemo(() => {
    const list = audioAssets ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((asset) => {
      const matchesCat =
        activeFilter === "all" || asset.category === activeFilter;
      const matchesQuery = !q || asset.name.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [audioAssets, activeFilter, searchQuery]);

  const renderCategoryIcon = (category: AudioAssetCategory) => {
    if (category === "voice") return <Mic className="h-4 w-4 text-blue-400" />;
    if (category === "sfx") return <Sparkles className="h-4 w-4 text-amber-400" />;
    return <Music className="h-4 w-4 text-emerald-400" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <AudioLines className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              คลังเสียงและเสียงพากย์
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              อัปโหลดเสียงพากย์ไทย เอฟเฟกต์เสียง (SFX) และดนตรีประกอบ (BGM)
              เก็บไว้ในเครื่องเพื่อส่งไปใช้ในห้องตัดต่อได้ทันที
            </p>
          </div>
        </div>
      </div>

      {/* Upload Box */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">อัปโหลดไฟล์เสียงเข้าคลังในเครื่อง</CardTitle>
          <CardDescription>
            รองรับไฟล์ .mp3, .wav, .m4a (เลือกหลายไฟล์พร้อมกันได้ จัดเก็บใน IndexedDB)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-slate-400">
                หมวดหมู่ที่จะอัปโหลด:
              </span>
              {(["voice", "sfx", "bgm"] as AudioAssetCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setUploadCategory(cat)}
                  className={cn(
                    "min-h-11 sm:min-h-9 px-3 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer",
                    uploadCategory === cat
                      ? "border-blue-500 bg-blue-600/20 text-blue-200"
                      : "border-slate-700 bg-slate-900/80 text-slate-300 hover:bg-slate-800"
                  )}
                >
                  {renderCategoryIcon(cat)}
                  {CATEGORY_META[cat].shortLabel}
                </button>
              ))}
            </div>

            <div className="sm:ml-auto">
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,audio/*"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <Button
                type="button"
                className="w-full sm:w-auto min-h-11 sm:min-h-10"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                {isUploading ? "กำลังบันทึกไฟล์เสียง..." : "เลือกไฟล์เสียง (.mp3 / .wav / .m4a)"}
              </Button>
            </div>
          </div>

          {statusMessage && (
            <p className="text-xs text-emerald-400">{statusMessage}</p>
          )}
          {errorMessage && (
            <p className="text-xs text-red-400">{errorMessage}</p>
          )}
        </CardContent>
      </Card>

      {/* Built-in 24 Copyright-Free Sounds Browser */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            คลังเสียงธรรมชาติ เอฟเฟกต์ และเพลงพื้นหลังในตัว (24 เสียง)
          </CardTitle>
          <CardDescription>
            สังเคราะห์แบบออฟไลน์ 16-bit WAV ไร้ลิขสิทธิ์ 100% ฟังตัวอย่างได้ทันที
            และบันทึกลงคลังหรือส่งไปใช้ในห้องตัดต่อได้เลย
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SoundCatalogBrowser
            mode="library"
            audioAssets={audioAssets ?? []}
            onSavedToLibrary={(asset) =>
              setStatusMessage(`บันทึก "${asset.name}" ลงคลังเสียงในเครื่องแล้ว`)
            }
            onSendToEditor={handleSendToEditor}
          />
        </CardContent>
      </Card>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: "all", label: `ทั้งหมด (${counts.all})` },
              { id: "voice", label: `เสียงพากย์ (${counts.voice})` },
              { id: "sfx", label: `SFX (${counts.sfx})` },
              { id: "bgm", label: `BGM (${counts.bgm})` },
            ] as { id: CategoryFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={cn(
                "min-h-11 sm:min-h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer",
                activeFilter === tab.id
                  ? "border-blue-500/50 bg-blue-600/20 text-blue-200"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200 hover:bg-slate-800/70"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อไฟล์เสียง..."
            className="w-full h-11 sm:h-9 rounded-lg border border-slate-700 bg-slate-900/90 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Audio List */}
      {filteredAssets.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
              <AudioLines className="h-6 w-6 text-slate-500" />
            </div>
            <p className="text-sm font-medium text-slate-300">
              {searchQuery || activeFilter !== "all"
                ? "ไม่พบไฟล์เสียงที่ตรงกับเงื่อนไขที่เลือก"
                : "ยังไม่มีไฟล์เสียงในคลัง — อัปโหลดเสียงพากย์หรือเพลงประกอบด้านบนได้เลย"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAssets.map((asset) => {
            const isPlaying = playingId === asset.id;
            const meta = CATEGORY_META[asset.category];
            return (
              <Card
                key={asset.id}
                className={cn(
                  "transition-colors",
                  isPlaying && "border-blue-500/60 bg-slate-900/95"
                )}
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <Button
                      type="button"
                      variant={isPlaying ? "default" : "secondary"}
                      size="icon"
                      className="h-11 w-11 shrink-0 rounded-xl"
                      onClick={() => handleTogglePreview(asset)}
                      aria-label={isPlaying ? "หยุดเล่นเสียง" : "เล่นพรีวิวเสียง"}
                    >
                      {isPlaying ? (
                        <Pause className="h-5 w-5" />
                      ) : (
                        <Play className="h-5 w-5 ml-0.5" />
                      )}
                    </Button>

                    <div className="flex-1 min-w-0 space-y-1">
                      {renamingId === asset.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                void handleSaveRename(asset.id);
                              }
                            }}
                            className="flex-1 h-9 rounded-md border border-blue-500 bg-slate-950 px-2.5 text-sm text-slate-100"
                          />
                          <Button
                            type="button"
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => void handleSaveRename(asset.id)}
                            aria-label="บันทึกชื่อใหม่"
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => setRenamingId(null)}
                            aria-label="ยกเลิกการแก้ชื่อ"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {asset.name}
                          </h3>
                          <Badge variant={meta.badgeVariant}>
                            {meta.shortLabel}
                          </Badge>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
                        <span>{formatDurationShort(asset.durationSec)}</span>
                        <span>·</span>
                        <span>{formatBytes(asset.blob.size)}</span>
                        <span>·</span>
                        <span>
                          {new Date(asset.createdAt).toLocaleDateString("th-TH")}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label="เปลี่ยนหมวดหมู่เสียง"
                        value={asset.category}
                        onChange={(e) =>
                          void updateAudioAssetCategory(
                            asset.id,
                            e.target.value as AudioAssetCategory
                          )
                        }
                        className="h-9 rounded-md border border-slate-700 bg-slate-950 px-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="voice">เสียงพากย์</option>
                        <option value="sfx">SFX</option>
                        <option value="bgm">BGM</option>
                      </select>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-9"
                        onClick={() => {
                          setRenamingId(asset.id);
                          setRenameDraft(asset.name);
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        แก้ชื่อ
                      </Button>

                      {confirmDeleteId === asset.id ? (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="min-h-9"
                            onClick={() => void handleDelete(asset.id)}
                          >
                            ยืนยันลบ
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="min-h-9"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            ยกเลิก
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-9 text-slate-400 hover:text-red-400"
                          onClick={() => setConfirmDeleteId(asset.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบ
                        </Button>
                      )}
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      className="min-h-10 sm:min-h-9 w-full sm:w-auto"
                      onClick={() => handleSendToEditor(asset)}
                    >
                      <Film className="h-3.5 w-3.5" />
                      ส่งไปใช้ใน Editor
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
