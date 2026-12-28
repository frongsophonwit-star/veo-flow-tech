"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CloudUpload,
  Copy,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  HelpCircle,
  Menu,
  Mic,
  MoreHorizontal,
  Music,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import { createAudioAsset, deleteAudioAsset } from "@/lib/db/database";
import {
  findDuplicateAudioAsset,
  formatThaiVolumeLabel,
} from "@/lib/audio/audio-utils";
import { probeAudioDuration } from "@/lib/video/media-helpers";
import {
  computeVoiceOffsetForShot,
  filterVoiceAssetsOnly,
} from "@/lib/audio/audio-sync";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  computeTimelineLayout,
  formatDurationShort,
  getShotEffectiveDuration,
  getShotSpeed,
} from "@/lib/video/media-helpers";
import {
  getShotFilterPreset,
  getShotTransitionDuration,
  getShotTransitionOut,
  getTransitionLabelTh,
} from "@/lib/video/effects";
import type {
  AudioAsset,
  AudioAssetCategory,
  EditorAspectRatio,
  EditorProject,
  EditorShot,
  EditorTrackAudio,
} from "@/types/studio";
import type { StorageUsageSummary } from "@/lib/storage/storage-guard";
import { TaskQueueBar } from "./task-queue-bar";
import type { EditorAudioMixerState } from "@/lib/audio/mixer-state";
import type { AddAudioTrackOptions } from "@/features/audio/sound-catalog-browser";
import type {
  EditorUiMode,
  EditorWorkspacePrefs,
  EnabledToolTabs,
} from "@/hooks/use-editor-workspace-prefs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PreviewPlayer } from "./preview-player";
import { MobileTimeline } from "./mobile-timeline";
import { MobileLandscapeShell } from "./mobile-landscape-shell";
import { useMobileLandscape } from "@/hooks/use-mobile-landscape";
import { LayoutCustomizerPopover } from "./layout-customizer-popover";
import { AiAssistPanel } from "./ai-assist-panel";
import type { EditAssistPlan } from "@/lib/ai/editor-ai-schemas";
import type { TimelineFocusSignal } from "./timeline-panel";
import {
  BgmSfxPanel,
  EffectsPanel,
  ShotAudioPanel,
  TextOverlayPanel,
  TransitionPanel,
  TrimSpeedPanel,
} from "./editor-tool-panels";
import { VoiceoverExtrasPanel } from "./voiceover-extras-panel";
import { TouchRangeSlider } from "./touch-range-slider";

export type MobileDockTool =
  | "trim"
  | "audio"
  | "effects"
  | "transition"
  | "text"
  | "bgm"
  | "sfx"
  | "voice"
  | "volume"
  | "ai";

interface MobileEditorShellProps {
  project: EditorProject;
  allProjects: EditorProject[];
  sortedShots: EditorShot[];
  selectedShot: EditorShot | null;
  selectedShotId: string | null;
  selectedShotIndex: number;
  audioAssets: AudioAsset[];
  audioAssetMap: Map<string, AudioAsset>;
  mediaBlobMap: Map<string, Blob>;
  currentTimeSec: number;
  isPlaying: boolean;
  audioMixer: EditorAudioMixerState;
  onToggleMasterMute: () => void;
  workspacePrefs: EditorWorkspacePrefs;
  onSetUiMode: (mode: EditorUiMode) => void;
  onUpdateWorkspacePrefs: (
    updater: (prev: EditorWorkspacePrefs) => EditorWorkspacePrefs
  ) => void;
  onToggleToolTab: (key: keyof EnabledToolTabs) => void;
  onResetWorkspacePrefs: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateAutoDucking: (patch: {
    autoDucking?: boolean;
    duckingLevel?: number;
  }) => void;
  onApplyAiPlan: (plan: EditAssistPlan) => Promise<void>;
  onAddImageShot: (params: {
    imageDataUrl: string;
    mimeType: string;
    title: string;
    durationSec?: number;
  }) => Promise<void>;
  isImporting: boolean;
  focusSignal?: TimelineFocusSignal | null;
  highlightedItemId?: string | null;
  errorMessage: string | null;
  incomingAudioBanner: React.ReactNode;
  onTimeChange: (timeSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSelectShot: (shotId: string) => void;
  onSelectShotAndSeek: (shotId: string) => void;
  onSwitchProject: (projectId: string) => void;
  onCreateProject: () => void;
  onRenameProject: (name: string) => void;
  onToggleAspectRatio: (ratio: EditorAspectRatio) => void;
  onUploadVideos: (
    files: FileList,
    insertMode?: "append" | "at-playhead"
  ) => void;
  onOpenLibraryPicker: () => void;
  onOpenExport: () => void;
  onUpdateShot: (shotId: string, patch: Partial<EditorShot>) => void;
  onReorderShot: (fromIndex: number, toIndex: number) => void;
  onDuplicateShot: (shotId: string) => void;
  onSplitShot: (shotId: string) => void;
  onSplitAtPlayhead?: () => void;
  onOpenSeamTransition?: (seamIndex: number) => void;
  onDeleteShot: (shotId: string) => void;
  onAddBgmTrack: (audioAsset: AudioAsset, options?: AddAudioTrackOptions) => void;
  onUpdateBgmTrack: (trackId: string, patch: Partial<EditorTrackAudio>) => void;
  onDeleteBgmTrack: (trackId: string) => void;
  onSwitchTrackCategory?: (
    track: EditorTrackAudio,
    nextCategory: AudioAssetCategory
  ) => void;
  totalVideoDurationSec?: number;
  previewResetKey?: number;
  onResetPreview?: () => void;
  storageSummary?: StorageUsageSummary | null;
  onRequestCleanupOrphans?: () => void;
  onBackupToDrive?: () => void;
  driveBackingUp?: boolean;
  driveBackupStage?: string;
  onReplayTour?: () => void;
}

const SHEET_TITLE_MAP: Record<MobileDockTool, string> = {
  trim: "ตัดแต่งและความเร็ว",
  audio: "ปรับระดับเสียง & มิกเซอร์",
  effects: "ฟิลเตอร์สีและปรับแสง",
  transition: "ทรานซิชันเปลี่ยนฉาก",
  text: "ข้อความ / ซับไตเติลไทย",
  bgm: "เพลงพื้นหลัง (BGM) และธรรมชาติ",
  sfx: "เอฟเฟกต์เสียง (SFX)",
  voice: "อัดเสียงพากย์ไทย",
  volume: "ปรับระดับเสียง & มิกเซอร์",
  ai: "ผู้ช่วย AI ตัดแต่ง & เจนภาพ",
};

const MOBILE_DOCK_ITEMS: {
  id: MobileDockTool;
  labelTh: string;
  sheetTitleTh: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "trim",
    labelTh: "ตัด/ความเร็ว",
    sheetTitleTh: "ตัดแต่งและความเร็ว",
    icon: Scissors,
  },
  {
    id: "audio",
    labelTh: "เสียง",
    sheetTitleTh: "เสียงคลิปและอัดพากย์ไทย",
    icon: Volume2,
  },
  {
    id: "effects",
    labelTh: "เอฟเฟกต์",
    sheetTitleTh: "ฟิลเตอร์สีและปรับแสง",
    icon: Sparkles,
  },
  {
    id: "transition",
    labelTh: "ทรานซิชัน",
    sheetTitleTh: "ทรานซิชันเปลี่ยนฉาก",
    icon: Wand2,
  },
  {
    id: "text",
    labelTh: "ข้อความ",
    sheetTitleTh: "ข้อความ / ซับไตเติลไทย",
    icon: Type,
  },
  {
    id: "bgm",
    labelTh: "เพลง/SFX",
    sheetTitleTh: "เพลงพื้นหลัง (BGM) และ SFX",
    icon: Music,
  },
  {
    id: "ai",
    labelTh: "ผู้ช่วย AI",
    sheetTitleTh: "ผู้ช่วย AI ตัดแต่ง & เจนภาพ",
    icon: Bot,
  },
];

