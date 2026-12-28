"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AudioLines,
  Check,
  CloudUpload,
  Download,
  HelpCircle,
  HardDrive,
  LayoutGrid,
  Loader2,
  Menu,
  Mic,
  Music,
  Plus,
  Redo2,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { requestGoogleDriveAccessToken } from "@/lib/drive/drive-auth";
import {
  backupProjectToDrive,
  DriveAuthExpiredError,
} from "@/lib/drive/drive-sync";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  createAudioAsset,
  createEditorProject,
  db,
  deleteEditorProject,
  ensureInitialEditorProject,
  updateAudioAssetCategory,
  updateEditorProject,
} from "@/lib/db/database";
import {
  BUILTIN_SOUND_CATALOG,
  resolveCatalogSoundBlob,
} from "@/lib/audio/sound-catalog";
import type { EditAssistPlan } from "@/lib/ai/editor-ai-schemas";
import {
  computeTimelineLayout,
  getClipAtTime,
  getShotEffectiveDuration,
  getShotSpeed,
  isQuotaExceededError,
  probeVideoMetadata,
  reindexShots,
  reorderShots,
} from "@/lib/video/media-helpers";
import {
  computeAudioOverflowSec,
  computePostDeleteState,
  computeSplitPoints,
  shouldIgnoreEditorShortcut,
} from "@/lib/video/editor-math";
import {
  markMicroHintSeen,
  readOnboardingState,
  resolveActiveMicroHint,
  shouldAutoLaunchSpotlightTour,
  type OnboardingHintId,
} from "@/lib/onboarding/onboarding-storage";
import { SpotlightTour } from "./spotlight-tour";
import { MicroHintPill } from "./micro-hint-pill";
import {
  isImageFile,
  optimizeImageForEditor,
} from "@/lib/media/optimize-image";
import { editorTaskQueue } from "@/lib/queue/task-queue";
import {
  cleanupOrphanedLocalFiles,
  estimateDeviceStorage,
  type StorageUsageSummary,
} from "@/lib/storage/storage-guard";
import { computeVoiceOffsetForShot } from "@/lib/audio/audio-sync";
import { resolveSmartAudioStartTime } from "@/lib/audio/audio-utils";
import { clearFilmstripCache } from "@/lib/video/filmstrip";
import {
  DEFAULT_AUDIO_MIXER_STATE,
  type AudioTrackKey,
  type EditorAudioMixerState,
} from "@/lib/audio/mixer-state";
import type {
  AudioAsset,
  AudioAssetCategory,
  EditorAspectRatio,
  EditorProject,
  EditorShot,
  EditorTrackAudio,
  ShotTransitionType,
} from "@/types/studio";
import {
  applyTransitionToAllSeams,
  updateSeamTransition,
} from "@/lib/video/effects";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { createSafeId } from "@/lib/utils/id";
import { PreviewPlayer } from "./preview-player";
import { ShotInspector, type InspectorTab } from "./shot-inspector";
import { StoryboardBoard } from "./storyboard-board";
import {
  TimelinePanel,
  type TimelineFocusSignal,
  type TimelineTrackId,
  type TimelineZoomCommand,
} from "./timeline-panel";
import { MediaBinPanel } from "./media-bin-panel";
import { ShortcutsModal } from "./shortcuts-modal";
import {
  LibraryPickerModal,
  type LibraryVideoChoice,
} from "./library-picker-modal";
import { ExportDialog } from "./export-dialog";
import { TransitionPickerSheet } from "./transition-picker-sheet";
import { MobileEditorShell } from "./mobile-editor-shell";
import { LayoutCustomizerPopover } from "./layout-customizer-popover";
import { TaskQueueBar } from "./task-queue-bar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AccountMenu } from "@/components/auth/account-menu";
import { useAuth } from "@/components/auth/auth-provider";
import type { AddAudioTrackOptions } from "@/features/audio/sound-catalog-browser";
import { useEditorWorkspacePrefs } from "@/hooks/use-editor-workspace-prefs";
import { useUndoHistory } from "@/hooks/use-undo-history";
import { usePwaInstall } from "@/hooks/use-pwa-install";

type EditorMode = "timeline" | "storyboard";