export function MobileEditorShell({
  project,
  allProjects,
  sortedShots,
  selectedShot,
  selectedShotId,
  selectedShotIndex,
  audioAssets,
  audioAssetMap,
  mediaBlobMap,
  currentTimeSec,
  isPlaying,
  audioMixer,
  onToggleMasterMute,
  workspacePrefs,
  onSetUiMode,
  onUpdateWorkspacePrefs,
  onToggleToolTab,
  onResetWorkspacePrefs,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUpdateAutoDucking,
  onApplyAiPlan,
  onAddImageShot,
  isImporting,
  focusSignal = null,
  highlightedItemId = null,
  errorMessage,
  incomingAudioBanner,
  onTimeChange,
  onPlayingChange,
  onSelectShot,
  onSelectShotAndSeek,
  onSwitchProject,
  onCreateProject,
  onRenameProject,
  onToggleAspectRatio,
  onUploadVideos,
  onOpenLibraryPicker,
  onOpenExport,
  onUpdateShot,
  onReorderShot,
  onDuplicateShot,
  onSplitShot,
  onSplitAtPlayhead,
  onOpenSeamTransition,
  onDeleteShot,
  onAddBgmTrack,
  onUpdateBgmTrack,
  onDeleteBgmTrack,
  onSwitchTrackCategory,
  totalVideoDurationSec = 0,
  previewResetKey = 0,
  onResetPreview,
  storageSummary = null,
  onRequestCleanupOrphans,
  onBackupToDrive,
  driveBackingUp = false,
  driveBackupStage = "",
  onReplayTour,
}: MobileEditorShellProps) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const visibleNavItems = React.useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (item.href === "/audio" || item.href === "/motion") return false;
        if (!isOwner && (item.href === "/models" || item.href === "/settings")) {
          return false;
        }
        return true;
      }),
    [isOwner]
  );

  const [activeSheet, setActiveSheet] = React.useState<MobileDockTool | null>(
    null
  );
  const [focusedBgmTrackId, setFocusedBgmTrackId] = React.useState<
    string | null
  >(null);
  const [mobileTrackView, setMobileTrackView] = React.useState<
    "cards" | "timeline"
  >(workspacePrefs.uiMode === "pro" ? "timeline" : "cards");
  const [dockSubmenu, setDockSubmenu] = React.useState<"root" | "audio">("root");
  const [bottomBarCollapsed, setBottomBarCollapsed] = React.useState(false);
  const [pwaHintDismissed, setPwaHintDismissed] = React.useState(false);
  const isMobileLandscape = useMobileLandscape();

  // Orientation-switch safety: unmount transient sheets/drawers, blur stray inputs & re-measure
  React.useEffect(() => {
    setActiveSheet(null);
    setAddClipSheetOpen(false);
    setMenuOpen(false);
    setVoiceRecBarOpen(false);
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    const rafId = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isMobileLandscape]);

  // Keep mobile bottom bar strictly locked on Audio Sub-Bar while ANY audio sheet is open
  React.useEffect(() => {
    if (
      activeSheet === "bgm" ||
      activeSheet === "sfx" ||
      activeSheet === "voice" ||
      activeSheet === "volume" ||
      activeSheet === "audio"
    ) {
      setDockSubmenu("audio");
    }
  }, [activeSheet]);

  const voiceOnlyAssets = React.useMemo(
    () => filterVoiceAssetsOnly(audioAssets),
    [audioAssets]
  );

  const [previewingVoiceId, setPreviewingVoiceId] = React.useState<
    string | null
  >(null);
  const voicePreviewElRef = React.useRef<HTMLAudioElement | null>(null);
  const voicePreviewUrlRef = React.useRef<string | null>(null);
  const voiceUploadInputRef = React.useRef<HTMLInputElement | null>(null);

  const stopVoicePreview = React.useCallback(() => {
    if (voicePreviewElRef.current) {
      voicePreviewElRef.current.pause();
      voicePreviewElRef.current.removeAttribute("src");
    }
    if (voicePreviewUrlRef.current) {
      URL.revokeObjectURL(voicePreviewUrlRef.current);
      voicePreviewUrlRef.current = null;
    }
    setPreviewingVoiceId(null);
  }, []);

  React.useEffect(() => {
    return () => stopVoicePreview();
  }, [stopVoicePreview]);

  const handleToggleVoicePreview = (asset: AudioAsset) => {
    if (previewingVoiceId === asset.id) {
      stopVoicePreview();
      return;
    }
    stopVoicePreview();
    const url = URL.createObjectURL(asset.blob);
    voicePreviewUrlRef.current = url;
    const el = new Audio(url);
    voicePreviewElRef.current = el;
    el.onended = () => stopVoicePreview();
    el.onerror = () => stopVoicePreview();
    setPreviewingVoiceId(asset.id);
    void el.play().catch(() => stopVoicePreview());
  };

  const handleUploadVoiceFile = async (file: File) => {
    if (!selectedShot) {
      showDockToast("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง");
      return;
    }
    try {
      const dur = await probeAudioDuration(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, "") || "เสียงพากย์อัปโหลด";
      const existing = findDuplicateAudioAsset(audioAssets, {
        name: cleanName,
        sizeBytes: file.size,
        durationSec: dur > 0 ? dur : 3,
      });
      const targetAsset =
        existing ??
        (await createAudioAsset({
          name: cleanName,
          category: "voice",
          mimeType: file.type || "audio/mpeg",
          durationSec: dur > 0 ? dur : 3,
          blob: file,
        }));
      const offsetSec = computeVoiceOffsetForShot(
        selectedShotTimelineStartSec,
        currentTimeSec,
        getShotEffectiveDuration(selectedShot)
      );
      onUpdateShot(selectedShot.id, {
        voiceAssetId: targetAsset.id,
        voiceOffsetSec: offsetSec,
        voiceVolume: 1,
      });
      showDockToast(
        existing
          ? "ใช้ไฟล์เสียงที่มีอยู่แล้วในคลัง"
          : `บันทึกเสียงพากย์และวางบนไทม์ไลน์แล้ว (${(dur > 0 ? dur : 3).toFixed(1)} วิ)`
      );
    } catch {
      setMicBarError("ไม่สามารถนำเข้าไฟล์เสียงนี้ได้ กรุณาลองไฟล์ .mp3 หรือ .wav");
    }
  };

  // Sync mobile track view whenever user switches โหมดเรียบง่าย <-> โหมดโปร
  React.useEffect(() => {
    setMobileTrackView(workspacePrefs.uiMode === "pro" ? "timeline" : "cards");
  }, [workspacePrefs.uiMode]);

  const selectedShotTimelineStartSec = React.useMemo(() => {
    if (!selectedShotId) return 0;
    const { items } = computeTimelineLayout(sortedShots);
    return (
      items.find((it) => it.shot.id === selectedShotId)?.timelineStartSec ?? 0
    );
  }, [sortedShots, selectedShotId]);
  const [dockToast, setDockToast] = React.useState<string | null>(null);
  const dockToastTimerRef = React.useRef<number | null>(null);

  const showDockToast = React.useCallback((msg: string) => {
    setDockToast(msg);
    if (dockToastTimerRef.current !== null) {
      window.clearTimeout(dockToastTimerRef.current);
    }
    dockToastTimerRef.current = window.setTimeout(() => {
      setDockToast(null);
    }, 2400);
  }, []);

  React.useEffect(() => {
    return () => {
      if (dockToastTimerRef.current !== null) {
        window.clearTimeout(dockToastTimerRef.current);
      }
    };
  }, []);

  const requiresClip = (tool: MobileDockTool): boolean =>
    tool === "trim" ||
    tool === "effects" ||
    tool === "transition" ||
    tool === "text" ||
    tool === "voice";

  const handleOpenToolSheet = (tool: MobileDockTool) => {
    if (requiresClip(tool) && sortedShots.length === 0) {
      showDockToast("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง");
      return;
    }
    setVoiceRecBarOpen(false);
    setActiveSheet((prev) => (prev === tool ? null : tool));
  };
  const [voiceRecBarOpen, setVoiceRecBarOpen] = React.useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = React.useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = React.useState(0);
  const [micLevel, setMicLevel] = React.useState(0);
  const [micBarError, setMicBarError] = React.useState<string | null>(null);

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [addClipSheetOpen, setAddClipSheetOpen] = React.useState(false);
  const uploadInsertModeRef = React.useRef<"append" | "at-playhead">("append");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const shotStripRef = React.useRef<HTMLDivElement | null>(null);
  const bgmStripRef = React.useRef<HTMLButtonElement | null>(null);

  // Touch / Pointer Long-Press Drag-to-Reorder State (250ms hold, >8px cancels for normal scroll)
  const [draggingShotId, setDraggingShotId] = React.useState<string | null>(
    null
  );
  const [dragOriginIdx, setDragOriginIdx] = React.useState<number | null>(null);
  const [dragTargetIdx, setDragTargetIdx] = React.useState<number | null>(null);
  const longPressTimerRef = React.useRef<number | null>(null);
  const pointerStartRef = React.useRef<{
    x: number;
    y: number;
    pointerId: number;
    shotId: string;
    index: number;
    targetEl: HTMLElement | null;
  } | null>(null);
  const suppressClickRef = React.useRef(false);

  const clearLongPressTimer = React.useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      clearLongPressTimer();
    };
  }, [clearLongPressTimer]);

  const handleShotPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    shotId: string,
    idx: number
  ) => {
    if (sortedShots.length <= 1) return;
    clearLongPressTimer();
    const targetEl = e.currentTarget;
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
      shotId,
      index: idx,
      targetEl,
    };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      if (!pointerStartRef.current) return;
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(20);
        } catch {
          // Ignore vibration permission errors
        }
      }
      suppressClickRef.current = true;
      setDraggingShotId(shotId);
      setDragOriginIdx(idx);
      setDragTargetIdx(idx);
      onSelectShot(shotId);
      try {
        targetEl.setPointerCapture(pointerStartRef.current.pointerId);
      } catch {
        // Ignore if pointer capture unsupported
      }
    }, 250);
  };

  const handleShotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = pointerStartRef.current;
    if (!start) return;

    if (draggingShotId === null) {
      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (dist > 8) {
        // User is swiping horizontally to scroll — cancel long-press immediately
        clearLongPressTimer();
        pointerStartRef.current = null;
      }
      return;
    }

    e.preventDefault();
    const strip = shotStripRef.current;
    if (!strip) return;

    // Gentle auto-scroll near edges while dragging
    const stripRect = strip.getBoundingClientRect();
    if (e.clientX < stripRect.left + 36) {
      strip.scrollLeft -= 12;
    } else if (e.clientX > stripRect.right - 36) {
      strip.scrollLeft += 12;
    }

    // Find which clip card center the finger is currently over
    const cardEls = strip.querySelectorAll<HTMLElement>("[data-shot-index]");
    let closestIdx = dragTargetIdx ?? start.index;
    let closestDist = Infinity;
    cardEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const d = Math.abs(e.clientX - centerX);
      const cardIdx = Number(el.dataset.shotIndex);
      if (!Number.isNaN(cardIdx) && d < closestDist) {
        closestDist = d;
        closestIdx = cardIdx;
      }
    });
    if (closestIdx !== dragTargetIdx) {
      setDragTargetIdx(closestIdx);
    }
  };

  const finishShotDrag = (commit: boolean) => {
    clearLongPressTimer();
    const origin = dragOriginIdx;
    const target = dragTargetIdx;
    const wasDragging = draggingShotId !== null;

    if (pointerStartRef.current?.targetEl) {
      try {
        pointerStartRef.current.targetEl.releasePointerCapture(
          pointerStartRef.current.pointerId
        );
      } catch {
        // Ignore
      }
    }
    pointerStartRef.current = null;
    setDraggingShotId(null);
    setDragOriginIdx(null);
    setDragTargetIdx(null);

    if (wasDragging) {
      if (commit && origin !== null && target !== null && origin !== target) {
        onReorderShot(origin, target);
        showDockToast("สลับลำดับฉากเรียบร้อย");
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  const handleQuickReorder = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sortedShots.length) return;
    onReorderShot(fromIdx, toIdx);
    showDockToast("สลับลำดับฉากเรียบร้อย");
  };

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const recordChunksRef = React.useRef<Blob[]>([]);
  const recordTimerRef = React.useRef<number | null>(null);
  const levelRafRef = React.useRef<number | null>(null);
  const audioCtxRef = React.useRef<AudioContext | null>(null);

  const cleanupVoiceRecorder = React.useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setMicLevel(0);
  }, []);

  React.useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceRecorder();
    };
  }, [cleanupVoiceRecorder]);

  const handleStartCompactVoiceRecord = async () => {
    setMicBarError(null);
    if (!selectedShot) {
      setMicBarError("กรุณาเลือกช็อตวิดีโอก่อนอัดเสียงพากย์");
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicBarError("เบราว์เซอร์นี้ไม่รองรับการอัดเสียงจากไมโครโฟน");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordChunksRef.current = [];

      // Live mic level meter via Web Audio AnalyserNode
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const pollLevel = () => {
          analyser.getByteTimeDomainData(dataArr);
          let maxDev = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const dev = Math.abs(dataArr[i] - 128) / 128;
            if (dev > maxDev) maxDev = dev;
          }
          setMicLevel(Math.min(1, maxDev * 2.8));
          levelRafRef.current = window.requestAnimationFrame(pollLevel);
        };
        levelRafRef.current = window.requestAnimationFrame(pollLevel);
      }

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const targetShotId = selectedShot.id;
      const targetShotIdx = selectedShotIndex;
      const targetVoiceOffset = computeVoiceOffsetForShot(
        selectedShotTimelineStartSec,
        currentTimeSec,
        getShotEffectiveDuration(selectedShot)
      );
      let elapsedSnapshot = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const recordedBlob = new Blob(recordChunksRef.current, {
          type: finalMime,
        });
        cleanupVoiceRecorder();
        setIsRecordingVoice(false);

        if (recordedBlob.size === 0) {
          setMicBarError("ไม่ได้รับสัญญาณเสียงจากไมโครโฟน กรุณาลองอัดใหม่อีกครั้ง");
          return;
        }

        const probedDur = await probeAudioDuration(recordedBlob);
        const finalDur =
          probedDur > 0 ? probedDur : Math.max(0.5, elapsedSnapshot);
        const nowLabel = new Date().toLocaleTimeString("th-TH", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        const created = await createAudioAsset({
          name: `เสียงพากย์ ช็อต #${targetShotIdx + 1} (${nowLabel})`,
          category: "voice",
          mimeType: finalMime,
          durationSec: finalDur,
          blob: recordedBlob,
        });

        onUpdateShot(targetShotId, {
          voiceAssetId: created.id,
          voiceOffsetSec: targetVoiceOffset,
          voiceVolume: 1,
        });
        setVoiceRecBarOpen(false);
        showDockToast(
          `บันทึกเสียงพากย์และวางบนไทม์ไลน์แล้ว (${finalDur.toFixed(1)} วิ)`
        );
      };

      mediaRecorderRef.current = recorder;
      setRecordElapsedSec(0);
      setIsRecordingVoice(true);
      recorder.start(200);

      recordTimerRef.current = window.setInterval(() => {
        elapsedSnapshot += 1;
        setRecordElapsedSec((s) => s + 1);
      }, 1000);
    } catch {
      cleanupVoiceRecorder();
      setIsRecordingVoice(false);
      setMicBarError("ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตสิทธิ์ไมโครโฟน");
    }
  };

  const handleStopCompactVoiceRecord = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.requestData();
      } catch {
        // Some mobile browsers ignore requestData before stop
      }
      mediaRecorderRef.current.stop();
    } else {
      cleanupVoiceRecorder();
      setIsRecordingVoice(false);
    }
  };

  // Auto-close bottom sheet & scroll smoothly to newly placed clip/audio on mobile
  React.useEffect(() => {
    if (!focusSignal) return;
    setActiveSheet(null);
    setAddClipSheetOpen(false);

    if (focusSignal.targetLane === "a2" || focusSignal.targetLane === "a3") {
      window.setTimeout(() => {
        bgmStripRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 60);
    } else if (shotStripRef.current) {
      const targetShotId = focusSignal.highlightItemId.replace(/^a1-/, "");
      window.setTimeout(() => {
        const el = shotStripRef.current?.querySelector<HTMLElement>(
          `[data-shot-id="${targetShotId}"]`
        );
        el?.scrollIntoView({
          behavior: "smooth",
          inline: "center",
          block: "nearest",
        });
      }, 60);
    }
  }, [focusSignal]);

  const activeDockDef = MOBILE_DOCK_ITEMS.find((d) => d.id === activeSheet);

  const visibleDockItems = React.useMemo(() => {
    const tabs = workspacePrefs.enabledToolTabs;
    const rootItems = MOBILE_DOCK_ITEMS.filter((tool) => {
      if (tool.id === "bgm") return false; // Nested inside 'เสียง' submenu for compact single-row dock
      if (tool.id === "ai") return false; // Relocated to Top Bar ✨ icon button
      if (tool.id === "trim") return tabs.trimSpeed;
      if (tool.id === "audio") return tabs.audio || tabs.bgmSfx;
      if (tool.id === "effects") return tabs.colorEffects;
      if (tool.id === "transition") return tabs.transitions;
      if (tool.id === "text") return tabs.text;
      return true;
    });
    return rootItems.length > 0 ? rootItems : MOBILE_DOCK_ITEMS.slice(0, 5);
  }, [workspacePrefs.enabledToolTabs]);

  if (isMobileLandscape) {
    return (
      <div className="lg:hidden">
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,.mp4,.webm,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadVideos(e.target.files, uploadInsertModeRef.current);
              uploadInsertModeRef.current = "append";
            }
            e.target.value = "";
          }}
          className="hidden"
        />
        <MobileLandscapeShell
          project={project}
          sortedShots={sortedShots}
          selectedShot={selectedShot}
          selectedShotId={selectedShotId}
          audioAssets={audioAssets}
          audioAssetMap={audioAssetMap}
          mediaBlobMap={mediaBlobMap}
          currentTimeSec={currentTimeSec}
          isPlaying={isPlaying}
          audioMixer={audioMixer}
          onToggleMasterMute={onToggleMasterMute}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={onUndo}
          onRedo={onRedo}
          focusSignal={focusSignal}
          highlightedItemId={highlightedItemId}
          onTimeChange={onTimeChange}
          onPlayingChange={onPlayingChange}
          onSelectShotAndSeek={onSelectShotAndSeek}
          onOpenExport={onOpenExport}
          onUpdateShot={onUpdateShot}
          onSplitAtPlayhead={() => {
            if (onSplitAtPlayhead) {
              onSplitAtPlayhead();
            } else if (selectedShot) {
              onSplitShot(selectedShot.id);
            }
          }}
          onDuplicateShot={onDuplicateShot}
          onDeleteShot={onDeleteShot}
          onAddClipClick={() => {
            uploadInsertModeRef.current = "append";
            fileInputRef.current?.click();
          }}
          onOpenSeamTransition={onOpenSeamTransition}
          onAddBgmTrack={onAddBgmTrack}
          onUpdateBgmTrack={onUpdateBgmTrack}
          onDeleteBgmTrack={onDeleteBgmTrack}
          onSwitchTrackCategory={onSwitchTrackCategory}
          totalVideoDurationSec={totalVideoDurationSec}
          previewResetKey={previewResetKey}
          onShowToast={showDockToast}
        />
        {dockToast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-cyan-500/40 bg-[#0B1222]/95 px-3.5 py-1.5 text-xs font-medium text-cyan-100 shadow-xl"
          >
            {dockToast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "lg:hidden min-h-screen bg-[#070B14] flex flex-col",
        bottomBarCollapsed ? "pb-10" : "pb-24"
      )}
    >
      {/* Hidden file input for mobile clip / image upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadVideos(e.target.files, uploadInsertModeRef.current);
            setAddClipSheetOpen(false);
          }
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* 1. Slim 48px Mobile Top Bar (Midnight Ice 3-Group Layout) */}
      <header className="sticky top-0 z-30 h-12 border-b border-white/[0.08] bg-[#0D111A]/85 backdrop-blur-xl px-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="เปิดเมนูนำทางและโปรเจกต์"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/[0.06] shrink-0 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <input
            type="text"
            aria-label="ชื่อโปรเจกต์ตัดต่อ"
            value={project.name}
            onChange={(e) => onRenameProject(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-white truncate focus:outline-none focus:bg-slate-900/90 focus:px-2 rounded-md h-8"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="ย้อนกลับ"
            className="h-8 w-7 rounded-md flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="ทำซ้ำ"
            className="h-8 w-7 rounded-md flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-tour="more-menu"
            onClick={() => setMenuOpen(true)}
            aria-label="ตัวเลือกเพิ่มเติม"
            title="ตัวเลือกเพิ่มเติม (Drive / AI / ตั้งค่า / วิธีใช้งาน)"
            className="h-8 w-8 rounded-md border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4 text-sky-300" />
          </button>

          <Button
            type="button"
            size="sm"
            data-tour="export-btn"
            className="h-8 px-2.5 text-xs font-semibold bg-sky-300/20 hover:bg-sky-300/30 border border-sky-300/45 text-sky-100"
            disabled={sortedShots.length === 0}
            onClick={onOpenExport}
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก
          </Button>
        </div>
      </header>

      {/* Non-Blocking Top-Docked 2-Slot Task Queue Bar */}
      <TaskQueueBar />

      {/* 2. Sticky Top Preview Player */}
      <div className="sticky top-12 z-20 bg-[#070B14]">
        <PreviewPlayer
          key={previewResetKey}
          project={project}
          audioAssetMap={audioAssetMap}
          mediaBlobMap={mediaBlobMap}
          currentTimeSec={currentTimeSec}
          isPlaying={isPlaying}
          audioMixer={audioMixer}
          onToggleMasterMute={onToggleMasterMute}
          compactMobile
          onTimeChange={onTimeChange}
          onPlayingChange={onPlayingChange}
          onSelectShot={onSelectShot}
          onQuickAddClip={() => setAddClipSheetOpen(true)}
        />
      </div>

      {/* Incoming audio banner or error message */}
      {(incomingAudioBanner || errorMessage) && (
        <div className="px-3 pt-2 space-y-1.5">
          {incomingAudioBanner}
          {errorMessage && (
            <p className="text-xs text-red-400 bg-red-950/30 border border-red-500/30 rounded-lg px-3 py-2">
              {errorMessage}
            </p>
          )}
        </div>
      )}

      {/* 3. Mobile Track Area: Compact Toggle (การ์ด | ไทม์ไลน์) + Multi-Track Pro Timeline OR Reorderable Cards */}
      <section data-tour="timeline-v1" className="px-3 pt-3 space-y-2.5 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-300 shrink-0">
              แทร็กวิดีโอ ({sortedShots.length})
            </span>
            {/* 1-Tap View Mode Toggle: การ์ด | ไทม์ไลน์ */}
            <div
              role="tablist"
              aria-label="มุมมองแทร็กวิดีโอ"
              className="inline-flex rounded-lg border border-slate-800 bg-slate-900/90 p-0.5 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobileTrackView === "cards"}
                onClick={() => setMobileTrackView("cards")}
                className={cn(
                  "px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                  mobileTrackView === "cards"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                การ์ด
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTrackView === "timeline"}
                onClick={() => setMobileTrackView("timeline")}
                className={cn(
                  "px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                  mobileTrackView === "timeline"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                )}
              >
                ไทม์ไลน์
              </button>
            </div>
            {draggingShotId && (
              <p className="text-[11px] text-cyan-300 animate-pulse truncate">
                ลากซ้าย-ขวาแล้วปล่อยนิ้ว
              </p>
            )}
          </div>
          {selectedShot && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={selectedShotIndex <= 0}
                onClick={() =>
                  handleQuickReorder(selectedShotIndex, selectedShotIndex - 1)
                }
                aria-label="ย้ายซ้าย"
                title="ย้ายซ้าย"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-200 active:bg-slate-800 disabled:opacity-35 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={selectedShotIndex >= sortedShots.length - 1}
                onClick={() =>
                  handleQuickReorder(selectedShotIndex, selectedShotIndex + 1)
                }
                aria-label="ย้ายขวา"
                title="ย้ายขวา"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-200 active:bg-slate-800 disabled:opacity-35 cursor-pointer"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicateShot(selectedShot.id)}
                aria-label="ทำซ้ำช็อต"
                title="ทำซ้ำช็อต"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center text-slate-300 active:bg-slate-800 cursor-pointer"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteShot(selectedShot.id)}
                aria-label="ลบช็อตที่เลือก"
                title="ลบช็อตที่เลือก"
                className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-800 bg-slate-900 flex items-center justify-center text-rose-400 active:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Pro Mode / Timeline View: Real Multi-Track Touch Timeline */}
        {mobileTrackView === "timeline" ? (
          <MobileTimeline
            project={project}
            sortedShots={sortedShots}
            selectedShotId={selectedShotId}
            audioAssetMap={audioAssetMap}
            mediaBlobMap={mediaBlobMap}
            currentTimeSec={currentTimeSec}
            focusSignal={focusSignal}
            highlightedItemId={highlightedItemId}
            onSeekTime={onTimeChange}
            onSelectShotAndSeek={onSelectShotAndSeek}
            onSplitAtPlayhead={() => {
              if (onSplitAtPlayhead) {
                onSplitAtPlayhead();
              } else if (selectedShot) {
                onSplitShot(selectedShot.id);
              }
            }}
            onDuplicateActiveShot={
              selectedShotId
                ? () => onDuplicateShot(selectedShotId)
                : undefined
            }
            onDeleteActiveShot={
              selectedShotId ? () => onDeleteShot(selectedShotId) : undefined
            }
            onAddClipClick={() => setAddClipSheetOpen(true)}
            onSelectTextShot={(shotId) => {
              onSelectShotAndSeek(shotId);
              setActiveSheet("text");
            }}
            onAddTextAtActiveShot={() => {
              if (sortedShots.length === 0) {
                showDockToast("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง");
                return;
              }
              setActiveSheet("text");
            }}
            onSelectVoiceShot={(shotId) => {
              onSelectShotAndSeek(shotId);
              setDockSubmenu("audio");
              setActiveSheet("volume");
            }}
            onSelectBgmTrack={(track) => {
              setFocusedBgmTrackId(track.id);
              setDockSubmenu("audio");
              setActiveSheet("volume");
            }}
            onOpenSeamTransition={onOpenSeamTransition}
          />
        ) : (
        /* Easy Mode / Cards View: Scrollable horizontal track of shot cards + "+ เพิ่มคลิป" */
        <div
          ref={shotStripRef}
          className={cn(
            "flex items-stretch gap-2.5 overflow-x-auto pb-2 select-none",
            draggingShotId ? "touch-none" : "snap-x touch-pan-x"
          )}
          style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
        >
          {sortedShots.map((shot, idx) => {
            const isSelected = shot.id === selectedShotId;
            const isDragging = draggingShotId === shot.id;
            const isDropTarget =
              draggingShotId !== null &&
              dragTargetIdx === idx &&
              dragOriginIdx !== idx;
            const isHighlighted =
              highlightedItemId === shot.id ||
              highlightedItemId === `a1-${shot.id}`;
            const dur = getShotEffectiveDuration(shot);
            const speed = getShotSpeed(shot);
            const hasFilter = getShotFilterPreset(shot) !== "none";
            const hasTrans = getShotTransitionOut(shot) !== "none";
            const transType = getShotTransitionOut(shot);
            const transDur = getShotTransitionDuration(shot);
            const hasText = Boolean(shot.textOverlay?.text?.trim());
            const hasVoice = Boolean(shot.voiceAssetId);

            return (
              <React.Fragment key={shot.id}>
              <button
                data-shot-id={shot.id}
                data-shot-index={idx}
                type="button"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => handleShotPointerDown(e, shot.id, idx)}
                onPointerMove={handleShotPointerMove}
                onPointerUp={() => finishShotDrag(true)}
                onPointerCancel={() => finishShotDrag(false)}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onSelectShotAndSeek(shot.id);
                }}
                style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
                className={cn(
                  "snap-start shrink-0 w-32 rounded-xl border bg-slate-900/90 overflow-hidden text-left transition-all cursor-pointer flex flex-col select-none",
                  isDragging
                    ? "scale-105 border-cyan-400 ring-2 ring-cyan-400 shadow-[0_8px_24px_rgba(34,211,238,0.45)] z-10 opacity-95"
                    : isDropTarget
                      ? "border-blue-400 ring-2 ring-blue-400/80 bg-blue-950/40"
                      : isHighlighted
                        ? "border-cyan-300 ring-2 ring-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.65)] animate-pulse"
                        : isSelected
                          ? "border-blue-500 ring-2 ring-blue-500/35"
                          : "border-slate-800"
                )}
              >
                <div className="relative h-18 bg-[#050811] flex items-center justify-center overflow-hidden pointer-events-none select-none">
                  {shot.thumbnailDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={shot.thumbnailDataUrl}
                      alt={shot.title}
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  ) : (
                    <Film className="h-5 w-5 text-slate-600 pointer-events-none" />
                  )}
                  <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{idx + 1}
                  </span>
                  <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-mono text-slate-100">
                    {formatDurationShort(dur)}
                  </span>
                </div>

                <div className="p-1.5 space-y-1">
                  <p className="text-[11px] font-medium text-slate-100 truncate">
                    {shot.title}
                  </p>
                  <div className="flex items-center gap-1 flex-wrap">
                    {speed !== 1 && (
                      <span className="rounded bg-cyan-950/90 border border-cyan-500/30 px-1 text-[9px] font-mono text-cyan-300">
                        {speed}x
                      </span>
                    )}
                    {hasVoice && (
                      <Mic className="h-3 w-3 text-blue-400" />
                    )}
                    {hasFilter && (
                      <Sparkles className="h-3 w-3 text-amber-400" />
                    )}
                    {hasTrans && (
                      <Wand2 className="h-3 w-3 text-purple-400" />
                    )}
                    {hasText && (
                      <Type className="h-3 w-3 text-sky-400" />
                    )}
                  </div>
                </div>
              </button>

              {/* Clickable Seam Transition Connector between Card #idx and #(idx+1) */}
              {onOpenSeamTransition && idx < sortedShots.length - 1 && (
                <button
                  type="button"
                  aria-label={
                    hasTrans
                      ? `ฉากเชื่อม #${idx + 1}→#${idx + 2}: ${getTransitionLabelTh(transType)} · ${transDur.toFixed(1)} วิ`
                      : `ฉากเชื่อม #${idx + 1}→#${idx + 2}: ตัดฉับ`
                  }
                  title={
                    hasTrans
                      ? `${getTransitionLabelTh(transType)} · ${transDur.toFixed(1)} วิ`
                      : "ตัดฉับ (แตะเพื่อเพิ่มทรานซิชัน)"
                  }
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSeamTransition(idx);
                  }}
                  className="shrink-0 self-center -mx-2 z-20 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={cn(
                      "h-7 w-7 rounded-lg border flex items-center justify-center text-xs font-bold shadow-md transition-transform active:scale-95",
                      hasTrans
                        ? "border-cyan-300 bg-cyan-500 text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.65)]"
                        : "border-slate-600 bg-[#0C1222] text-slate-300"
                    )}
                  >
                    {hasTrans ? "⋈" : "|"}
                  </span>
                </button>
              )}
              </React.Fragment>
            );
          })}

          {/* "+ เพิ่มคลิป" Card */}
          <button
            type="button"
            disabled={isImporting}
            onClick={() => setAddClipSheetOpen(true)}
            className="snap-start shrink-0 w-28 min-h-[112px] rounded-xl border border-dashed border-blue-500/50 bg-blue-950/20 hover:bg-blue-950/35 flex flex-col items-center justify-center gap-1.5 text-blue-300 cursor-pointer px-2"
          >
            <div className="h-8 w-8 rounded-full bg-blue-600/25 flex items-center justify-center">
              <Plus className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold text-center">
              {isImporting ? "กำลังนำเข้า..." : "+ เพิ่มคลิป"}
            </span>
          </button>
        </div>
        )}

        {/* Compact BGM / SFX Indicator Strip */}
        <button
          ref={bgmStripRef}
          type="button"
          onClick={() => setActiveSheet("bgm")}
          className={cn(
            "w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer active:bg-emerald-950/30 transition-all",
            focusSignal &&
              (focusSignal.targetLane === "a2" ||
                focusSignal.targetLane === "a3") &&
              highlightedItemId
              ? "border-emerald-300 bg-emerald-950/40 ring-2 ring-emerald-300/80 shadow-[0_0_16px_rgba(52,211,153,0.55)] animate-pulse"
              : "border-emerald-500/30 bg-emerald-950/15"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Music className="h-4 w-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-200 truncate">
                แทร็กเพลงพื้นหลัง & SFX ({project.bgmTracks.length})
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {project.bgmTracks.length === 0
                  ? "แตะเพื่อเพิ่มเพลงประกอบหรือ SFX สำเร็จรูป"
                  : project.bgmTracks
                      .map(
                        (tr) =>
                          audioAssetMap.get(tr.audioAssetId)?.name ?? "เสียงประกอบ"
                      )
                      .join(", ")}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-emerald-300 shrink-0">
            จัดการ
          </span>
        </button>
      </section>

      {/* 4. Half-Height Non-Blocking Bottom Sheet Drawer (max-h-[46vh], top preview stays visible) */}
      {activeSheet && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setActiveSheet(null)}
            className="fixed inset-x-0 top-0 bottom-[58px] z-30 bg-black/25"
          />
          <div className="fixed inset-x-0 bottom-[58px] z-40 rounded-t-2xl border-t border-slate-700 bg-[#0B1222]/98 backdrop-blur-md shadow-2xl flex flex-col max-h-[48vh]">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 shrink-0">
              <span className="text-xs font-semibold text-white truncate">
                {SHEET_TITLE_MAP[activeSheet] ?? activeDockDef?.sheetTitleTh ?? "เครื่องมือ"}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setActiveSheet(null)}
                >
                  <Check className="h-3.5 w-3.5" />
                  เสร็จสิ้น
                </Button>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label="ปิดแผงเครื่องมือ"
                  className="h-7 w-7 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-3.5 overflow-y-auto flex-1">
              {activeSheet === "trim" && (
                <TrimSpeedPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  shotTimelineStartSec={selectedShotTimelineStartSec}
                  currentTimeSec={currentTimeSec}
                  onSeekPreview={onTimeChange}
                  onUpdateShot={onUpdateShot}
                  onSplitShot={(shotId) => {
                    if (onSplitAtPlayhead) {
                      onSplitAtPlayhead();
                    } else {
                      onSplitShot(shotId);
                    }
                  }}
                  onShowToast={showDockToast}
                />
              )}
              {activeSheet === "audio" && (
                <ShotAudioPanel
                  selectedShot={selectedShot}
                  shotIndex={selectedShotIndex}
                  audioAssets={audioAssets}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "effects" && (
                <EffectsPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "transition" && (
                <TransitionPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "text" && (
                <TextOverlayPanel
                  selectedShot={selectedShot}
                  onUpdateShot={onUpdateShot}
                />
              )}
              {activeSheet === "bgm" && (
                <BgmSfxPanel
                  audioAssets={audioAssets}
                  bgmTracks={project.bgmTracks}
                  currentTimeSec={currentTimeSec}
                  totalVideoDurationSec={totalVideoDurationSec}
                  panelMode="bgm"
                  autoDucking={Boolean(project.autoDucking)}
                  duckingLevel={project.duckingLevel ?? 0.25}
                  onUpdateAutoDucking={onUpdateAutoDucking}
                  onAddBgmTrack={onAddBgmTrack}
                  onUpdateBgmTrack={onUpdateBgmTrack}
                  onDeleteBgmTrack={onDeleteBgmTrack}
                  onSwitchTrackCategory={onSwitchTrackCategory}
                />
              )}
              {activeSheet === "sfx" && (
                <BgmSfxPanel
                  audioAssets={audioAssets}
                  bgmTracks={project.bgmTracks}
                  currentTimeSec={currentTimeSec}
                  totalVideoDurationSec={totalVideoDurationSec}
                  panelMode="sfx"
                  onAddBgmTrack={onAddBgmTrack}
                  onUpdateBgmTrack={onUpdateBgmTrack}
                  onDeleteBgmTrack={onDeleteBgmTrack}
                  onSwitchTrackCategory={onSwitchTrackCategory}
                />
              )}
              {activeSheet === "voice" && (
                <div className="space-y-3">
                  {/* Hidden audio upload input (VOICE only) */}
                  <input
                    ref={voiceUploadInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadVoiceFile(f);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />

                  {/* Unified Single Voiceover Recorder */}
                  <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {isRecordingVoice ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="min-h-[44px] px-4 text-xs font-semibold animate-pulse flex-1"
                          onClick={handleStopCompactVoiceRecord}
                        >
                          <Square className="h-3.5 w-3.5 fill-current" />
                          หยุดอัด ({String(Math.floor(recordElapsedSec / 60)).padStart(2, "0")}:
                          {String(recordElapsedSec % 60).padStart(2, "0")})
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-[44px] px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white flex-1"
                          onClick={() => void handleStartCompactVoiceRecord()}
                        >
                          <Mic className="h-4 w-4" />
                          เริ่มอัดเสียงพากย์
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="min-h-[44px] px-3 text-xs shrink-0"
                        onClick={() => voiceUploadInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        อัปโหลดไฟล์เสียง
                      </Button>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                        style={{ width: `${Math.round(micLevel * 100)}%` }}
                      />
                    </div>
                    {micBarError && (
                      <p className="text-xs text-rose-300">{micBarError}</p>
                    )}
                  </div>

                  {/* Video-to-Audio Extraction & Free Thai TTS */}
                  <VoiceoverExtrasPanel
                    disabled={isRecordingVoice}
                    onPlaceVoiceAsset={(asset, toastMsg) => {
                      if (selectedShot) {
                        const offsetSec = computeVoiceOffsetForShot(
                          selectedShotTimelineStartSec,
                          currentTimeSec,
                          getShotEffectiveDuration(selectedShot)
                        );
                        onUpdateShot(selectedShot.id, {
                          voiceAssetId: asset.id,
                          voiceOffsetSec: offsetSec,
                          voiceVolume: 1,
                        });
                        showDockToast(toastMsg);
                      } else {
                        showDockToast(
                          "บันทึกไฟล์เสียงแล้ว กรุณาเลือกช็อตเพื่อวางลงไทม์ไลน์ (A1)"
                        );
                      }
                    }}
                  />

                  {/* Strictly Filtered VOICE-only List (no BGM/SFX pollution) */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      ไฟล์เสียงพากย์ที่อัดไว้ ({voiceOnlyAssets.length})
                    </span>
                    {voiceOnlyAssets.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-3 rounded-lg border border-dashed border-slate-800">
                        ยังไม่มีเสียงพากย์ — แตะ &ldquo;เริ่มอัดเสียงพากย์&rdquo; ด้านบนได้เลย
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {voiceOnlyAssets.map((va) => {
                          const isAttached =
                            selectedShot?.voiceAssetId === va.id;
                          const isPreviewing = previewingVoiceId === va.id;
                          return (
                            <div
                              key={va.id}
                              className={cn(
                                "rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2",
                                isAttached
                                  ? "border-blue-500/60 bg-blue-950/30"
                                  : "border-slate-800 bg-slate-950/60"
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  aria-label={isPreviewing ? "หยุดฟัง" : "ฟังเสียงพากย์"}
                                  onClick={() => handleToggleVoicePreview(va)}
                                  className={cn(
                                    "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer",
                                    isPreviewing
                                      ? "bg-rose-600 text-white"
                                      : "bg-slate-800 text-blue-300"
                                  )}
                                >
                                  {isPreviewing ? (
                                    <Square className="h-3.5 w-3.5 fill-current" />
                                  ) : (
                                    <Play className="h-3.5 w-3.5 ml-0.5" />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-slate-100 truncate">
                                    {va.name}
                                  </p>
                                  <p className="text-[10px] font-mono text-slate-400">
                                    {va.durationSec.toFixed(1)} วิ
                                    {isAttached && selectedShot
                                      ? ` · บนไทม์ไลน์ (${(selectedShotTimelineStartSec + (selectedShot.voiceOffsetSec || 0)).toFixed(1)} วิ)`
                                      : ""}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {!isAttached && selectedShot && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const offsetSec = computeVoiceOffsetForShot(
                                        selectedShotTimelineStartSec,
                                        currentTimeSec,
                                        getShotEffectiveDuration(selectedShot)
                                      );
                                      onUpdateShot(selectedShot.id, {
                                        voiceAssetId: va.id,
                                        voiceOffsetSec: offsetSec,
                                        voiceVolume: 1,
                                      });
                                      showDockToast("วางเสียงพากย์บนไทม์ไลน์แล้ว");
                                    }}
                                    className="h-8 px-2 rounded-lg bg-blue-600/25 border border-blue-500/40 text-[10px] font-semibold text-blue-200 cursor-pointer"
                                  >
                                    วาง
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label="ลบเสียงพากย์"
                                  onClick={async () => {
                                    if (isPreviewing) stopVoicePreview();
                                    if (isAttached && selectedShot) {
                                      onUpdateShot(selectedShot.id, {
                                        voiceAssetId: undefined,
                                        voiceOffsetSec: 0,
                                      });
                                    }
                                    await deleteAudioAsset(va.id);
                                    showDockToast("ลบเสียงพากย์แล้ว");
                                  }}
                                  className="h-8 w-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
              {activeSheet === "volume" && (
                <div className="space-y-3">
                  {/* Compact Original Video Clip Volume (NO duplicate recorder/dropdown) */}
                  {selectedShot && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200 truncate">
                          เสียงต้นฉบับคลิป #{selectedShotIndex + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateShot(selectedShot.id, {
                              muted: !selectedShot.muted,
                            })
                          }
                          className={cn(
                            "h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer",
                            selectedShot.muted
                              ? "border-rose-500/50 bg-rose-600/25 text-rose-200"
                              : "border-slate-700 bg-slate-900 text-slate-300"
                          )}
                        >
                          {selectedShot.muted ? (
                            <VolumeX className="h-3.5 w-3.5" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                          {selectedShot.muted ? "ปิดเสียงอยู่" : formatThaiVolumeLabel(selectedShot.volume)}
                        </button>
                      </div>
                      <TouchRangeSlider
                        ariaLabel="ระดับเสียงต้นฉบับของคลิป"
                        min={0}
                        max={1}
                        step={0.05}
                        showSteppers
                        disabled={selectedShot.muted}
                        value={selectedShot.volume}
                        onCommit={(val) =>
                          onUpdateShot(selectedShot.id, {
                            volume: val,
                            muted: false,
                          })
                        }
                        className="w-full accent-blue-500"
                      />
                    </div>
                  )}

                  {/* Active A1 Voiceover Track Row (if attached to selected shot) */}
                  {selectedShot?.voiceAssetId && (
                    <div className="rounded-xl border border-blue-500/35 bg-blue-950/20 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-blue-100 truncate">
                            A1 พากย์ · {audioAssetMap.get(selectedShot.voiceAssetId)?.name ?? "เสียงพากย์"}
                          </p>
                          <p className="text-[10px] font-mono text-slate-400">
                            เริ่มที่ {(selectedShotTimelineStartSec + (selectedShot.voiceOffsetSec || 0)).toFixed(1)} วิ · {formatThaiVolumeLabel(selectedShot.voiceVolume ?? 1)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="ลบเสียงพากย์ออกจากช็อต"
                          onClick={() =>
                            onUpdateShot(selectedShot.id, {
                              voiceAssetId: undefined,
                              voiceOffsetSec: 0,
                            })
                          }
                          className="h-8 w-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <TouchRangeSlider
                        ariaLabel="ระดับเสียงพากย์"
                        min={0}
                        max={1.5}
                        step={0.05}
                        showSteppers
                        value={selectedShot.voiceVolume ?? 1}
                        onCommit={(val) =>
                          onUpdateShot(selectedShot.id, {
                            voiceVolume: val,
                          })
                        }
                        className="w-full accent-blue-400"
                      />
                    </div>
                  )}

                  {/* Auto-Ducking + Active A2 BGM & A3 SFX Tracks Mixer */}
                  <BgmSfxPanel
                    audioAssets={audioAssets}
                    bgmTracks={project.bgmTracks}
                    currentTimeSec={currentTimeSec}
                    totalVideoDurationSec={totalVideoDurationSec}
                    hasSpeedAdjustedShots={sortedShots.some(
                      (s) => Math.abs((s.speed ?? 1) - 1) >= 0.01
                    )}
                    focusedTrackId={focusedBgmTrackId}
                    panelMode="mixer"
                    autoDucking={Boolean(project.autoDucking)}
                    duckingLevel={project.duckingLevel ?? 0.25}
                    onUpdateAutoDucking={onUpdateAutoDucking}
                    onAddBgmTrack={onAddBgmTrack}
                    onUpdateBgmTrack={onUpdateBgmTrack}
                    onDeleteBgmTrack={onDeleteBgmTrack}
                    onSwitchTrackCategory={onSwitchTrackCategory}
                    onShowToast={showDockToast}
                  />
                </div>
              )}
              {activeSheet === "ai" && (
                <AiAssistPanel
                  shots={sortedShots}
                  aspectRatio={project.aspectRatio}
                  compact
                  onApplyAiPlan={onApplyAiPlan}
                  onAddImageShot={onAddImageShot}
                />
              )}
            </div>
          </div>
        </>
      )}

      {/* 4.5. Compact Voiceover Recording Bar (video preview & timeline remain 100% visible!) */}
      {voiceRecBarOpen && (
        <div className="fixed inset-x-0 bottom-[58px] z-40 border-t border-rose-500/40 bg-[#0d111a]/98 backdrop-blur-md px-3 py-2 shadow-2xl space-y-1">
          <div className="flex items-center justify-between gap-2">
            {isRecordingVoice ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-9 px-3 text-xs animate-pulse shrink-0"
                onClick={handleStopCompactVoiceRecord}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                หยุดบันทึก
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="h-9 px-3 text-xs bg-rose-600 hover:bg-rose-500 text-white shrink-0"
                onClick={() => void handleStartCompactVoiceRecord()}
              >
                <Mic className="h-3.5 w-3.5" />
                เริ่มอัดพากย์
              </Button>
            )}

            {/* Timer + Live Mic Level Bar */}
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <span className="text-xs font-mono text-rose-300 tabular-nums shrink-0">
                {String(Math.floor(recordElapsedSec / 60)).padStart(2, "0")}:
                {String(recordElapsedSec % 60).padStart(2, "0")}
              </span>
              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                  style={{ width: `${Math.round(micLevel * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isRecordingVoice) handleStopCompactVoiceRecord();
                setVoiceRecBarOpen(false);
                setMicBarError(null);
              }}
              aria-label="ปิดแถบอัดเสียงพากย์"
              className="h-8 w-8 rounded-md hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {micBarError && (
            <p className="text-[11px] text-rose-400">{micBarError}</p>
          )}
        </div>
      )}

      {/* 5. Collapsible Single-Row Slim Bottom Bar + 1-Level Nested Audio Submenu */}
      <nav
        aria-label="เครื่องมือตัดต่อวิดีโอ"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/95 bg-[#0A101E]/98 backdrop-blur-md px-1.5 pt-0.5 pb-[calc(env(safe-area-inset-bottom)+4px)]"
      >
        {/* Compact Collapse / Expand Toggle Pill */}
        <div className="flex justify-center -mt-3 mb-0.5 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              if (!bottomBarCollapsed) {
                setActiveSheet(null);
                setVoiceRecBarOpen(false);
              }
              setBottomBarCollapsed((v) => !v);
            }}
            aria-label={bottomBarCollapsed ? "แสดงเครื่องมือ" : "ซ่อนเครื่องมือ"}
            className="pointer-events-auto h-5 px-2.5 rounded-full border border-slate-700/90 bg-[#0D1426] hover:bg-slate-800 text-[10px] font-medium text-slate-300 inline-flex items-center gap-1 shadow-md cursor-pointer"
          >
            {bottomBarCollapsed ? (
              <>
                <ChevronUp className="h-3 w-3 text-cyan-400" />
                <span>เครื่องมือ</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3 text-slate-400" />
                <span>ซ่อนเครื่องมือ</span>
              </>
            )}
          </button>
        </div>

        {!bottomBarCollapsed && (dockSubmenu === "audio" ? (
          <div className="flex items-center gap-1 overflow-x-auto flex-nowrap">
            <button
              type="button"
              onClick={() => {
                setDockSubmenu("root");
                setVoiceRecBarOpen(false);
              }}
              aria-label="กลับเมนูหลัก"
              className="min-h-[44px] px-2.5 rounded-lg bg-slate-800/80 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setVoiceRecBarOpen(false);
                setActiveSheet((prev) => (prev === "bgm" ? null : "bgm"));
              }}
              className={cn(
                "min-h-[44px] min-w-[68px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                activeSheet === "bgm"
                  ? "bg-emerald-600/25 text-emerald-300"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <Music className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                BGM
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setVoiceRecBarOpen(false);
                setActiveSheet((prev) => (prev === "sfx" ? null : "sfx"));
              }}
              className={cn(
                "min-h-[44px] min-w-[68px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                activeSheet === "sfx"
                  ? "bg-teal-600/25 text-teal-200"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <AudioLines className="h-4 w-4 shrink-0 text-teal-300" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                SFX
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (sortedShots.length === 0) {
                  showDockToast("กรุณาเพิ่มคลิปวิดีโอก่อนปรับแต่ง");
                  return;
                }
                setVoiceRecBarOpen(false);
                setActiveSheet((prev) => (prev === "voice" ? null : "voice"));
              }}
              className={cn(
                "min-h-[44px] min-w-[74px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                activeSheet === "voice" || voiceRecBarOpen
                  ? "bg-rose-600/25 text-rose-300"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <Mic className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                อัดพากย์
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setVoiceRecBarOpen(false);
                setFocusedBgmTrackId(null);
                setActiveSheet((prev) => (prev === "volume" ? null : "volume"));
              }}
              className={cn(
                "min-h-[44px] min-w-[82px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-2 shrink-0 transition-colors cursor-pointer",
                activeSheet === "volume" || activeSheet === "audio"
                  ? "bg-blue-600/25 text-blue-300"
                  : "text-slate-300 active:bg-slate-800/70"
              )}
            >
              <Sliders className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                ปรับระดับเสียง
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 overflow-x-auto flex-nowrap">
            {visibleDockItems.map((tool) => {
              const Icon = tool.icon;
              const active = activeSheet === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  data-tour={tool.id === "audio" ? "audio-entry" : undefined}
                  onClick={() => {
                    if (tool.id === "audio") {
                      setActiveSheet(null);
                      setDockSubmenu("audio");
                      return;
                    }
                    handleOpenToolSheet(tool.id);
                  }}
                  className={cn(
                    "min-h-[44px] min-w-[62px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 px-1.5 shrink-0 transition-colors cursor-pointer",
                    active
                      ? "bg-sky-300/15 text-sky-200"
                      : "text-slate-400 active:bg-white/[0.06]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="text-[10px] font-medium leading-tight whitespace-nowrap">
                    {tool.labelTh}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Dock Feedback Toast (e.g., 0 clips warning) */}
      {dockToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 rounded-full border border-amber-500/40 bg-[#0C1222]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-2xl whitespace-nowrap"
        >
          {dockToast}
        </div>
      )}

      {/* Add Clip Picker Bottom Sheet */}
      {addClipSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end"
          onClick={() => setAddClipSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-slate-700 bg-[#0B1222] p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                เพิ่มคลิปวิดีโอเข้าไทม์ไลน์
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setAddClipSheetOpen(false)}
                aria-label="ปิดหน้าต่างเพิ่มคลิป"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Button
                type="button"
                className="min-h-12 justify-start px-4"
                onClick={() => {
                  uploadInsertModeRef.current = "append";
                  fileInputRef.current?.click();
                }}
              >
                <Upload className="h-4 w-4" />
                เพิ่มต่อท้ายไทม์ไลน์
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="min-h-12 justify-start px-4"
                disabled={sortedShots.length === 0}
                onClick={() => {
                  uploadInsertModeRef.current = "at-playhead";
                  fileInputRef.current?.click();
                }}
              >
                <Plus className="h-4 w-4 text-cyan-400" />
                แทรกตรงจุดหัวอ่าน
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-12 justify-start px-4"
                onClick={() => {
                  setAddClipSheetOpen(false);
                  onOpenLibraryPicker();
                }}
              >
                <FolderOpen className="h-4 w-4" />
                เลือกจากคลังผลงาน
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Slide-Out Menu Drawer (Navigation + Project Switcher) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[#0A101E] border-r border-slate-800 p-4 flex flex-col gap-4 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">
                {t.brand.name}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMenuOpen(false)}
                aria-label="ปิดเมนู"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Project Switcher */}
            <div className="space-y-2 border-b border-slate-800 pb-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  โปรเจกต์ตัดต่อ
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    onCreateProject();
                    setMenuOpen(false);
                  }}
                >
                  <Plus className="h-3 w-3" />
                  สร้างใหม่
                </Button>
              </div>
              <select
                aria-label="เลือกโปรเจกต์ตัดต่อ"
                value={project.id}
                onChange={(e) => {
                  onSwitchProject(e.target.value);
                  setMenuOpen(false);
                }}
                className="w-full h-9 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
              >
                {allProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.shots.length} ช็อต)
                  </option>
                ))}
              </select>

              {onBackupToDrive && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={driveBackingUp}
                  onClick={() => {
                    setMenuOpen(false);
                    onBackupToDrive();
                  }}
                  className="w-full min-h-[38px] text-xs border border-blue-500/35 bg-blue-950/30 hover:bg-blue-900/40 text-blue-200"
                >
                  <CloudUpload className="h-3.5 w-3.5 text-cyan-400" />
                  {driveBackingUp
                    ? driveBackupStage || "กำลังสำรองลง Drive..."
                    : "สำรองลง Drive"}
                </Button>
              )}

              {/* Storage Guard & Preview Recovery */}
              <div className="pt-2 space-y-1.5 border-t border-slate-800/80">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <HardDrive className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                  <span>{storageSummary?.labelThai ?? "กำลังตรวจพื้นที่..."}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {onRequestCleanupOrphans && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2 text-[11px]"
                      onClick={() => {
                        setMenuOpen(false);
                        onRequestCleanupOrphans();
                      }}
                    >
                      <Trash2 className="h-3 w-3 text-amber-400" />
                      ล้างไฟล์ไม่ใช้
                    </Button>
                  )}
                  {onResetPreview && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2 text-[11px]"
                      onClick={() => {
                        setMenuOpen(false);
                        onResetPreview();
                      }}
                    >
                      <RefreshCw className="h-3 w-3 text-sky-300" />
                      รีเซ็ตพรีวิว
                    </Button>
                  )}
                </div>

                {/* Quick Pro Actions moved cleanly into Overflow Menu */}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2 text-[11px]"
                    onClick={() => {
                      onToggleAspectRatio(
                        project.aspectRatio === "16:9" ? "9:16" : "16:9"
                      );
                    }}
                  >
                    สัดส่วน {project.aspectRatio}
                  </Button>
                  {workspacePrefs.enabledToolTabs.aiAssist && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2 text-[11px] text-sky-200 border-sky-300/30"
                      onClick={() => {
                        setMenuOpen(false);
                        handleOpenToolSheet("ai");
                      }}
                    >
                      <Sparkles className="h-3 w-3 text-sky-300" />
                      ผู้ช่วย AI
                    </Button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-1">
                  <LayoutCustomizerPopover
                    prefs={workspacePrefs}
                    compact
                    onSetUiMode={onSetUiMode}
                    onUpdatePrefs={onUpdateWorkspacePrefs}
                    onToggleToolTab={onToggleToolTab}
                    onResetPrefs={onResetWorkspacePrefs}
                  />
                  {onReplayTour && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="flex-1 h-8 text-[11px] border border-sky-300/30 bg-sky-300/10 text-sky-200"
                      onClick={() => {
                        setMenuOpen(false);
                        onReplayTour();
                      }}
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-sky-300" />
                      ดูวิธีใช้งาน
                    </Button>
                  )}
                </div>
              </div>

              {!pwaHintDismissed && (
                <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/20 px-2.5 py-2 flex items-start justify-between gap-2 text-[11px] text-cyan-200/90">
                  <span>
                    ติดตั้งเป็นแอปเพื่อซ่อนแถบเบราว์เซอร์และเพิ่มพื้นที่ตัดต่อบนมือถือ
                  </span>
                  <button
                    type="button"
                    aria-label="ซ่อนคำแนะนำติดตั้งแอป"
                    onClick={() => setPwaHintDismissed(true)}
                    className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* App Navigation Links */}
            <nav className="space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = item.href === "/editor";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-blue-600/20 text-blue-300 border border-blue-500/30"
                        : "text-slate-300 hover:bg-slate-800/70"
                    )}
                  >
                    <Icon className="h-4 w-4 text-blue-400 shrink-0" />
                    <span>{t.nav[item.key]}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