export function EditorView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const visibleDesktopNavItems = React.useMemo(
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
  const incomingAudioAssetId = searchParams.get("audioAssetId");

  // Hydrate lightweight project list (strip heavy Blobs from non-active project entries)
  const editorProjects = useLiveQuery(
    async () => {
      if (typeof window === "undefined") return [];
      try {
        const list = await db.editorProjects
          .orderBy("updatedAt")
          .reverse()
          .toArray();
        return list.map((p) => ({
          ...p,
          shots: (p.shots ?? []).map((s) => ({
            ...s,
            videoBlob: undefined,
            imageBlob: undefined,
          })),
        }));
      } catch (err) {
        console.warn("[VEO_FLOW_TECH:EditorView.editorProjects]", err);
        return [];
      }
    },
    []
  );
  const audioAssets = useLiveQuery(
    async () => {
      if (typeof window === "undefined") return [];
      try {
        return await db.audioAssets.orderBy("createdAt").reverse().toArray();
      } catch {
        return [];
      }
    },
    []
  );
  const mediaAssets = useLiveQuery(
    async () => {
      if (typeof window === "undefined") return [];
      try {
        return await db.media_assets
          .where("category")
          .equals("generated-video")
          .toArray();
      } catch {
        return [];
      }
    },
    []
  );

  const [activeProjectId, setActiveProjectId] = React.useState<string | null>(
    null
  );
  const [hydrationTimedOut, setHydrationTimedOut] = React.useState(false);
  const [hydrationError, setHydrationError] = React.useState<string | null>(
    null
  );
  const [isResettingCache, setIsResettingCache] = React.useState(false);
  const [previewResetKey, setPreviewResetKey] = React.useState(0);
  const [storageSummary, setStorageSummary] =
    React.useState<StorageUsageSummary | null>(null);
  const [confirmCleanupOrphans, setConfirmCleanupOrphans] =
    React.useState(false);
  const [pwaHintDismissed, setPwaHintDismissed] = React.useState(false);
  const [tourOpen, setTourOpen] = React.useState(false);
  const [hintsSeen, setHintsSeen] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    const st = readOnboardingState();
    setHintsSeen(st.hintsSeen);
    if (shouldAutoLaunchSpotlightTour()) {
      const timer = window.setTimeout(() => {
        setTourOpen(true);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const handleDismissMicroHint = React.useCallback((hintId: OnboardingHintId) => {
    const next = markMicroHintSeen(hintId);
    setHintsSeen(next.hintsSeen);
  }, []);

  const resolvedProjectId = activeProjectId ?? editorProjects?.[0]?.id ?? null;

  // Load ONLY the single active project with its Blobs on demand
  const activeProjectRecord = useLiveQuery(
    async () => {
      if (typeof window === "undefined" || !resolvedProjectId) return null;
      try {
        return (await db.editorProjects.get(resolvedProjectId)) ?? null;
      } catch (err) {
        console.warn("[VEO_FLOW_TECH:EditorView.activeProject]", err);
        return null;
      }
    },
    [resolvedProjectId]
  );
  const [selectedShotId, setSelectedShotId] = React.useState<string | null>(
    null
  );
  const [selectedTrackId, setSelectedTrackId] = React.useState<string | null>(
    null
  );
  const [editorMode, setEditorMode] = React.useState<EditorMode>("timeline");
  const [desktopMenuOpen, setDesktopMenuOpen] = React.useState(false);
  const [driveBackingUp, setDriveBackingUp] = React.useState(false);
  const [driveBackupStage, setDriveBackupStage] = React.useState("");
  const [driveToast, setDriveToast] = React.useState<string | null>(null);

  const showDriveToast = React.useCallback((msg: string) => {
    setDriveToast(msg);
    window.setTimeout(() => {
      setDriveToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const showEditorToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  const refreshStorageSummary = React.useCallback(async () => {
    const est = await estimateDeviceStorage();
    setStorageSummary(est);
  }, []);

  React.useEffect(() => {
    void refreshStorageSummary();
  }, [refreshStorageSummary]);

  const handleResetPreview = React.useCallback(() => {
    setIsPlaying(false);
    setPreviewResetKey((k) => k + 1);
    showEditorToast("รีเซ็ตหน้าพรีวิวแล้ว");
  }, [showEditorToast]);

  const handleCleanupOrphanFiles = React.useCallback(async () => {
    setConfirmCleanupOrphans(false);
    const result = await cleanupOrphanedLocalFiles();
    await refreshStorageSummary();
    showEditorToast(result.messageThai);
  }, [refreshStorageSummary, showEditorToast]);

  const handleBackupCurrentProjectToDrive = React.useCallback(() => {
    if (!activeProjectId) return;
    const projectIdToBackup = activeProjectId;
    const res = editorTaskQueue.enqueue({
      labelThai: "สำรองลง Google Drive",
      detailThai: "กำลังเชื่อมต่อ Google Drive...",
      timeoutSec: 60,
      canCancel: true,
      run: async ({ signal, updateProgress }) => {
        setDriveBackingUp(true);
        setDriveBackupStage("กำลังเชื่อมต่อ Google Drive...");
        try {
          const token = await requestGoogleDriveAccessToken(false);
          if (signal.aborted) return;
          await backupProjectToDrive(projectIdToBackup, token, (pct, stage) => {
            if (signal.aborted) return;
            setDriveBackupStage(stage);
            updateProgress(pct, stage);
          });
          if (!signal.aborted) {
            showDriveToast("สำรองโปรเจกต์ลง Google Drive เรียบร้อยแล้ว");
          }
        } catch (err) {
          if (signal.aborted) return;
          if (err instanceof DriveAuthExpiredError) {
            showDriveToast(
              "สิทธิ์ Google Drive หมดอายุ กรุณากดสำรองลง Drive อีกครั้งเพื่อเชื่อมต่อใหม่"
            );
          } else {
            showDriveToast(
              err instanceof Error
                ? err.message
                : "ไม่สามารถสำรองโปรเจกต์ลง Google Drive ได้"
            );
          }
        } finally {
          setDriveBackingUp(false);
          setDriveBackupStage("");
        }
      },
    });
    if (!res.accepted && res.rejectionMessageThai) {
      showDriveToast(res.rejectionMessageThai);
    }
  }, [activeProjectId, showDriveToast]);
  const [easyInspectorOpen, setEasyInspectorOpen] = React.useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = React.useState(false);
  const [focusedTrack, setFocusedTrack] = React.useState<TimelineTrackId>("v1");
  const [timelineTool, setTimelineTool] = React.useState<"select" | "razor">(
    "select"
  );
  const [zoomCommand, setZoomCommand] =
    React.useState<TimelineZoomCommand | null>(null);
  const [previewSpeedMultiplier, setPreviewSpeedMultiplier] = React.useState(1);
  const [requestedInspectorTab, setRequestedInspectorTab] =
    React.useState<InspectorTab | null>(null);
  const [saveState, setSaveState] = React.useState<"saved" | "saving">("saved");
  const [focusSignal, setFocusSignal] = React.useState<TimelineFocusSignal | null>(
    null
  );
  const [highlightedItemId, setHighlightedItemId] = React.useState<string | null>(
    null
  );
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const saveTimerRef = React.useRef<number | null>(null);
  const highlightTimerRef = React.useRef<number | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);
  const desktopQuickUploadRef = React.useRef<HTMLInputElement | null>(null);

  const triggerTimelineFocus = React.useCallback(
    (params: {
      targetTimeSec: number;
      targetLane: TimelineFocusSignal["targetLane"];
      highlightItemId: string;
      toastMessageTh?: string;
    }) => {
      setFocusSignal({
        nonce: Date.now() + Math.random(),
        targetTimeSec: Math.max(0, params.targetTimeSec),
        targetLane: params.targetLane,
        highlightItemId: params.highlightItemId,
      });
      setHighlightedItemId(params.highlightItemId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedItemId(null);
      }, 1500);

      if (params.toastMessageTh) {
        setToastMessage(params.toastMessageTh);
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setToastMessage(null);
        }, 2400);
      }
    },
    []
  );

  const {
    prefs: workspacePrefs,
    updatePrefs: updateWorkspacePrefs,
    setUiMode,
    toggleToolTab,
    resetPrefs: resetWorkspacePrefs,
  } = useEditorWorkspacePrefs();
  const undoHistory = useUndoHistory(30);
  const pwaInstall = usePwaInstall();

  // Single Source of Truth Audio Mixer State (shared by Desktop, Mobile, Preview, and Export)
  const [audioMixer, setAudioMixer] = React.useState<EditorAudioMixerState>(
    DEFAULT_AUDIO_MIXER_STATE
  );
  const [hideVideoTrack, setHideVideoTrack] = React.useState(false);
  const [hideTextTrack, setHideTextTrack] = React.useState(false);
  const [vuLevels, setVuLevels] = React.useState<{ left: number; right: number }>(
    { left: 0, right: 0 }
  );

  const [currentTimeSec, setCurrentTimeSec] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [libraryModalOpen, setLibraryModalOpen] = React.useState(false);
  const [exportDialogOpen, setExportDialogOpen] = React.useState(false);
  const [activeSeamIndex, setActiveSeamIndex] = React.useState<number | null>(
    null
  );
  const [isDesktopViewport, setIsDesktopViewport] = React.useState<
    boolean | null
  >(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Mount strictly ONE PreviewPlayer (Mobile OR Desktop) so audio NEVER double-plays/echoes
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const [dismissedIncomingAudioId, setDismissedIncomingAudioId] =
    React.useState<string | null>(null);

  const handleToggleMasterMute = React.useCallback(() => {
    setAudioMixer((prev) => {
      const nextMuted = !prev.isMasterMuted;
      editorTaskQueue.setMasterMuted(nextMuted);
      return {
        ...prev,
        isMasterMuted: nextMuted,
      };
    });
  }, []);

  const handleToggleTrackMute = React.useCallback((key: AudioTrackKey) => {
    setAudioMixer((prev) => ({
      ...prev,
      trackMuted: {
        ...prev.trackMuted,
        [key]: !prev.trackMuted[key],
      },
    }));
  }, []);

  const handleToggleTrackSolo = React.useCallback((key: AudioTrackKey) => {
    setAudioMixer((prev) => ({
      ...prev,
      trackSolo: {
        ...prev.trackSolo,
        [key]: !prev.trackSolo[key],
      },
    }));
  }, []);

  const handleAudioLevelsChange = React.useCallback(
    (left: number, right: number) => {
      setVuLevels((prev) => {
        if (
          Math.abs(prev.left - left) < 0.02 &&
          Math.abs(prev.right - right) < 0.02
        ) {
          return prev;
        }
        return { left, right };
      });
    },
    []
  );

  // Ensure at least one editor project exists on mount (guaranteed to resolve)
  React.useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const proj = await ensureInitialEditorProject();
        if (active && proj) {
          setActiveProjectId((prev) => prev ?? proj.id);
          setHydrationError(null);
        }
      } catch (err) {
        if (!active) return;
        const msg = isQuotaExceededError(err)
          ? "พื้นที่เก็บข้อมูลในเครื่องเต็ม กรุณาลบคลิปเก่าหรือนำเข้าทีละน้อย"
          : "ไม่สามารถโหลดข้อมูลโปรเจกต์จากเครื่องได้ คุณสามารถรีเซ็ตแคชโปรเจกต์ที่ค้างได้ด้านล่าง";
        setHydrationError(msg);
        setErrorMessage(msg);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  // Keep activeProject resolved from the single active record
  const activeProject: EditorProject | null = activeProjectRecord ?? null;

  // 8-second hydration recovery watchdog so /editor can NEVER hang indefinitely
  React.useEffect(() => {
    if (activeProject) {
      setHydrationTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setHydrationTimedOut(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [activeProject]);

  const handleResetStuckProjectCache = async () => {
    setIsResettingCache(true);
    setHydrationError(null);
    try {
      // Cancel all in-flight tasks/decodes and close stale Dexie handle WITHOUT wiping user projects
      editorTaskQueue.cancelAll();
      clearFilmstripCache();
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.removeItem("veo-flow-safe-mode-no-preview");
        } catch {
          // ignore
        }
        window.location.reload();
      }
    } catch {
      setHydrationError(
        "ไม่สามารถรีเซ็ตการเชื่อมต่อได้ กรุณาลองเปิดแบบไม่โหลดพรีวิวอัตโนมัติ"
      );
      setIsResettingCache(false);
    }
  };

  const handleOpenSafeModeNoAutoPreview = async () => {
    setIsResettingCache(true);
    setHydrationError(null);
    try {
      editorTaskQueue.cancelAll();
      clearFilmstripCache();
      try {
        db.close();
      } catch {
        // ignore
      }
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem("veo-flow-safe-mode-no-preview", "1");
        } catch {
          // ignore
        }
      }
      await db.open();
      const proj = await ensureInitialEditorProject();
      if (proj) {
        setActiveProjectId(proj.id);
        setHydrationTimedOut(false);
        showEditorToast("เปิดโหมดปลอดภัย (ไม่โหลดพรีวิวอัตโนมัติ) แล้ว");
      }
    } catch {
      setHydrationError(
        "ไม่สามารถเปิดฐานข้อมูลในเครื่องได้ กรุณารีเฟรชหน้าเว็บอีกครั้ง"
      );
    } finally {
      setIsResettingCache(false);
    }
  };

  const sortedShots = React.useMemo(
    () =>
      activeProject
        ? [...activeProject.shots].sort((a, b) => a.order - b.order)
        : [],
    [activeProject]
  );

  // Synchronous playhead-aware auto-select fallback so selectedShot is never null when clips exist
  const effectiveSelectedShotIndex = React.useMemo(() => {
    if (sortedShots.length === 0) return -1;
    if (selectedShotId) {
      const exactIdx = sortedShots.findIndex((s) => s.id === selectedShotId);
      if (exactIdx >= 0) return exactIdx;
    }
    const layout = computeTimelineLayout(sortedShots);
    const atPlayhead = layout.items.find(
      (it) =>
        currentTimeSec >= it.timelineStartSec &&
        currentTimeSec <= it.timelineEndSec
    );
    return atPlayhead ? atPlayhead.index : 0;
  }, [sortedShots, selectedShotId, currentTimeSec]);

  const selectedShotIndex = effectiveSelectedShotIndex;

  // Keep selectedShotId state synchronized with the resolved clip
  React.useEffect(() => {
    if (!activeProject) return;
    if (sortedShots.length === 0) {
      if (selectedShotId !== null) setSelectedShotId(null);
      return;
    }
    const resolvedId = sortedShots[effectiveSelectedShotIndex]?.id ?? sortedShots[0].id;
    if (selectedShotId !== resolvedId) {
      setSelectedShotId(resolvedId);
    }
  }, [activeProject, sortedShots, effectiveSelectedShotIndex, selectedShotId]);

  const audioAssetList = React.useMemo(() => audioAssets ?? [], [audioAssets]);

  const audioAssetMap = React.useMemo(
    () => new Map<string, AudioAsset>(audioAssetList.map((a) => [a.id, a])),
    [audioAssetList]
  );

  const mediaBlobMap = React.useMemo(() => {
    const map = new Map<string, Blob>();
    for (const item of mediaAssets ?? []) {
      if (item.blob) map.set(item.id, item.blob);
    }
    return map;
  }, [mediaAssets]);

  const selectedShot =
    selectedShotIndex >= 0 ? sortedShots[selectedShotIndex] : null;

  const incomingAudioAsset = React.useMemo(() => {
    if (
      !incomingAudioAssetId ||
      incomingAudioAssetId === dismissedIncomingAudioId
    ) {
      return null;
    }
    return audioAssetMap.get(incomingAudioAssetId) ?? null;
  }, [incomingAudioAssetId, dismissedIncomingAudioId, audioAssetMap]);

  const clearIncomingAudioQuery = () => {
    if (incomingAudioAssetId) {
      setDismissedIncomingAudioId(incomingAudioAssetId);
    }
    router.replace("/editor");
  };

  // Persist helper with Undo history, QuotaExceededError guard & Auto-Save indicator
  const patchProject = React.useCallback(
    async (
      patch: Partial<Omit<EditorProject, "id" | "createdAt">>,
      options?: { skipHistory?: boolean }
    ): Promise<boolean> => {
      if (!activeProject) return false;
      if (!options?.skipHistory) {
        undoHistory.recordBeforeChange(activeProject);
      }
      setSaveState("saving");
      try {
        await updateEditorProject(activeProject.id, patch);
        return true;
      } catch (err) {
        const msg = isQuotaExceededError(err)
          ? "พื้นที่เก็บข้อมูลในเครื่องเต็ม กรุณาลบคลิปเก่าหรือนำเข้าทีละน้อย"
          : "ไม่สามารถบันทึกการเปลี่ยนแปลงลงเครื่องได้ กรุณาลองใหม่อีกครั้ง";
        setErrorMessage(msg);
        setToastMessage(msg);
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setToastMessage(null);
        }, 3500);
        return false;
      } finally {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
        }
        saveTimerRef.current = window.setTimeout(() => {
          setSaveState("saved");
        }, 450);
      }
    },
    [activeProject, undoHistory]
  );

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleUndo = React.useCallback(() => {
    if (!activeProject) return;
    const prev = undoHistory.popUndo(activeProject);
    if (!prev) return;
    void patchProject(prev, { skipHistory: true });
  }, [activeProject, undoHistory, patchProject]);

  const handleRedo = React.useCallback(() => {
    if (!activeProject) return;
    const next = undoHistory.popRedo(activeProject);
    if (!next) return;
    void patchProject(next, { skipHistory: true });
  }, [activeProject, undoHistory, patchProject]);

  const handleUpdateAutoDucking = React.useCallback(
    (patch: { autoDucking?: boolean; duckingLevel?: number }) => {
      void patchProject(patch);
    },
    [patchProject]
  );

  // Add AI-generated image (or dataURL image) directly to V1 as an editable 4s shot
  const handleAddImageShot = React.useCallback(
    async (params: {
      imageDataUrl: string;
      mimeType: string;
      title: string;
      durationSec?: number;
    }) => {
      if (!activeProject) return;
      const res = await fetch(params.imageDataUrl);
      const blob = await res.blob();
      const targetDur = Math.min(15, Math.max(1, params.durationSec ?? 4));
      const newShot: EditorShot = {
        id: createSafeId(),
        order: sortedShots.length,
        title: params.title.trim() || `ภาพ AI #${sortedShots.length + 1}`,
        sourceType: "upload",
        mediaType: "image",
        imageBlob: blob,
        thumbnailDataUrl: params.imageDataUrl,
        durationSec: 15,
        trimStartSec: 0,
        trimEndSec: targetDur,
        volume: 0,
        muted: true,
        voiceOffsetSec: 0,
        voiceVolume: 1,
        speed: 1,
        filterPreset: "none",
        brightness: 0,
        contrast: 1,
        saturation: 1,
        transitionOut: "none",
        transitionDurationSec: 0.5,
        audioFadeInSec: 0,
        audioFadeOutSec: 0,
        frameFit: "contain",
      };
      const nextShots = reindexShots([...sortedShots, newShot]);
      await patchProject({ shots: nextShots });
      setSelectedShotId(newShot.id);
      setSelectedTrackId(null);
      const layout = computeTimelineLayout(nextShots);
      const match = layout.items.find((it) => it.shot.id === newShot.id);
      triggerTimelineFocus({
        targetTimeSec: match?.timelineStartSec ?? currentTimeSec,
        targetLane: "v1",
        highlightItemId: newShot.id,
        toastMessageTh: "เพิ่มภาพลงไทม์ไลน์แล้ว",
      });
    },
    [activeProject, sortedShots, patchProject, currentTimeSec, triggerTimelineFocus]
  );

  // Atomically apply a Zod-validated AI EditAssistPlan (single Undo step!)
  const handleApplyAiPlan = React.useCallback(
    async (plan: EditAssistPlan) => {
      if (!activeProject) return;

      const shotPatchMap = new Map(
        (plan.shotUpdates ?? []).map((u) => [u.shotId, u])
      );

      const nextShots = sortedShots.map((shot) => {
        const u = shotPatchMap.get(shot.id);
        if (!u) return shot;
        return {
          ...shot,
          ...(u.filterPreset !== undefined ? { filterPreset: u.filterPreset } : {}),
          ...(u.speed !== undefined ? { speed: u.speed } : {}),
          ...(u.frameFit !== undefined ? { frameFit: u.frameFit } : {}),
          ...(u.transitionOut !== undefined ? { transitionOut: u.transitionOut } : {}),
          ...(u.transitionDurationSec !== undefined
            ? { transitionDurationSec: u.transitionDurationSec }
            : {}),
          ...(u.textOverlay !== undefined ? { textOverlay: u.textOverlay } : {}),
        };
      });

      const nextTracks = [...activeProject.bgmTracks];
      for (const rec of plan.recommendedSoundIds ?? []) {
        const catalogItem = BUILTIN_SOUND_CATALOG.find(
          (c) => c.id === rec.soundId
        );
        if (!catalogItem) continue;

        let asset = audioAssetList.find(
          (a) =>
            a.name === catalogItem.nameTh &&
            a.category === catalogItem.defaultTrack
        );
        if (!asset) {
          const blob = await resolveCatalogSoundBlob(catalogItem);
          asset = await createAudioAsset({
            name: catalogItem.nameTh,
            category: catalogItem.defaultTrack,
            mimeType: blob.type || "audio/wav",
            durationSec: catalogItem.durationSec,
            blob,
          });
        }

        nextTracks.push({
          id: createSafeId(),
          audioAssetId: asset.id,
          trackType: rec.trackType,
          startTimeSec: Math.max(0, rec.startTimeSec ?? 0),
          trimStartSec: 0,
          trimEndSec: catalogItem.durationSec,
          volume: rec.trackType === "bgm" ? 0.35 : 0.85,
          muted: false,
          loop: Boolean(rec.loop ?? catalogItem.loopable),
        });
      }

      await patchProject({
        shots: nextShots,
        bgmTracks: nextTracks,
        ...(plan.projectUpdates?.autoDucking !== undefined
          ? { autoDucking: plan.projectUpdates.autoDucking }
          : {}),
        ...(plan.projectUpdates?.duckingLevel !== undefined
          ? { duckingLevel: plan.projectUpdates.duckingLevel }
          : {}),
      });
    },
    [activeProject, sortedShots, audioAssetList, patchProject]
  );

  const handleCreateProject = async () => {
    setIsPlaying(false);
    const created = await createEditorProject({
      aspectRatio: activeProject?.aspectRatio ?? "16:9",
    });
    setActiveProjectId(created.id);
    setSelectedShotId(null);
    setSelectedTrackId(null);
    setCurrentTimeSec(0);
  };

  const handleDeleteCurrentProject = async () => {
    if (!activeProject || !editorProjects || editorProjects.length <= 1) return;
    setIsPlaying(false);
    const remaining = editorProjects.filter((p) => p.id !== activeProject.id);
    await deleteEditorProject(activeProject.id);
    setActiveProjectId(remaining[0]?.id ?? null);
    setSelectedTrackId(null);
    setCurrentTimeSec(0);
  };

  const handleUploadVideos = (
    files: FileList,
    insertMode: "append" | "at-playhead" = "append"
  ) => {
    if (!activeProject) return;
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    const firstFileName = fileArray[0].name;
    const isFirstImage = isImageFile(fileArray[0]);

    const enqueueRes = editorTaskQueue.enqueue({
      labelThai: isFirstImage ? "กำลังนำเข้าภาพ" : "กำลังนำเข้าคลิป",
      detailThai:
        fileArray.length > 1
          ? `${firstFileName} (1/${fileArray.length})`
          : firstFileName,
      timeoutSec: isFirstImage ? 15 : 20,
      canCancel: true,
      run: async ({ signal, updateProgress }) => {
        setIsImporting(true);
        setErrorMessage(null);

        const withTimeout = <T,>(
          promise: Promise<T>,
          ms: number,
          label: string
        ): Promise<T> =>
          new Promise<T>((resolve, reject) => {
            const timer = window.setTimeout(
              () => reject(new Error(`การประมวลผลไฟล์ ${label} ใช้เวลานานเกินกำหนด`)),
              ms
            );
            const onAbort = () => {
              window.clearTimeout(timer);
              reject(new DOMException("Aborted", "AbortError"));
            };
            signal.addEventListener("abort", onAbort, { once: true });
            promise.then(
              (val) => {
                window.clearTimeout(timer);
                signal.removeEventListener("abort", onAbort);
                resolve(val);
              },
              (err) => {
                window.clearTimeout(timer);
                signal.removeEventListener("abort", onAbort);
                reject(err);
              }
            );
          });

        try {
          const latestProj = await db.editorProjects.get(activeProject.id);
          const baseShots = latestProj
            ? [...latestProj.shots].sort((a, b) => a.order - b.order)
            : [...sortedShots];
          const nextShots = [...baseShots];
          let insertCursor =
            insertMode === "at-playhead" && selectedShotIndex >= 0
              ? Math.min(nextShots.length, selectedShotIndex + 1)
              : nextShots.length;
          let addedCount = 0;
          let lastAddedShotId: string | null = null;
          let failedCount = 0;
          let quotaHit = false;
          let cancelled = false;

          for (let i = 0; i < fileArray.length; i += 1) {
            if (signal.aborted) {
              cancelled = true;
              break;
            }

            const file = fileArray[i];
            const pct = Math.round(((i + 0.2) / fileArray.length) * 100);
            updateProgress(
              pct,
              fileArray.length > 1
                ? `${file.name} (${i + 1}/${fileArray.length})`
                : file.name
            );

            await new Promise((r) => window.setTimeout(r, 20));
            if (signal.aborted) {
              cancelled = true;
              break;
            }

            try {
              if (isImageFile(file)) {
                // Dedicated image path — NEVER routes through video decoder or FFmpeg
                const optimized = await withTimeout(
                  optimizeImageForEditor(file, {
                    maxEdgePx: 1920,
                    quality: 0.85,
                    thumbMaxEdgePx: 240,
                    timeoutMs: 14000,
                  }),
                  16000,
                  file.name
                );
                const cleanTitle =
                  file.name.replace(/\.[^/.]+$/, "") ||
                  `ภาพที่ ${nextShots.length + 1}`;
                const imageShot: EditorShot = {
                  id: createSafeId(),
                  order: nextShots.length,
                  title: cleanTitle,
                  sourceType: "upload",
                  mediaType: "image",
                  imageBlob: optimized.blob,
                  thumbnailDataUrl: optimized.thumbnailDataUrl,
                  durationSec: 15,
                  trimStartSec: 0,
                  trimEndSec: 4,
                  volume: 0,
                  muted: true,
                  voiceOffsetSec: 0,
                  voiceVolume: 1,
                  speed: 1,
                  filterPreset: "none",
                  brightness: 0,
                  contrast: 1,
                  saturation: 1,
                  transitionOut: "none",
                  transitionDurationSec: 0.5,
                  audioFadeInSec: 0,
                  audioFadeOutSec: 0,
                  frameFit: "contain",
                };
                nextShots.splice(insertCursor, 0, imageShot);
                insertCursor += 1;
                lastAddedShotId = imageShot.id;
              } else {
                const meta = await withTimeout(
                  probeVideoMetadata(file),
                  18000,
                  file.name
                );
                const cleanTitle =
                  file.name.replace(/\.[^/.]+$/, "") ||
                  `ช็อตที่ ${nextShots.length + 1}`;
                const shot: EditorShot = {
                  id: createSafeId(),
                  order: nextShots.length,
                  title: cleanTitle,
                  sourceType: "upload",
                  mediaType: "video",
                  videoBlob: file,
                  thumbnailDataUrl: meta.thumbnailDataUrl,
                  durationSec: meta.durationSec,
                  trimStartSec: 0,
                  trimEndSec: meta.durationSec,
                  volume: 1,
                  muted: false,
                  voiceOffsetSec: 0,
                  voiceVolume: 1,
                  speed: 1,
                  filterPreset: "none",
                  brightness: 0,
                  contrast: 1,
                  saturation: 1,
                  transitionOut: "none",
                  transitionDurationSec: 0.5,
                  audioFadeInSec: 0,
                  audioFadeOutSec: 0,
                };
                nextShots.splice(insertCursor, 0, shot);
                insertCursor += 1;
                lastAddedShotId = shot.id;
              }

              const saved = await patchProject(
                { shots: reindexShots(nextShots) },
                { skipHistory: addedCount > 0 }
              );
              if (!saved) {
                insertCursor = Math.max(0, insertCursor - 1);
                nextShots.splice(insertCursor, 1);
                quotaHit = true;
                break;
              }
              addedCount += 1;
              updateProgress(
                Math.round(((i + 1) / fileArray.length) * 100),
                file.name
              );
            } catch (err) {
              if (
                signal.aborted ||
                (err instanceof DOMException && err.name === "AbortError")
              ) {
                cancelled = true;
                break;
              }
              if (isQuotaExceededError(err)) {
                quotaHit = true;
                setErrorMessage(
                  "พื้นที่เก็บข้อมูลในเครื่องเต็ม กรุณาลบคลิปเก่าหรือนำเข้าทีละน้อย"
                );
                break;
              }
              failedCount += 1;
              console.warn(
                "[VEO_FLOW_TECH:EditorView.uploadVideos] Skipped unreadable media file:",
                file.name,
                err
              );
            }
          }

          if (addedCount > 0) {
            const reindexed = reindexShots(nextShots);
            const lastAdded =
              (lastAddedShotId
                ? reindexed.find((s) => s.id === lastAddedShotId)
                : undefined) ?? reindexed[reindexed.length - 1];
            if (lastAdded) {
              setSelectedShotId(lastAdded.id);
              setSelectedTrackId(null);
              const layout = computeTimelineLayout(reindexed);
              const match = layout.items.find(
                (it) => it.shot.id === lastAdded.id
              );
              triggerTimelineFocus({
                targetTimeSec: match?.timelineStartSec ?? currentTimeSec,
                targetLane: "v1",
                highlightItemId: lastAdded.id,
                toastMessageTh: cancelled
                  ? `นำเข้าแล้ว ${addedCount} ไฟล์ (ยกเลิกส่วนที่เหลือ)`
                  : `เพิ่มสื่อลงไทม์ไลน์แล้ว (${addedCount} ไฟล์)`,
              });
            }
            void refreshStorageSummary();
          } else if (cancelled) {
            showEditorToast("ยกเลิกการนำเข้าแล้ว");
          }

          if (failedCount > 0 && !quotaHit) {
            setErrorMessage(
              `ไม่สามารถนำเข้าไฟล์ได้ ${failedCount} ไฟล์ กรุณาตรวจสอบรูปแบบไฟล์ (.mp4, .webm, .jpg, .png, .webp)`
            );
          }
        } finally {
          setIsImporting(false);
        }
      },
    });

    if (!enqueueRes.accepted && enqueueRes.rejectionMessageThai) {
      showEditorToast(enqueueRes.rejectionMessageThai);
    }
  };

  const handleImportFromLibrary = async (choices: LibraryVideoChoice[]) => {
    if (!activeProject || choices.length === 0) return;
    setIsImporting(true);
    setErrorMessage(null);

    try {
      const nextShots = [...sortedShots];
      for (const item of choices) {
        let durationSec = item.durationSec || 5;
        let thumbnailDataUrl: string | undefined;
        try {
          const source = item.videoBlob ?? item.videoUrlFallback;
          if (source) {
            const meta = await probeVideoMetadata(source);
            durationSec = meta.durationSec || durationSec;
            thumbnailDataUrl = meta.thumbnailDataUrl;
          }
        } catch {
          // Use fallback duration from Library metadata
        }

        const shot: EditorShot = {
          id: createSafeId(),
          order: nextShots.length,
          title: item.title,
          sourceType: "library",
          videoBlob: item.videoBlob,
          mediaAssetId: item.mediaAssetId,
          generationId: item.generationId,
          videoUrlFallback: item.videoUrlFallback,
          thumbnailDataUrl,
          durationSec,
          trimStartSec: 0,
          trimEndSec: durationSec,
          volume: 1,
          muted: false,
          voiceOffsetSec: 0,
          voiceVolume: 1,
          speed: 1,
          filterPreset: "none",
          brightness: 0,
          contrast: 1,
          saturation: 1,
          transitionOut: "none",
          transitionDurationSec: 0.5,
          audioFadeInSec: 0,
          audioFadeOutSec: 0,
        };
        nextShots.push(shot);
      }

      const reindexed = reindexShots(nextShots);
      await patchProject({ shots: reindexed });
      const lastAdded = reindexed[reindexed.length - 1];
      if (lastAdded) {
        setSelectedShotId(lastAdded.id);
        setSelectedTrackId(null);
        const layout = computeTimelineLayout(reindexed);
        const match = layout.items.find((it) => it.shot.id === lastAdded.id);
        triggerTimelineFocus({
          targetTimeSec: match?.timelineStartSec ?? currentTimeSec,
          targetLane: "v1",
          highlightItemId: lastAdded.id,
          toastMessageTh: "นำเข้าคลิปจากคลังลงไทม์ไลน์แล้ว",
        });
      }
    } catch {
      setErrorMessage("ไม่สามารถนำเข้าคลิปจากคลังผลงานได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsImporting(false);
    }
  };

  const handleUpdateShot = React.useCallback(
    (shotId: string, patch: Partial<EditorShot>) => {
      if (!activeProject) return;
      const prevShot = sortedShots.find((s) => s.id === shotId);
      if (!prevShot) {
        showEditorToast("ไม่พบช็อตนี้แล้ว (อาจถูกลบหรือแบ่งครึ่งไปแล้ว)");
        return;
      }
      const next = sortedShots.map((s) =>
        s.id === shotId ? { ...s, ...patch } : s
      );
      void patchProject({ shots: next });

      if (patch.voiceAssetId && patch.voiceAssetId !== prevShot?.voiceAssetId) {
        const layout = computeTimelineLayout(next);
        const match = layout.items.find((it) => it.shot.id === shotId);
        triggerTimelineFocus({
          targetTimeSec:
            (match?.timelineStartSec ?? currentTimeSec) +
            Math.max(0, patch.voiceOffsetSec ?? prevShot?.voiceOffsetSec ?? 0),
          targetLane: "a1",
          highlightItemId: `a1-${shotId}`,
          toastMessageTh: "ใส่เสียงพากย์ลงช็อตแล้ว",
        });
      }
    },
    [activeProject, sortedShots, patchProject, currentTimeSec, triggerTimelineFocus]
  );

  const handleReorderShot = (fromIndex: number, toIndex: number) => {
    if (
      !activeProject ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= sortedShots.length ||
      toIndex >= sortedShots.length
    ) {
      return;
    }
    void patchProject({ shots: reorderShots(sortedShots, fromIndex, toIndex) });
  };

  const handleDuplicateShot = React.useCallback(
    (shotId: string) => {
      if (!activeProject) return;
      const idx = sortedShots.findIndex((s) => s.id === shotId);
      if (idx === -1) return;
      const source = sortedShots[idx];
      const clone: EditorShot = {
        ...source,
        id: createSafeId(),
        title: `${source.title} (สำเนา)`,
      };
      const copy = [...sortedShots];
      copy.splice(idx + 1, 0, clone);
      void patchProject({ shots: reindexShots(copy) });
      setSelectedShotId(clone.id);
    },
    [activeProject, sortedShots, patchProject]
  );

  const handleSplitShot = React.useCallback(
    (shotId: string, splitSourceTimeSec?: number) => {
      if (!activeProject) return;
      const idx = sortedShots.findIndex((s) => s.id === shotId);
      if (idx === -1) return;
      const source = sortedShots[idx];
      const fallbackMid =
        Math.round(((source.trimStartSec + source.trimEndSec) / 2) * 10) / 10;
      const candidate =
        splitSourceTimeSec !== undefined
          ? Math.round(splitSourceTimeSec * 10) / 10
          : fallbackMid;

      const splitPoint =
        candidate >= source.trimStartSec + 0.2 &&
        candidate <= source.trimEndSec - 0.2
          ? candidate
          : fallbackMid;

      if (
        splitPoint < source.trimStartSec + 0.2 ||
        splitPoint > source.trimEndSec - 0.2
      ) {
        return;
      }

      const firstPart: EditorShot = {
        ...source,
        title: `${source.title} (ส่วนที่ 1)`,
        trimEndSec: splitPoint,
      };
      const secondPart: EditorShot = {
        ...source,
        id: createSafeId(),
        title: `${source.title} (ส่วนที่ 2)`,
        trimStartSec: splitPoint,
        voiceAssetId: undefined,
        voiceOffsetSec: 0,
      };

      const copy = [...sortedShots];
      copy.splice(idx, 1, firstPart, secondPart);
      void patchProject({ shots: reindexShots(copy) });
      setSelectedShotId(secondPart.id);
    },
    [activeProject, sortedShots, patchProject]
  );

  const handleSplitAtPlayhead = React.useCallback(() => {
    if (!activeProject) return;
    const split = computeSplitPoints(sortedShots, currentTimeSec, {
      minEdgeSec: 0.3,
    });
    if (!split.ok) {
      showEditorToast(split.messageThai);
      return;
    }
    const source = sortedShots[split.shotIndex];
    if (!source) return;

    const secondShotId = createSafeId();
    const firstPart: EditorShot = {
      ...source,
      title: `${source.title} (ส่วนที่ 1)`,
      trimStartSec: split.firstTrimStartSec,
      trimEndSec: split.firstTrimEndSec,
    };
    const secondPart: EditorShot = {
      ...source,
      id: secondShotId,
      title: `${source.title} (ส่วนที่ 2)`,
      trimStartSec: split.secondTrimStartSec,
      trimEndSec: split.secondTrimEndSec,
      voiceAssetId: undefined,
      voiceOffsetSec: 0,
    };

    const nextShots = [...sortedShots];
    nextShots.splice(split.shotIndex, 1, firstPart, secondPart);
    void patchProject({ shots: reindexShots(nextShots) });
    setSelectedShotId(secondShotId);
    showEditorToast("แบ่งคลิปเรียบร้อยแล้ว");
  }, [activeProject, sortedShots, currentTimeSec, patchProject, showEditorToast]);

  const handleUpdateSeamTransition = React.useCallback(
    (
      seamIndex: number,
      transitionOut: ShotTransitionType,
      durationSec: number
    ) => {
      if (!activeProject) return;
      const nextShots = updateSeamTransition(
        sortedShots,
        seamIndex,
        transitionOut,
        durationSec
      );
      void patchProject({ shots: nextShots });
    },
    [activeProject, sortedShots, patchProject]
  );

  const handleApplyTransitionToAllSeams = React.useCallback(
    (transitionOut: ShotTransitionType, durationSec: number) => {
      if (!activeProject) return;
      const nextShots = applyTransitionToAllSeams(
        sortedShots,
        transitionOut,
        durationSec
      );
      void patchProject({ shots: nextShots });
      setToastMessage(
        transitionOut === "none"
          ? "ตั้งค่าทุกจุดเชื่อมเป็นตัดฉับแล้ว"
          : "ใช้ทรานซิชันกับทุกจุดเชื่อมเรียบร้อย"
      );
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastMessage(null);
      }, 2400);
    },
    [activeProject, sortedShots, patchProject]
  );

  const handlePreviewSeam = React.useCallback(
    (seamIndex: number) => {
      const { items } = computeTimelineLayout(sortedShots);
      const seamItem = items[seamIndex];
      if (!seamItem) return;
      const startPreviewAt = Math.max(0, seamItem.timelineEndSec - 1.0);
      setActiveSeamIndex(null);
      setSelectedShotId(seamItem.shot.id);
      setCurrentTimeSec(startPreviewAt);
      setIsPlaying(true);
    },
    [sortedShots]
  );

  const handleDeleteShot = React.useCallback(
    (shotId: string) => {
      if (!activeProject) return;
      setIsPlaying(false);
      const next = computePostDeleteState(sortedShots, shotId, currentTimeSec);
      void patchProject({ shots: next.remainingShots });
      setSelectedShotId(next.nextSelectedShotId);
      setCurrentTimeSec(next.nextPlayheadSec);

      if (next.nextSelectedShotId) {
        triggerTimelineFocus({
          targetTimeSec: next.nextPlayheadSec,
          targetLane: "v1",
          highlightItemId: next.nextSelectedShotId,
          toastMessageTh: "ลบคลิปแล้ว (กดย้อนกลับเพื่อกู้คืนได้)",
        });
      } else {
        showEditorToast("ลบคลิปแล้ว (กดย้อนกลับเพื่อกู้คืนได้)");
      }
    },
    [
      activeProject,
      sortedShots,
      currentTimeSec,
      patchProject,
      triggerTimelineFocus,
      showEditorToast,
    ]
  );

  const handleAddBgmTrack = React.useCallback(
    (asset: AudioAsset, options?: AddAudioTrackOptions) => {
      if (!activeProject) return;
      const trackType =
        options?.trackType ?? (asset.category === "sfx" ? "sfx" : "bgm");
      const loop = Boolean(options?.loop);
      const requestedStart = Math.max(0, options?.startTimeSec ?? 0);
      const totalVidDur = computeTimelineLayout(sortedShots).totalDurationSec;
      const placement = loop
        ? { startTimeSec: 0, clampedToStart: false, noticeThai: undefined }
        : resolveSmartAudioStartTime(requestedStart, totalVidDur);

      const track: EditorTrackAudio = {
        id: createSafeId(),
        audioAssetId: asset.id,
        trackType,
        startTimeSec: placement.startTimeSec,
        trimStartSec: 0,
        trimEndSec: asset.durationSec > 0 ? asset.durationSec : 10,
        volume: trackType === "bgm" ? 0.35 : 0.75,
        muted: false,
        loop,
      };
      void patchProject({ bgmTracks: [...activeProject.bgmTracks, track] });
      setSelectedTrackId(track.id);
      triggerTimelineFocus({
        targetTimeSec: placement.startTimeSec,
        targetLane: trackType === "sfx" ? "a3" : "a2",
        highlightItemId: track.id,
        toastMessageTh:
          placement.noticeThai ??
          (loop ? "วางเสียงวนเต็มคลิปแล้ว" : "วางเสียงที่หัวอ่านแล้ว"),
      });
    },
    [activeProject, sortedShots, patchProject, triggerTimelineFocus]
  );

  const handleUpdateBgmTrack = React.useCallback(
    (trackId: string, patch: Partial<EditorTrackAudio>) => {
      if (!activeProject) return;
      const next = activeProject.bgmTracks.map((tr) =>
        tr.id === trackId ? { ...tr, ...patch } : tr
      );
      void patchProject({ bgmTracks: next });
    },
    [activeProject, patchProject]
  );

  const handleDeleteBgmTrack = React.useCallback(
    (trackId: string) => {
      if (!activeProject) return;
      const next = activeProject.bgmTracks.filter((tr) => tr.id !== trackId);
      void patchProject({ bgmTracks: next });
      if (selectedTrackId === trackId) {
        setSelectedTrackId(null);
      }
    },
    [activeProject, selectedTrackId, patchProject]
  );

  const handleSwitchTrackCategory = React.useCallback(
    (track: EditorTrackAudio, nextCategory: AudioAssetCategory) => {
      if (!activeProject) return;
      void updateAudioAssetCategory(track.audioAssetId, nextCategory);

      if (nextCategory === "voice") {
        const targetShot = selectedShot ?? sortedShots[0];
        if (!targetShot) {
          showEditorToast("กรุณาเพิ่มคลิปวิดีโอก่อนย้ายไปยังเสียงพากย์ (A1)");
          return;
        }
        const { items } = computeTimelineLayout(sortedShots);
        const targetTiming =
          items.find(
            (it) =>
              track.startTimeSec >= it.timelineStartSec &&
              track.startTimeSec < it.timelineEndSec
          ) ??
          items.find((it) => it.shot.id === targetShot.id) ??
          items[0];

        const offsetSec = computeVoiceOffsetForShot(
          targetTiming.timelineStartSec,
          track.startTimeSec,
          getShotEffectiveDuration(targetTiming.shot)
        );
        const nextShots = sortedShots.map((s) =>
          s.id === targetTiming.shot.id
            ? {
                ...s,
                voiceAssetId: track.audioAssetId,
                voiceOffsetSec: offsetSec,
                voiceVolume: Math.min(1.5, Math.max(0.5, track.volume || 0.85)),
              }
            : s
        );
        const remainingTracks = activeProject.bgmTracks.filter(
          (tr) => tr.id !== track.id
        );
        void patchProject({ shots: nextShots, bgmTracks: remainingTracks });
        if (selectedTrackId === track.id) setSelectedTrackId(null);
        triggerTimelineFocus({
          targetTimeSec: targetTiming.timelineStartSec + offsetSec,
          targetLane: "a1",
          highlightItemId: `a1-${targetTiming.shot.id}`,
          toastMessageTh: "ย้ายไปยังแทร็กเสียงพากย์ (A1) แล้ว",
        });
        return;
      }

      const nextTracks = activeProject.bgmTracks.map((tr) =>
        tr.id === track.id ? { ...tr, trackType: nextCategory } : tr
      );
      void patchProject({ bgmTracks: nextTracks });
      triggerTimelineFocus({
        targetTimeSec: track.startTimeSec,
        targetLane: nextCategory === "sfx" ? "a3" : "a2",
        highlightItemId: track.id,
        toastMessageTh:
          nextCategory === "bgm"
            ? "ย้ายไปยังแทร็ก BGM (A2) แล้ว"
            : "ย้ายไปยังแทร็ก SFX (A3) แล้ว",
      });
    },
    [
      activeProject,
      selectedShot,
      sortedShots,
      selectedTrackId,
      patchProject,
      showEditorToast,
      triggerTimelineFocus,
    ]
  );

  const handleDeleteSelectedItem = React.useCallback(() => {
    if (selectedTrackId) {
      handleDeleteBgmTrack(selectedTrackId);
    } else if (selectedShotId) {
      handleDeleteShot(selectedShotId);
    }
  }, [selectedTrackId, selectedShotId, handleDeleteBgmTrack, handleDeleteShot]);

  // Two-Way Sync (1): Playhead -> Active Clip Auto-Select
  const handlePlayheadTimeChange = React.useCallback(
    (nextTimeSec: number) => {
      setCurrentTimeSec(nextTimeSec);
      const hit = getClipAtTime(sortedShots, nextTimeSec);
      if (hit && hit.shot.id !== selectedShotId) {
        setSelectedShotId(hit.shot.id);
      }
    },
    [sortedShots, selectedShotId]
  );

  // Two-Way Sync (2): Clip Tap -> Playhead Seek (when playhead is outside the tapped clip)
  const handleSelectShotAndSeek = React.useCallback(
    (shotId: string) => {
      setSelectedShotId(shotId);
      setSelectedTrackId(null);
      const { items } = computeTimelineLayout(sortedShots);
      const match = items.find((it) => it.shot.id === shotId);
      if (
        match &&
        (currentTimeSec < match.timelineStartSec ||
          currentTimeSec >= match.timelineEndSec)
      ) {
        setCurrentTimeSec(match.timelineStartSec);
      }
    },
    [sortedShots, currentTimeSec]
  );

  // Reset preview shuttle speed to 1x whenever playback stops
  React.useEffect(() => {
    if (!isPlaying && previewSpeedMultiplier !== 1) {
      setPreviewSpeedMultiplier(1);
    }
  }, [isPlaying, previewSpeedMultiplier]);

  const totalTimelineDurationSec = React.useMemo(
    () => computeTimelineLayout(sortedShots).totalDurationSec,
    [sortedShots]
  );

  const maxAudioOverflowSec = React.useMemo(() => {
    if (!activeProject || totalTimelineDurationSec <= 0) return 0;
    let maxOv = 0;
    for (const tr of activeProject.bgmTracks) {
      const ov = computeAudioOverflowSec({
        trackStartTimeSec: tr.startTimeSec,
        trackTrimStartSec: tr.trimStartSec,
        trackTrimEndSec: tr.trimEndSec,
        totalVideoDurationSec: totalTimelineDurationSec,
        loop: tr.loop,
      });
      if (ov > maxOv) maxOv = ov;
    }
    return maxOv;
  }, [activeProject, totalTimelineDurationSec]);

  const activeMicroHint = React.useMemo(
    () =>
      resolveActiveMicroHint({
        shotCount: sortedShots.length,
        maxAudioOverflowSec,
        hintsSeen,
        suppressed:
          tourOpen ||
          exportDialogOpen ||
          libraryModalOpen ||
          activeSeamIndex !== null ||
          desktopMenuOpen,
      }),
    [
      sortedShots.length,
      maxAudioOverflowSec,
      hintsSeen,
      tourOpen,
      exportDialogOpen,
      libraryModalOpen,
      activeSeamIndex,
      desktopMenuOpen,
    ]
  );

  // Full Desktop Keyboard Shortcuts with strict Input/Textarea/Select/ContentEditable Guard
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = document.activeElement ?? e.target;
      if (shouldIgnoreEditorShortcut(target)) {
        return;
      }
      if (exportDialogOpen || libraryModalOpen) return;

      // Help modal: ? or Shift + /
      if (e.key === "?" || (e.shiftKey && e.code === "Slash")) {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
        return;
      }
      if (shortcutsModalOpen) return;

      const mod = e.ctrlKey || e.metaKey;

      // Undo / Redo
      if (mod && e.code === "KeyZ") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.code === "KeyY") {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Ctrl/Cmd + D: Duplicate selected clip (prevent browser bookmark dialog)
      if (mod && e.code === "KeyD") {
        e.preventDefault();
        if (selectedShotId) handleDuplicateShot(selectedShotId);
        return;
      }

      // Skip remaining single-key shortcuts if Ctrl/Cmd/Alt is held
      if (mod || e.altKey) return;

      // Playback & Playhead
      if (e.code === "Space") {
        e.preventDefault();
        if (sortedShots.length > 0) {
          setPreviewSpeedMultiplier(1);
          setIsPlaying((p) => !p);
        }
        return;
      }
      if (e.code === "ArrowLeft") {
        e.preventDefault();
        const step = e.shiftKey ? 1.0 : 0.1;
        setCurrentTimeSec((t) => Math.max(0, Math.round((t - step) * 10) / 10));
        return;
      }
      if (e.code === "ArrowRight") {
        e.preventDefault();
        const step = e.shiftKey ? 1.0 : 0.1;
        setCurrentTimeSec((t) =>
          Math.min(
            totalTimelineDurationSec,
            Math.round((t + step) * 10) / 10
          )
        );
        return;
      }
      if (e.code === "KeyJ") {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewSpeedMultiplier(1);
        setCurrentTimeSec((t) => Math.max(0, Math.round((t - 1.0) * 10) / 10));
        return;
      }
      if (e.code === "KeyK") {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewSpeedMultiplier(1);
        return;
      }
      if (e.code === "KeyL") {
        e.preventDefault();
        if (sortedShots.length === 0) return;
        if (!isPlaying) {
          setPreviewSpeedMultiplier(1);
          setIsPlaying(true);
        } else {
          setPreviewSpeedMultiplier((spd) => (spd === 1 ? 2 : 1));
        }
        return;
      }
      if (e.code === "Home") {
        e.preventDefault();
        setCurrentTimeSec(0);
        return;
      }
      if (e.code === "End") {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTimeSec(totalTimelineDurationSec);
        return;
      }

      // Editing tools
      if (e.code === "KeyV") {
        e.preventDefault();
        setTimelineTool("select");
        return;
      }
      if (e.code === "KeyC") {
        e.preventDefault();
        setTimelineTool("razor");
        handleSplitAtPlayhead();
        return;
      }
      if (e.code === "Delete" || e.code === "Backspace") {
        e.preventDefault();
        handleDeleteSelectedItem();
        return;
      }

      // Track focus (1..5 -> V2, V1, A1, A2, A3)
      if (e.code === "Digit1") {
        e.preventDefault();
        setFocusedTrack("v2");
        return;
      }
      if (e.code === "Digit2") {
        e.preventDefault();
        setFocusedTrack("v1");
        return;
      }
      if (e.code === "Digit3") {
        e.preventDefault();
        setFocusedTrack("a1");
        return;
      }
      if (e.code === "Digit4") {
        e.preventDefault();
        setFocusedTrack("a2");
        return;
      }
      if (e.code === "Digit5") {
        e.preventDefault();
        setFocusedTrack("a3");
        return;
      }

      // Track Controls: M (Mute focused), Shift+M (Mute All), S (Solo focused), H (Hide/Show V1/V2)
      const trackToAudioKey: Partial<Record<TimelineTrackId, AudioTrackKey>> = {
        v1: "v1Audio",
        a1: "a1Voice",
        a2: "a2Bgm",
        a3: "a3Sfx",
      };

      if (e.code === "KeyM") {
        e.preventDefault();
        if (e.shiftKey) {
          handleToggleMasterMute();
        } else {
          const audioKey = trackToAudioKey[focusedTrack];
          if (audioKey) handleToggleTrackMute(audioKey);
          else handleToggleMasterMute();
        }
        return;
      }
      if (e.code === "KeyS") {
        e.preventDefault();
        const audioKey = trackToAudioKey[focusedTrack];
        if (audioKey) handleToggleTrackSolo(audioKey);
        return;
      }
      if (e.code === "KeyH") {
        e.preventDefault();
        if (focusedTrack === "v2") {
          setHideTextTrack((prev) => !prev);
        } else {
          setHideVideoTrack((prev) => !prev);
        }
        return;
      }

      // Timeline Zoom: + / =, -, \ or Shift+Z
      if (e.code === "Equal" || e.code === "NumpadAdd" || e.key === "+") {
        e.preventDefault();
        setZoomCommand({ nonce: Date.now() + Math.random(), type: "in" });
        return;
      }
      if (e.code === "Minus" || e.code === "NumpadSubtract") {
        e.preventDefault();
        setZoomCommand({ nonce: Date.now() + Math.random(), type: "out" });
        return;
      }
      if (e.code === "Backslash" || (e.shiftKey && e.code === "KeyZ")) {
        e.preventDefault();
        setZoomCommand({ nonce: Date.now() + Math.random(), type: "fit" });
        return;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    exportDialogOpen,
    libraryModalOpen,
    shortcutsModalOpen,
    sortedShots.length,
    totalTimelineDurationSec,
    isPlaying,
    selectedShotId,
    focusedTrack,
    handleUndo,
    handleRedo,
    handleDuplicateShot,
    handleSplitAtPlayhead,
    handleToggleMasterMute,
    handleToggleTrackMute,
    handleToggleTrackSolo,
    handleDeleteSelectedItem,
  ]);

  if (!activeProject) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 py-16 text-center space-y-4">
        <div className="space-y-1.5 max-w-sm">
          <p className="text-sm font-medium text-slate-200">
            {hydrationError
              ? hydrationError
              : hydrationTimedOut
                ? "การโหลดโปรเจกต์ใช้เวลานานกว่าปกติ (อาจเกิดจากไฟล์ค้างในแคชเครื่อง)"
                : "กำลังโหลดห้องตัดต่อวิดีโอ..."}
          </p>
          {!hydrationTimedOut && !hydrationError && (
            <p className="text-xs text-slate-500">
              กำลังเตรียมไทม์ไลน์และข้อมูลโปรเจกต์ในเครื่อง
            </p>
          )}
        </div>

        {(hydrationTimedOut || hydrationError) && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isResettingCache}
              onClick={() => void handleResetStuckProjectCache()}
              className="min-h-[44px] px-4"
            >
              {isResettingCache
                ? "กำลังรีเซ็ตการเชื่อมต่อ..."
                : "รีเซ็ตและโหลดหน้านี้ใหม่"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isResettingCache}
              onClick={() => void handleOpenSafeModeNoAutoPreview()}
              className="min-h-[44px] px-4"
            >
              เปิดแบบไม่โหลดพรีวิวอัตโนมัติ
            </Button>
          </div>
        )}
      </div>
    );
  }

  const incomingAudioBannerNode = incomingAudioAsset ? (
    <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-xs text-cyan-100">
        <AudioLines className="h-4 w-4 text-cyan-400 shrink-0" />
        <span>
          รับไฟล์เสียง:{" "}
          <strong className="text-white">{incomingAudioAsset.name}</strong>
        </span>
        <Badge variant="default" className="text-[10px]">
          {incomingAudioAsset.category.toUpperCase()}
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {selectedShot && (
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              handleUpdateShot(selectedShot.id, {
                voiceAssetId: incomingAudioAsset.id,
                voiceOffsetSec: 0,
                voiceVolume: 1,
              });
              clearIncomingAudioQuery();
            }}
          >
            <Mic className="h-3 w-3" />
            พากย์ช็อต #{selectedShotIndex + 1}
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 text-xs"
          onClick={() => {
            handleAddBgmTrack(incomingAudioAsset, { startTimeSec: 0 });
            clearIncomingAudioQuery();
          }}
        >
          <Music className="h-3 w-3" />
          เพิ่ม BGM / SFX
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={clearIncomingAudioQuery}
          aria-label="ปิดแถบแจ้งเตือนเสียง"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <>
      {/* Concise Thai Toast Notification after placing clips/audio */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-14 lg:top-13 left-1/2 -translate-x-1/2 z-50 pointer-events-none rounded-full border border-emerald-400/50 bg-[#0d1620]/95 backdrop-blur-md px-3.5 py-1.5 shadow-xl flex items-center gap-1.5 text-xs font-medium text-emerald-200"
        >
          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* Mobile-First CapCut-Style NLE Layout (< lg) — mounted ONLY on mobile */}
      {/* ================================================================= */}
      {isDesktopViewport === false && (
      <MobileEditorShell
        project={activeProject}
        allProjects={editorProjects ?? []}
        sortedShots={sortedShots}
        selectedShot={selectedShot}
        selectedShotId={selectedShotId}
        selectedShotIndex={selectedShotIndex}
        audioAssets={audioAssetList}
        audioAssetMap={audioAssetMap}
        mediaBlobMap={mediaBlobMap}
        currentTimeSec={currentTimeSec}
        isPlaying={isPlaying}
        audioMixer={audioMixer}
        onToggleMasterMute={handleToggleMasterMute}
        workspacePrefs={workspacePrefs}
        onSetUiMode={setUiMode}
        onUpdateWorkspacePrefs={updateWorkspacePrefs}
        onToggleToolTab={toggleToolTab}
        onResetWorkspacePrefs={resetWorkspacePrefs}
        canUndo={undoHistory.canUndo}
        canRedo={undoHistory.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onUpdateAutoDucking={handleUpdateAutoDucking}
        onApplyAiPlan={handleApplyAiPlan}
        onAddImageShot={handleAddImageShot}
        isImporting={isImporting}
        focusSignal={focusSignal}
        highlightedItemId={highlightedItemId}
        errorMessage={errorMessage}
        incomingAudioBanner={incomingAudioBannerNode}
        onTimeChange={handlePlayheadTimeChange}
        onPlayingChange={setIsPlaying}
        onSelectShot={setSelectedShotId}
        onSelectShotAndSeek={handleSelectShotAndSeek}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        onOpenSeamTransition={setActiveSeamIndex}
        onSwitchProject={(id) => {
          setIsPlaying(false);
          setActiveProjectId(id);
          setSelectedTrackId(null);
          setCurrentTimeSec(0);
        }}
        onCreateProject={() => void handleCreateProject()}
        onRenameProject={(name) => void patchProject({ name })}
        onToggleAspectRatio={(ratio) => void patchProject({ aspectRatio: ratio })}
        onUploadVideos={(
          files: FileList,
          insertMode?: "append" | "at-playhead"
        ) => void handleUploadVideos(files, insertMode)}
        onOpenLibraryPicker={() => setLibraryModalOpen(true)}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportDialogOpen(true);
        }}
        onUpdateShot={handleUpdateShot}
        onReorderShot={handleReorderShot}
        onDuplicateShot={handleDuplicateShot}
        onSplitShot={(id) => handleSplitShot(id)}
        onDeleteShot={handleDeleteShot}
        onAddBgmTrack={handleAddBgmTrack}
        onUpdateBgmTrack={handleUpdateBgmTrack}
        onDeleteBgmTrack={handleDeleteBgmTrack}
        onSwitchTrackCategory={handleSwitchTrackCategory}
        totalVideoDurationSec={totalTimelineDurationSec}
        previewResetKey={previewResetKey}
        onResetPreview={handleResetPreview}
        storageSummary={storageSummary}
        onRequestCleanupOrphans={() => setConfirmCleanupOrphans(true)}
        onBackupToDrive={handleBackupCurrentProjectToDrive}
        driveBackingUp={driveBackingUp}
        driveBackupStage={driveBackupStage}
        onReplayTour={() => setTourOpen(true)}
      />
      )}

      {/* ================================================================= */}
      {/* Full-Viewport Premiere Pro-Style Desktop Workspace (lg: and up)   */}
      {/* ================================================================= */}
      {isDesktopViewport !== false && (
      <div className="hidden lg:flex lg:flex-col h-screen w-screen overflow-hidden bg-[#080B11] text-slate-100">
        {/* Hidden quick upload input for Easy Mode & empty preview button */}
        <input
          ref={desktopQuickUploadRef}
          type="file"
          accept="video/mp4,video/webm,.mp4,.webm,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void handleUploadVideos(e.target.files);
            }
            e.target.value = "";
          }}
          className="hidden"
        />

        {/* Compact Top NLE Header Bar (h-11 — Midnight Ice Glass) */}
        <header className="h-11 px-3 border-b border-white/[0.08] bg-[#0D111A]/85 backdrop-blur-xl flex items-center justify-between gap-2 shrink-0">
          {/* Left: Menu Drawer Button + Editable Project Name + Undo/Redo + Auto-Save Pill */}
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              data-tour="more-menu"
              onClick={() => setDesktopMenuOpen(true)}
              className="h-7 px-2.5 rounded-md border border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Menu className="h-3.5 w-3.5 text-sky-300" />
              <span>เมนู ⋯</span>
            </button>

            <input
              type="text"
              aria-label="ชื่อโปรเจกต์ตัดต่อ"
              value={activeProject.name}
              onChange={(e) => void patchProject({ name: e.target.value })}
              className="h-7 w-40 xl:w-48 rounded-md border border-transparent hover:border-[#2a303c] focus:border-cyan-500 bg-[#161920] px-2 text-xs font-semibold text-white focus:outline-none"
            />

            <div className="flex items-center gap-0.5 pl-1 border-l border-[#242933]">
              <button
                type="button"
                disabled={!undoHistory.canUndo}
                onClick={handleUndo}
                aria-label="ย้อนกลับ (Ctrl+Z)"
                title="ย้อนกลับ (Ctrl+Z)"
                className="h-7 w-7 rounded-md hover:bg-[#1e232d] flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!undoHistory.canRedo}
                onClick={handleRedo}
                aria-label="ทำซ้ำ (Ctrl+Y)"
                title="ทำซ้ำ (Ctrl+Y)"
                className="h-7 w-7 rounded-md hover:bg-[#1e232d] flex items-center justify-center text-slate-300 disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={driveBackingUp}
              onClick={() => void handleBackupCurrentProjectToDrive()}
              title="สำรองโปรเจกต์ลง Google Drive ส่วนตัว"
              className="h-7 px-2.5 rounded-md border border-blue-500/35 bg-blue-950/35 hover:bg-blue-900/45 text-xs font-medium text-blue-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
            >
              {driveBackingUp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5 text-cyan-400" />
              )}
              <span className="max-w-[140px] truncate">
                {driveBackingUp
                  ? driveBackupStage || "กำลังสำรอง..."
                  : "สำรองลง Drive"}
              </span>
            </button>

            <span
              className="hidden xl:inline-flex items-center gap-1 rounded-full border border-[#242933] bg-[#161920] px-2 py-0.5 text-[10px] text-slate-400 shrink-0"
            >
              {saveState === "saving" ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span>บันทึกแล้ว</span>
                </>
              )}
            </span>
          </div>

          {/* Center: Aspect Ratio Switch + Workspace View Toggle + Quick Add Clip (Easy Mode) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-md border border-[#2a303c] bg-[#0f1115] p-0.5">
              {(["16:9", "9:16"] as EditorAspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => void patchProject({ aspectRatio: ratio })}
                  className={cn(
                    "h-6 px-2 rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer",
                    activeProject.aspectRatio === ratio
                      ? "bg-cyan-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-md border border-[#2a303c] bg-[#0f1115] p-0.5">
              <button
                type="button"
                onClick={() => setEditorMode("timeline")}
                className={cn(
                  "h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer",
                  editorMode === "timeline"
                    ? "bg-cyan-600/25 text-cyan-200 border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                )}
              >
                <SlidersHorizontal className="h-3 w-3" />
                ไทม์ไลน์
              </button>
              <button
                type="button"
                onClick={() => setEditorMode("storyboard")}
                className={cn(
                  "h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer",
                  editorMode === "storyboard"
                    ? "bg-cyan-600/25 text-cyan-200 border border-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                )}
              >
                <LayoutGrid className="h-3 w-3" />
                การ์ดช็อต
              </button>
            </div>

            {!workspacePrefs.showMediaBin && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px] bg-[#1a1e27] hover:bg-[#232936] border border-[#2a303c]"
                onClick={() => desktopQuickUploadRef.current?.click()}
              >
                <Plus className="h-3.5 w-3.5 text-cyan-400" />
                เพิ่มคลิป
              </Button>
            )}
          </div>

          {/* Right: PWA Install + ปรับหน้าจอ + ส่งออก MP4 */}
          <div className="flex items-center gap-1.5 shrink-0">
            {pwaInstall.canInstall && (
              <button
                type="button"
                onClick={() => void pwaInstall.promptInstall()}
                className="h-7 px-2.5 rounded-md border border-emerald-500/45 bg-emerald-600/20 hover:bg-emerald-600/35 text-[11px] font-medium text-emerald-200 flex items-center gap-1 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                ติดตั้งแอป
              </button>
            )}

            <button
              type="button"
              onClick={() => setShortcutsModalOpen(true)}
              aria-label="คีย์ลัด (?)"
              title="คีย์ลัดห้องตัดต่อ (?)"
              className="h-7 w-7 rounded-md border border-[#2a303c] bg-[#1a1e27] hover:bg-[#232936] text-slate-300 hover:text-cyan-300 flex items-center justify-center cursor-pointer shrink-0"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>

            <LayoutCustomizerPopover
              prefs={workspacePrefs}
              onSetUiMode={(m) => {
                setUiMode(m);
                if (m === "easy") setEasyInspectorOpen(false);
              }}
              onUpdatePrefs={updateWorkspacePrefs}
              onToggleToolTab={toggleToolTab}
              onResetPrefs={() => {
                resetWorkspacePrefs();
                setEasyInspectorOpen(false);
              }}
            />

            <Button
              type="button"
              size="sm"
              data-tour="export-btn"
              className="h-7 px-3 text-xs font-semibold bg-sky-300/20 hover:bg-sky-300/30 border border-sky-300/45 text-sky-100"
              disabled={sortedShots.length === 0}
              onClick={() => {
                setIsPlaying(false);
                setExportDialogOpen(true);
              }}
            >
              <Download className="h-3.5 w-3.5" />
              ส่งออก MP4
            </Button>

            <AccountMenu compact />
          </div>
        </header>

        {/* Non-Blocking Animated 2-Slot Task Queue Bar */}
        <TaskQueueBar />

        {/* Optional compact notification strip (incoming audio or upload error) */}
        {(incomingAudioBannerNode || errorMessage) && (
          <div className="px-3 py-1.5 border-b border-[#242933] bg-[#12151b] space-y-1 shrink-0">
            {incomingAudioBannerNode}
            {errorMessage && (
              <div className="flex items-center justify-between text-xs text-rose-300">
                <span>{errorMessage}</span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Upper Workspace: Customizable 1–3 Panels with internal scroll only */}
        <div
          className={cn(
            "min-h-0 flex border-b border-[#242933] overflow-hidden",
            workspacePrefs.timelineDensity === "compact" ? "h-[60%]" : "h-[54%]"
          )}
        >
          {/* Left Panel (~23%): Media Bin & Tools */}
          {workspacePrefs.showMediaBin && (
            <div className="w-[23%] min-w-[240px] max-w-[340px] h-full border-r border-[#242933] overflow-hidden">
              <MediaBinPanel
                shots={sortedShots}
                aspectRatio={activeProject.aspectRatio}
                selectedShot={selectedShot}
                selectedShotId={selectedShotId}
                audioAssets={audioAssetList}
                currentTimeSec={currentTimeSec}
                isImporting={isImporting}
                showAiTab={workspacePrefs.enabledToolTabs.aiAssist}
                onUploadVideos={(
          files: FileList,
          insertMode?: "append" | "at-playhead"
        ) => void handleUploadVideos(files, insertMode)}
                onOpenLibraryPicker={() => setLibraryModalOpen(true)}
                onSelectShotAndSeek={handleSelectShotAndSeek}
                onDuplicateShot={handleDuplicateShot}
                onUpdateShot={handleUpdateShot}
                onAddBgmTrack={handleAddBgmTrack}
                onApplyAiPlan={handleApplyAiPlan}
                onAddImageShot={handleAddImageShot}
              />
            </div>
          )}

          {/* Center Panel: Preview Monitor */}
          <div className="flex-1 min-w-0 h-full overflow-hidden">
            <PreviewPlayer
              key={previewResetKey}
              project={activeProject}
              audioAssetMap={audioAssetMap}
              mediaBlobMap={mediaBlobMap}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              audioMixer={audioMixer}
              onToggleMasterMute={handleToggleMasterMute}
              hideVideoTrack={hideVideoTrack}
              hideTextTrack={hideTextTrack}
              premiereDesktop
              previewSpeedMultiplier={previewSpeedMultiplier}
              onTimeChange={handlePlayheadTimeChange}
              onPlayingChange={setIsPlaying}
              onSelectShot={setSelectedShotId}
              onAudioLevelsChange={handleAudioLevelsChange}
              onQuickAddClip={() => desktopQuickUploadRef.current?.click()}
            />
          </div>

          {/* Right Panel (~26%): Precision Tabbed Inspector */}
          {(workspacePrefs.showInspector || easyInspectorOpen) && (
            <div className="w-[26%] min-w-[280px] max-w-[380px] h-full border-l border-[#242933] overflow-hidden">
              <ShotInspector
                selectedShot={selectedShot}
                shotIndex={selectedShotIndex}
                audioAssets={audioAssetList}
                bgmTracks={activeProject.bgmTracks}
                currentTimeSec={currentTimeSec}
                totalVideoDurationSec={totalTimelineDurationSec}
                hasSpeedAdjustedShots={sortedShots.some(
                  (s) => Math.abs(getShotSpeed(s) - 1) >= 0.01
                )}
                premiereDesktop
                requestedTab={requestedInspectorTab}
                enabledToolTabs={workspacePrefs.enabledToolTabs}
                autoDucking={Boolean(activeProject.autoDucking)}
                duckingLevel={activeProject.duckingLevel ?? 0.25}
                onUpdateAutoDucking={handleUpdateAutoDucking}
                onCloseInspector={
                  !workspacePrefs.showInspector
                    ? () => setEasyInspectorOpen(false)
                    : undefined
                }
                onUpdateShot={handleUpdateShot}
                onSplitShot={(id) => handleSplitShot(id)}
                onAddBgmTrack={handleAddBgmTrack}
                onUpdateBgmTrack={handleUpdateBgmTrack}
                onDeleteBgmTrack={handleDeleteBgmTrack}
                onSwitchTrackCategory={handleSwitchTrackCategory}
                onShowToast={showEditorToast}
              />
            </div>
          )}
        </div>

        {/* Lower Workspace: Pro Multi-Track Timeline OR Storyboard */}
        <div data-tour="timeline-v1" className="flex-1 min-h-0 overflow-hidden">
          {editorMode === "timeline" ? (
            <TimelinePanel
              project={activeProject}
              selectedShotId={selectedShotId}
              selectedTrackId={selectedTrackId}
              audioAssetMap={audioAssetMap}
              mediaBlobMap={mediaBlobMap}
              currentTimeSec={currentTimeSec}
              isPlaying={isPlaying}
              audioMixer={audioMixer}
              hideVideoTrack={hideVideoTrack}
              hideTextTrack={hideTextTrack}
              vuLeft={vuLevels.left}
              vuRight={vuLevels.right}
              showVuMeter={workspacePrefs.showVuMeter}
              density={workspacePrefs.timelineDensity}
              showEditShotButton={!workspacePrefs.showInspector}
              focusedTrack={focusedTrack}
              activeTool={timelineTool}
              zoomCommand={zoomCommand}
              focusSignal={focusSignal}
              highlightedItemId={highlightedItemId}
              onFocusTrack={setFocusedTrack}
              onActiveToolChange={setTimelineTool}
              onOpenShotInspector={() => setEasyInspectorOpen(true)}
              onSeek={handlePlayheadTimeChange}
              onSelectShot={setSelectedShotId}
              onSelectShotAndSeek={handleSelectShotAndSeek}
              onSelectTrack={setSelectedTrackId}
              onUpdateShot={handleUpdateShot}
              onSplitAtPlayhead={handleSplitAtPlayhead}
              onOpenSeamTransition={setActiveSeamIndex}
              onDuplicateSelectedShot={() => {
                if (selectedShotId) handleDuplicateShot(selectedShotId);
              }}
              onDeleteSelectedItem={handleDeleteSelectedItem}
              onAddMusicQuick={() => {
                if (!workspacePrefs.showInspector) setEasyInspectorOpen(true);
                setRequestedInspectorTab("audio");
                window.setTimeout(() => setRequestedInspectorTab(null), 50);
              }}
              onToggleTrackMute={handleToggleTrackMute}
              onToggleTrackSolo={handleToggleTrackSolo}
              onToggleVideoTrackVisibility={() =>
                setHideVideoTrack((prev) => !prev)
              }
              onToggleTextTrackVisibility={() =>
                setHideTextTrack((prev) => !prev)
              }
            />
          ) : (
            <div className="h-full overflow-y-auto p-3.5 bg-[#12151b]">
              <StoryboardBoard
                shots={sortedShots}
                selectedShotId={selectedShotId}
                audioAssetMap={audioAssetMap}
                isImporting={isImporting}
                onSelectShot={handleSelectShotAndSeek}
                onUploadVideos={(
          files: FileList,
          insertMode?: "append" | "at-playhead"
        ) => void handleUploadVideos(files, insertMode)}
                onOpenLibraryPicker={() => setLibraryModalOpen(true)}
                onReorderShot={handleReorderShot}
                onDuplicateShot={handleDuplicateShot}
                onSplitShot={(id) => handleSplitShot(id)}
                onDeleteShot={handleDeleteShot}
              />
            </div>
          )}
        </div>

        {/* Desktop Slide-Over Navigation & Project Drawer */}
        {desktopMenuOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex"
            onClick={() => setDesktopMenuOpen(false)}
          >
            <div
              className="w-72 h-full bg-[#12151b] border-r border-[#242933] p-4 flex flex-col gap-4 overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#242933] pb-3">
                <div>
                  <div className="text-sm font-bold text-white">
                    {t.brand.name}
                  </div>
                  <div className="text-[11px] text-cyan-400">
                    {t.brand.owner} · {t.brand.edition}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setDesktopMenuOpen(false)}
                  aria-label="ปิดเมนู"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Project Manager */}
              <div className="space-y-2 border-b border-[#242933] pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">
                    จัดการโปรเจกต์ตัดต่อ
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        void handleCreateProject();
                        setDesktopMenuOpen(false);
                      }}
                    >
                      <Plus className="h-3 w-3" />
                      สร้างใหม่
                    </Button>
                    {editorProjects && editorProjects.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-slate-400 hover:text-rose-400"
                        onClick={() => {
                          void handleDeleteCurrentProject();
                          setDesktopMenuOpen(false);
                        }}
                        aria-label="ลบโปรเจกต์ปัจจุบัน"
                        title="ลบโปรเจกต์ปัจจุบัน"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  โปรเจกต์เก็บในเครื่องนี้เป็นหลัก · สามารถสำรองและดึงข้ามเครื่องฟรีผ่าน Google Drive ส่วนตัวของคุณ
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={driveBackingUp}
                  onClick={() => {
                    setDesktopMenuOpen(false);
                    void handleBackupCurrentProjectToDrive();
                  }}
                  className="w-full h-8 text-xs border border-blue-500/35 bg-blue-950/30 hover:bg-blue-900/40 text-blue-200"
                >
                  <CloudUpload className="h-3.5 w-3.5 text-cyan-400" />
                  {driveBackingUp
                    ? driveBackupStage || "กำลังสำรองลง Drive..."
                    : "สำรองลง Drive (Google Drive ส่วนตัว)"}
                </Button>

                <select
                  aria-label="สลับโปรเจกต์ตัดต่อ"
                  value={activeProject.id}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setActiveProjectId(e.target.value);
                    setSelectedTrackId(null);
                    setCurrentTimeSec(0);
                    setDesktopMenuOpen(false);
                  }}
                  className="w-full h-8 rounded-md border border-[#2a303c] bg-[#0f1115] px-2 text-xs text-slate-200"
                >
                  {(editorProjects ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.shots.length} ช็อต)
                    </option>
                  ))}
                </select>

                {/* Storage Guard + Preview Recovery */}
                <div className="pt-2 space-y-1.5 border-t border-[#242933]">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <HardDrive className="h-3 w-3 text-cyan-400" />
                      {storageSummary?.labelThai ?? "กำลังตรวจพื้นที่..."}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => {
                        setDesktopMenuOpen(false);
                        setConfirmCleanupOrphans(true);
                      }}
                    >
                      <Trash2 className="h-3 w-3 text-amber-400" />
                      ล้างไฟล์ไม่ใช้
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => {
                        setDesktopMenuOpen(false);
                        handleResetPreview();
                      }}
                    >
                      <RefreshCw className="h-3 w-3 text-sky-300" />
                      รีเซ็ตพรีวิว
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full h-7 text-[11px] border border-sky-300/30 bg-sky-300/10 hover:bg-sky-300/20 text-sky-200"
                    onClick={() => {
                      setDesktopMenuOpen(false);
                      setTourOpen(true);
                    }}
                  >
                    <HelpCircle className="h-3 w-3 text-sky-300" />
                    ดูวิธีใช้งาน (Spotlight Tour)
                  </Button>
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
                {visibleDesktopNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === "/editor";
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDesktopMenuOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-cyan-600/20 text-cyan-200 border border-cyan-500/35"
                          : "text-slate-300 hover:bg-[#1e232d]"
                      )}
                    >
                      <Icon className="h-4 w-4 text-cyan-400 shrink-0" />
                      <span>{t.nav[item.key]}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Shared Modals */}
      <ConfirmDialog
        open={confirmCleanupOrphans}
        title="ยืนยันล้างไฟล์ชั่วคราวที่ไม่ใช้งาน?"
        description="ระบบจะลบเฉพาะไฟล์เสียง/ไฟล์สื่อที่ไม่ได้ถูกใช้งานในโปรเจกต์ใดเลย โปรเจกต์ตัดต่อทั้งหมดของคุณจะยังคงอยู่ครบถ้วน"
        confirmLabel="ยืนยันล้างไฟล์ไม่ใช้"
        onConfirm={() => void handleCleanupOrphanFiles()}
        onCancel={() => setConfirmCleanupOrphans(false)}
      />

      <LibraryPickerModal
        open={libraryModalOpen}
        onClose={() => setLibraryModalOpen(false)}
        onImport={handleImportFromLibrary}
      />

      <ExportDialog
        open={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
        project={activeProject}
        audioAssets={audioAssetList}
        mediaBlobMap={mediaBlobMap}
        audioMixer={audioMixer}
      />

      <ShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />

      <TransitionPickerSheet
        open={activeSeamIndex !== null}
        seamIndex={activeSeamIndex}
        sortedShots={sortedShots}
        onClose={() => setActiveSeamIndex(null)}
        onUpdateSeam={handleUpdateSeamTransition}
        onApplyAllSeams={handleApplyTransitionToAllSeams}
        onPreviewSeam={handlePreviewSeam}
      />

      <SpotlightTour open={tourOpen} onClose={() => setTourOpen(false)} />
      <MicroHintPill hint={activeMicroHint} onDismiss={handleDismissMicroHint} />

      {driveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-md rounded-2xl border border-cyan-500/40 bg-[#0B1222]/95 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-cyan-100 shadow-2xl text-center"
        >
          {driveToast}
        </div>
      )}
    </>
  );
}
