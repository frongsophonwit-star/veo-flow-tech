"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Film,
  ImagePlus,
  KeyRound,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Video,
  Volume2,
  Wand2,
  XCircle,
} from "lucide-react";
import { createSafeId } from "@/lib/utils/id";
import {
  attachImageAssetToScene,
  createGenerationRecord,
  db,
  ensureInitialProjectAndScene,
  ensureProjectHasScene,
  removeImageFromScene,
  updateGenerationRecord,
  updateScene,
} from "@/lib/db/database";
import {
  ASPECT_RATIO_OPTIONS,
  DURATION_OPTIONS,
  RESOLUTION_OPTIONS,
  STYLE_PRESETS,
} from "@/config/studio-config";
import {
  CAMERA_MOVEMENT_OPTIONS,
  DEFAULT_MOTION_LAB_SETTINGS,
} from "@/config/motion-config";
import {
  ACTIVE_VIDEO_MODEL_KEY,
  estimateGenerationCostUsd,
  VIDEO_MODEL_REGISTRY,
} from "@/config/provider-registry";
import {
  buildByokHeaders,
  BYOK_CHANGED_EVENT,
  getByokKeys,
} from "@/lib/ai/byok-storage";
import { useAuth } from "@/components/auth/auth-provider";
import {
  clearStudioDraftPrompt,
  loadStudioDraft,
  sanitizeStudioPromptText,
  saveStudioDraft,
  type StudioDraftPayload,
} from "@/lib/studio/draft-storage";
import { getCurrentIdToken } from "@/lib/firebase/client";
import { logAndFormatError } from "@/lib/errors/studio-error";
import type {
  AspectRatio,
  DurationOption,
  GenerationRecord,
  GenerationStatus,
  StudioMode,
  VisualStylePreset,
} from "@/types/studio";
import type { CameraMovementType } from "@/types/motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ImageUploadPanel } from "./image-upload-panel";
import { CostConfirmationDialog } from "./cost-confirmation-dialog";

const ACTIVE_PROJECT_KEY = "veo_flow_active_project_id";
const ACTIVE_SCENE_KEY = "veo_flow_active_scene_id";

type StudioSheet = null | "camera" | "model" | "advanced";
type PromptTab = "primary" | "enhanced";

const BYOK_REQUIRED_MESSAGE_TH =
  "กรุณาเชื่อมต่อ API Key ส่วนตัว (BYOK) เพื่อใช้งานฟีเจอร์ AI";

const STATUS_LABELS_TH: Record<
  GenerationStatus,
  {
    label: string;
    variant: "default" | "secondary" | "success" | "warning" | "destructive";
  }
> = {
  waiting: { label: "รอส่งคำสั่ง", variant: "secondary" },
  queued: { label: "อยู่ในคิว AI", variant: "warning" },
  processing: { label: "กำลังสร้างวิดีโอ...", variant: "default" },
  completed: { label: "สร้างเสร็จสมบูรณ์", variant: "success" },
  failed: { label: "สร้างไม่สำเร็จ", variant: "destructive" },
  cancelled: { label: "ยกเลิกแล้ว", variant: "secondary" },
};

interface ProviderStatusPayload {
  providers: {
    fal: { configured: boolean; statusTh: string };
    gemini: { configured: boolean; statusTh: string; model: string };
  };
}

export function StudioView() {
  const { openByokModal } = useAuth();
  const projects = useLiveQuery(
    () =>
      typeof window === "undefined"
        ? []
        : db.projects.orderBy("updatedAt").reverse().toArray(),
    []
  );

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>("");
  const [selectedSceneId, setSelectedSceneId] = React.useState<string>("");
  const [activeSheet, setActiveSheet] = React.useState<StudioSheet>(null);
  const [promptTab, setPromptTab] = React.useState<PromptTab>("primary");

  // Local draft state for instant typing + localStorage auto-save
  const [draftPrompt, setDraftPrompt] = React.useState("");
  const [draftLoaded, setDraftLoaded] = React.useState(false);
  const [draftSavedLabel, setDraftSavedLabel] = React.useState(false);
  const hadSavedDraftOnMountRef = React.useRef(false);
  const didHydrateFromSceneRef = React.useRef(false);

  const [providerStatus, setProviderStatus] =
    React.useState<ProviderStatusPayload | null>(null);
  const [hasByokFal, setHasByokFal] = React.useState(false);
  const [hasByokGemini, setHasByokGemini] = React.useState(false);

  const [enhancing, setEnhancing] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [submittingJob, setSubmittingJob] = React.useState(false);
  const [pollingJob, setPollingJob] = React.useState(false);

  // Friendly fallback card (instead of raw red error banner)
  const [fallbackNotice, setFallbackNotice] = React.useState<string | null>(null);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const pendingNonceRef = React.useRef<string | null>(null);

  const showToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Hydrate session selection, BYOK status, and local draft ONCE on mount
  React.useEffect(() => {
    const savedProj = window.sessionStorage.getItem(ACTIVE_PROJECT_KEY) ?? "";
    const savedScene = window.sessionStorage.getItem(ACTIVE_SCENE_KEY) ?? "";
    if (savedProj) setSelectedProjectId(savedProj);
    if (savedScene) setSelectedSceneId(savedScene);

    const syncByok = () => {
      const keys = getByokKeys();
      setHasByokFal(Boolean(keys.falKey));
      setHasByokGemini(Boolean(keys.geminiKey));
    };
    syncByok();
    window.addEventListener(BYOK_CHANGED_EVENT, syncByok);

    const loaded = loadStudioDraft();
    hadSavedDraftOnMountRef.current = loaded.hasSavedDraft;
    if (loaded.hasSavedDraft) {
      setDraftPrompt(loaded.promptText);
      setDraftSavedLabel(loaded.promptText.length > 0);
    }
    setDraftLoaded(true);

    return () => {
      window.removeEventListener(BYOK_CHANGED_EVENT, syncByok);
    };
  }, []);

  // Check server-side API status
  React.useEffect(() => {
    let active = true;
    fetch("/api/ai/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ProviderStatusPayload | null) => {
        if (active && data) setProviderStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (!projects || projects.length > 0) return;
    ensureInitialProjectAndScene().then((created) => {
      if (created) {
        setSelectedProjectId(created.projectId);
        setSelectedSceneId(created.sceneId);
      }
    });
  }, [projects]);

  const activeProject = React.useMemo(() => {
    if (!projects || projects.length === 0) return null;
    return projects.find((p) => p.id === selectedProjectId) ?? projects[0];
  }, [projects, selectedProjectId]);

  const activeProjectId = activeProject?.id ?? "";

  const scenes = useLiveQuery(
    async () => {
      if (typeof window === "undefined" || !activeProjectId) return undefined;
      return db.scenes
        .where("projectId")
        .equals(activeProjectId)
        .sortBy("orderIndex");
    },
    [activeProjectId]
  );

  React.useEffect(() => {
    if (!activeProjectId || scenes === undefined || scenes.length > 0) return;
    ensureProjectHasScene(activeProjectId).then((created) => {
      if (created) setSelectedSceneId(created.id);
    });
  }, [activeProjectId, scenes]);

  const activeScene = React.useMemo(() => {
    if (!scenes || scenes.length === 0) return null;
    return scenes.find((s) => s.id === selectedSceneId) ?? scenes[0];
  }, [scenes, selectedSceneId]);

  // Hydrate from active scene at most ONCE if no localStorage draft existed on mount.
  // Never depends on draftPrompt so deleting down to "" never re-injects old text.
  React.useEffect(() => {
    if (
      !draftLoaded ||
      !activeScene ||
      hadSavedDraftOnMountRef.current ||
      didHydrateFromSceneRef.current
    ) {
      return;
    }
    didHydrateFromSceneRef.current = true;
    const scenePrimary =
      sanitizeStudioPromptText(activeScene.promptTh) ||
      sanitizeStudioPromptText(activeScene.promptEn);
    if (scenePrimary) {
      setDraftPrompt(scenePrimary);
    }
  }, [draftLoaded, activeScene]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (activeProjectId) {
      window.sessionStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    }
    if (activeScene && activeScene.projectId === activeProjectId) {
      window.sessionStorage.setItem(ACTIVE_SCENE_KEY, activeScene.id);
    }
  }, [activeProjectId, activeScene]);

  const sceneImageAsset = useLiveQuery(
    () =>
      typeof window === "undefined" || !activeScene?.imageAssetId
        ? undefined
        : db.media_assets.get(activeScene.imageAssetId),
    [activeScene?.imageAssetId]
  );

  const sceneGenerations = useLiveQuery(
    async () => {
      if (typeof window === "undefined" || !activeScene?.id) return [];
      const list = await db.generations
        .where("sceneId")
        .equals(activeScene.id)
        .toArray();
      return list.sort((a, b) => b.createdAt - a.createdAt);
    },
    [activeScene?.id]
  );

  const latestGeneration: GenerationRecord | null =
    sceneGenerations && sceneGenerations.length > 0 ? sceneGenerations[0] : null;

  const imagePreviewUrl = React.useMemo(() => {
    if (!sceneImageAsset?.blob) return null;
    return URL.createObjectURL(sceneImageAsset.blob);
  }, [sceneImageAsset]);

  React.useEffect(() => {
    if (!imagePreviewUrl) return;
    return () => URL.revokeObjectURL(imagePreviewUrl);
  }, [imagePreviewUrl]);

  const patchActiveScene = React.useCallback(
    (patch: Parameters<typeof updateScene>[1]) => {
      if (!activeScene) return;
      void updateScene(activeScene.id, patch);
    },
    [activeScene]
  );

  const activeModel = VIDEO_MODEL_REGISTRY[ACTIVE_VIDEO_MODEL_KEY];
  const mode: StudioMode = activeScene?.mode ?? "text-to-video";
  const duration: DurationOption = activeScene?.durationSeconds ?? 10;
  const aspectRatio: AspectRatio =
    activeScene?.aspectRatio === "9:16" || activeScene?.aspectRatio === "1:1"
      ? activeScene.aspectRatio
      : "16:9";
  const resolution: "480P" | "768P" | "1080P" =
    activeScene?.resolution === "480P" || activeScene?.resolution === "1080P"
      ? activeScene.resolution
      : "768P";
  const generateAudio: boolean = activeScene?.generateAudio ?? false;
  const stylePreset: VisualStylePreset = activeScene?.stylePreset ?? "cinematic";
  const cameraMovement: CameraMovementType =
    activeScene?.motionSettings?.camera.movement ?? "static";
  const enhancedPromptEn = activeScene?.enhancedPromptEn ?? "";
  const negativePromptEn = activeScene?.negativePromptEn ?? "";

  const currentCameraOption =
    CAMERA_MOVEMENT_OPTIONS.find((opt) => opt.id === cameraMovement) ??
    CAMERA_MOVEMENT_OPTIONS[0];
  const currentStyleOption =
    STYLE_PRESETS.find((opt) => opt.id === stylePreset) ?? STYLE_PRESETS[0];

  const effectivePromptForRun = (
    enhancedPromptEn.trim() ||
    draftPrompt.trim() ||
    activeScene?.promptEn?.trim() ||
    activeScene?.promptTh?.trim() ||
    ""
  ).trim();

  const estimatedCostUsd = estimateGenerationCostUsd({
    modelKey: ACTIVE_VIDEO_MODEL_KEY,
    resolution,
    durationSeconds: duration,
  });

  const falConnected =
    (providerStatus?.providers.fal.configured ?? false) || hasByokFal;
  const geminiConnected =
    (providerStatus?.providers.gemini.configured ?? false) || hasByokGemini;

  // Auto-save draft to localStorage whenever core studio fields change
  React.useEffect(() => {
    if (!draftLoaded) return;
    const timer = window.setTimeout(() => {
      const payload: StudioDraftPayload = {
        promptText: draftPrompt,
        enhancedPromptEn,
        negativePromptEn,
        mode,
        aspectRatio,
        durationSeconds: duration,
        resolution,
        stylePreset,
        cameraMovement,
        generateAudio,
        updatedAt: Date.now(),
      };
      saveStudioDraft(payload);
      setDraftSavedLabel(draftPrompt.length > 0);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    draftLoaded,
    draftPrompt,
    enhancedPromptEn,
    negativePromptEn,
    mode,
    aspectRatio,
    duration,
    resolution,
    stylePreset,
    cameraMovement,
    generateAudio,
  ]);

  const handlePrimaryPromptChange = (value: string) => {
    setDraftPrompt(value);
    setFallbackNotice(null);
    if (value === "") {
      clearStudioDraftPrompt();
      patchActiveScene({ promptTh: "", promptEn: "" });
      return;
    }
    const hasThai = /[\u0E00-\u0E7F]/.test(value);
    patchActiveScene(
      hasThai ? { promptTh: value, promptEn: value } : { promptEn: value, promptTh: value }
    );
  };

  const handleClearPrompt = () => {
    if (promptTab === "primary") {
      setDraftPrompt("");
      clearStudioDraftPrompt();
      patchActiveScene({ promptTh: "", promptEn: "" });
      setDraftSavedLabel(false);
    } else {
      patchActiveScene({ enhancedPromptEn: "" });
    }
    setFallbackNotice(null);
    showToast("ล้างข้อความพรอมต์แล้ว");
  };

  const handleSelectCameraMovement = (movement: CameraMovementType) => {
    const base = activeScene?.motionSettings ?? DEFAULT_MOTION_LAB_SETTINGS;
    patchActiveScene({
      motionSettings: {
        ...base,
        camera: { ...base.camera, movement },
      },
    });
  };

  const handleCopyCurrentPrompt = async () => {
    const text = effectivePromptForRun || draftPrompt.trim();
    if (!text) {
      showToast("ยังไม่มีข้อความพรอมต์ให้คัดลอก");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("คัดลอกพรอมต์แล้ว");
    } catch {
      showToast("ไม่สามารถคัดลอกได้ กรุณาคัดลอกด้วยตนเอง");
    }
  };

  const handleEnhancePrompt = async () => {
    const source = draftPrompt.trim();
    if (!source) {
      showToast("กรุณาพิมพ์คำอธิบายฉากก่อนปรับปรุงด้วย AI");
      return;
    }
    setFallbackNotice(null);
    setEnhancing(true);
    try {
      const idToken = await getCurrentIdToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...buildByokHeaders(),
      };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const res = await fetch("/api/ai/enhance-prompt", {
        method: "POST",
        headers,
        body: JSON.stringify({
          originalThaiPrompt: source,
          originalEnglishPrompt: source,
          negativePrompt: negativePromptEn,
          visualStyle: stylePreset,
          cameraGuidance: currentCameraOption.descriptionEn,
        }),
      });

      const data = (await res.json()) as {
        enhancedEnglishPrompt?: string;
        suggestedNegativePrompt?: string;
        errorTh?: string;
      };

      if (!res.ok || !data.enhancedEnglishPrompt) {
        if (res.status === 503 || res.status === 402 || res.status === 403) {
          setFallbackNotice(BYOK_REQUIRED_MESSAGE_TH);
          showToast(BYOK_REQUIRED_MESSAGE_TH);
        } else {
          setFallbackNotice(
            data.errorTh ||
              "ระบบ AI ปรับพรอมต์ยังไม่พร้อมใช้งานในขณะนี้ คุณสามารถเชื่อมต่อคีย์ BYOK หรือคัดลอกพรอมต์ไปใช้ต่อได้"
          );
        }
        return;
      }

      patchActiveScene({
        enhancedPromptEn: data.enhancedEnglishPrompt,
        ...(data.suggestedNegativePrompt && !negativePromptEn.trim()
          ? { negativePromptEn: data.suggestedNegativePrompt }
          : {}),
      });
      setPromptTab("enhanced");
      showToast("ปรับปรุงพรอมต์ด้วย AI เรียบร้อยแล้ว");
    } catch {
      setFallbackNotice(
        "ยังไม่สามารถเชื่อมต่อ AI ปรับพรอมต์ได้ในขณะนี้ คุณสามารถตั้งค่าคีย์ BYOK หรือคัดลอกพรอมต์ไปใช้ต่อได้"
      );
    } finally {
      setEnhancing(false);
    }
  };

  const checkExistingGenerationStatus = React.useCallback(
    async (gen: GenerationRecord) => {
      if (!gen.requestId || pollingJob) return;
      setPollingJob(true);
      setFallbackNotice(null);
      try {
        const res = await fetch("/api/generations/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestId: gen.requestId,
            modelKey: ACTIVE_VIDEO_MODEL_KEY,
            mode: gen.mode,
          }),
        });
        const data = (await res.json()) as {
          status?: GenerationStatus;
          videoUrl?: string;
          errorMessageTh?: string;
          errorTh?: string;
        };
        if (!res.ok) {
          setFallbackNotice(
            data.errorTh || "ไม่สามารถตรวจสอบสถานะงานได้ในขณะนี้"
          );
          return;
        }
        await updateGenerationRecord(gen.id, {
          status: data.status ?? gen.status,
          videoUrl: data.videoUrl ?? gen.videoUrl,
          errorMessageTh: data.errorMessageTh,
        });
      } catch (err) {
        const formatted = logAndFormatError(
          "StudioView.checkStatus",
          err,
          "เกิดข้อผิดพลาดระหว่างตรวจสอบสถานะงาน สามารถกดตรวจสอบอีกครั้งได้โดยไม่ถูกคิดเงินซ้ำ"
        );
        setFallbackNotice(formatted.userMessageTh);
      } finally {
        setPollingJob(false);
      }
    },
    [pollingJob]
  );

  React.useEffect(() => {
    if (
      !latestGeneration?.requestId ||
      (latestGeneration.status !== "queued" &&
        latestGeneration.status !== "processing" &&
        latestGeneration.status !== "waiting")
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void checkExistingGenerationStatus(latestGeneration);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [latestGeneration, checkExistingGenerationStatus]);

  const handleOpenConfirm = () => {
    setFallbackNotice(null);
    if (!effectivePromptForRun || effectivePromptForRun.length < 3) {
      showToast("กรุณาพิมพ์พรอมต์อธิบายฉากก่อนเริ่มสร้างวิดีโอ");
      return;
    }
    if (mode === "image-to-video" && !sceneImageAsset?.blob) {
      showToast("โหมดภาพเป็นวิดีโอต้องอัปโหลดภาพต้นฉบับก่อน");
      return;
    }
    if (!falConnected) {
      setFallbackNotice(BYOK_REQUIRED_MESSAGE_TH);
      showToast(BYOK_REQUIRED_MESSAGE_TH);
      return;
    }
    pendingNonceRef.current = createSafeId();
    setConfirmOpen(true);
  };

  const handleConfirmGenerate = async () => {
    if (!activeProject || !activeScene || submittingJob) return;
    setSubmittingJob(true);
    setFallbackNotice(null);

    try {
      let uploadedImageUrl: string | undefined;
      const idToken = await getCurrentIdToken();
      const byokHeaders = buildByokHeaders();

      if (mode === "image-to-video") {
        if (!sceneImageAsset?.blob) {
          showToast("ไม่พบไฟล์ภาพต้นฉบับของฉากนี้");
          setSubmittingJob(false);
          return;
        }
        const formData = new FormData();
        formData.append(
          "file",
          new File([sceneImageAsset.blob], sceneImageAsset.name, {
            type: sceneImageAsset.mimeType,
          })
        );
        const uploadHeaders: Record<string, string> = { ...byokHeaders };
        if (idToken) uploadHeaders.Authorization = `Bearer ${idToken}`;

        const uploadRes = await fetch("/api/uploads/images", {
          method: "POST",
          headers: uploadHeaders,
          body: formData,
        });
        const uploadData = (await uploadRes.json()) as {
          imageUrl?: string;
          errorTh?: string;
        };
        if (!uploadRes.ok || !uploadData.imageUrl) {
          if (
            uploadRes.status === 503 ||
            uploadRes.status === 402 ||
            uploadRes.status === 403
          ) {
            setFallbackNotice(BYOK_REQUIRED_MESSAGE_TH);
            showToast(BYOK_REQUIRED_MESSAGE_TH);
          } else {
            setFallbackNotice(
              uploadData.errorTh ||
                "ยังไม่สามารถอัปโหลดภาพไปยังผู้ให้บริการ AI ได้ กรุณาตรวจสอบคีย์ BYOK ของคุณ"
            );
          }
          setSubmittingJob(false);
          setConfirmOpen(false);
          return;
        }
        uploadedImageUrl = uploadData.imageUrl;
      }

      const genHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        ...byokHeaders,
      };
      if (idToken) genHeaders.Authorization = `Bearer ${idToken}`;

      const genRes = await fetch("/api/generations", {
        method: "POST",
        headers: genHeaders,
        body: JSON.stringify({
          modelKey: ACTIVE_VIDEO_MODEL_KEY,
          mode,
          prompt: effectivePromptForRun,
          durationSeconds: duration,
          resolution,
          aspectRatio,
          generateAudio,
          imageUrl: uploadedImageUrl,
          confirmed: true,
          clientRequestNonce: pendingNonceRef.current ?? createSafeId(),
        }),
      });

      const genData = (await genRes.json()) as {
        requestId?: string;
        endpointId?: string;
        status?: GenerationStatus;
        estimatedCostUsd?: number;
        errorTh?: string;
      };

      if (!genRes.ok || !genData.requestId) {
        if (
          genRes.status === 503 ||
          genRes.status === 402 ||
          genRes.status === 403
        ) {
          setFallbackNotice(BYOK_REQUIRED_MESSAGE_TH);
          showToast(BYOK_REQUIRED_MESSAGE_TH);
        } else {
          setFallbackNotice(
            genData.errorTh ||
              "ระบบสร้างวิดีโอ AI ยังไม่พร้อมใช้งานสำหรับบัญชีนี้ คุณสามารถตั้งค่าคีย์ BYOK หรือคัดลอกพรอมต์ไปใช้ต่อได้"
          );
        }
        setSubmittingJob(false);
        setConfirmOpen(false);
        return;
      }

      await createGenerationRecord({
        projectId: activeProject.id,
        sceneId: activeScene.id,
        title: `${activeProject.name} — ${activeScene.title}`,
        providerId: "fal",
        modelId: ACTIVE_VIDEO_MODEL_KEY,
        modelName: activeModel.displayName,
        endpointId: genData.endpointId,
        requestId: genData.requestId,
        mode,
        promptTh: draftPrompt,
        promptEn: activeScene.promptEn ?? draftPrompt,
        enhancedPromptEn: effectivePromptForRun,
        negativePromptEn,
        style: stylePreset,
        aspectRatio,
        durationSeconds: duration,
        resolution,
        generateAudio,
        quality: "balanced",
        status: genData.status ?? "queued",
        estimatedCostUsd: genData.estimatedCostUsd ?? estimatedCostUsd,
        imageUrl: uploadedImageUrl,
      });

      setConfirmOpen(false);
      showToast("ส่งคำสั่งสร้างวิดีโอเข้าคิวแล้ว");
    } catch {
      setFallbackNotice(
        "ไม่สามารถเชื่อมต่อบริการสร้างวิดีโอได้ในขณะนี้ คุณสามารถตั้งค่าคีย์ BYOK หรือคัดลอกพรอมต์ไปใช้งานต่อได้"
      );
      setConfirmOpen(false);
    } finally {
      setSubmittingJob(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-6 max-w-5xl mx-auto">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white truncate">
              AI สร้างคลิป
            </h1>
            {draftSavedLabel && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-950/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300 shrink-0">
                <Check className="h-3 w-3" />
                บันทึกร่างในเครื่องแล้ว
              </span>
            )}
          </div>
        </div>

        {/* Compact Mode Switch */}
        <div
          role="tablist"
          aria-label="โหมดการสร้างวิดีโอ"
          className="inline-flex rounded-xl border border-slate-800 bg-slate-900/90 p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "text-to-video"}
            onClick={() => patchActiveScene({ mode: "text-to-video" })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === "text-to-video"
                ? "bg-blue-600 text-white"
                : "text-slate-400 hover:text-slate-100"
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            ข้อความ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "image-to-video"}
            onClick={() => patchActiveScene({ mode: "image-to-video" })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === "image-to-video"
                ? "bg-blue-600 text-white"
                : "text-slate-400 hover:text-slate-100"
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            ภาพนิ่ง
          </button>
        </div>
      </div>

      {/* Main Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
        {/* Left / Primary Mobile Column */}
        <div className="lg:col-span-7 space-y-3.5">
          {/* Image Upload (only in image-to-video mode) */}
          {mode === "image-to-video" && (
            <ImageUploadPanel
              asset={sceneImageAsset ?? null}
              previewUrl={imagePreviewUrl}
              disabled={!activeProject || !activeScene}
              onUploadFile={async (file, dims) => {
                if (!activeProject || !activeScene) return;
                await attachImageAssetToScene({
                  projectId: activeProject.id,
                  sceneId: activeScene.id,
                  file,
                  name: file.name,
                  mimeType: file.type,
                  sizeBytes: file.size,
                  width: dims?.width,
                  height: dims?.height,
                });
              }}
              onRemoveImage={async () => {
                if (!activeScene) return;
                await removeImageFromScene(activeScene.id);
              }}
            />
          )}

          {/* Single Primary Prompt Card */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-950/90 p-0.5 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setPromptTab("primary")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    promptTab === "primary"
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  พรอมต์หลัก
                </button>
                <button
                  type="button"
                  onClick={() => setPromptTab("enhanced")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    promptTab === "enhanced"
                      ? "bg-slate-800 text-cyan-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  พรอมต์ปรับแล้ว
                  {enhancedPromptEn.trim() && (
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={
                    promptTab === "primary"
                      ? !draftPrompt
                      : !enhancedPromptEn
                  }
                  onClick={handleClearPrompt}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/70 hover:bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-300 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ล้างข้อความ
                </button>
                <button
                  type="button"
                  disabled={enhancing || !draftPrompt.trim()}
                  onClick={() => void handleEnhancePrompt()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-950/30 hover:bg-cyan-900/40 px-2.5 py-1.5 text-xs font-medium text-cyan-200 disabled:opacity-45 transition-colors cursor-pointer"
                >
                  {enhancing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {enhancing ? "กำลังปรับ..." : "ปรับด้วย AI"}
                </button>
              </div>
            </div>

            {promptTab === "primary" ? (
              <textarea
                aria-label="พรอมต์สร้างวิดีโอ"
                rows={4}
                value={draftPrompt}
                onChange={(e) => handlePrimaryPromptChange(e.target.value)}
                placeholder="อธิบายฉากที่ต้องการสร้าง เช่น ชายหนุ่มเดินกลางสายฝนในกรุงเทพฯ ยามค่ำคืน แสงนีออนสะท้อนพื้นถนน กล้องเคลื่อนตามนุ่มนวล..."
                className="w-full select-text rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-sm text-slate-100 placeholder:text-slate-500 leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            ) : (
              <textarea
                aria-label="พรอมต์ภาษาอังกฤษที่ปรับปรุงแล้ว"
                rows={4}
                value={enhancedPromptEn}
                onChange={(e) =>
                  patchActiveScene({ enhancedPromptEn: e.target.value })
                }
                placeholder="ยังไม่มีพรอมต์ที่ปรับปรุงแล้ว — แตะ 'ปรับด้วย AI' หรือพิมพ์พรอมต์ภาษาอังกฤษเพิ่มเติมได้ที่นี่"
                className="w-full select-text rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3 text-xs sm:text-sm font-mono text-cyan-100 placeholder:text-slate-500 leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            )}
          </div>

          {/* Summary Chips / Cards Opening Bottom Sheets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setActiveSheet("camera")}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/75 hover:border-blue-500/40 px-3.5 py-3 text-left transition-colors cursor-pointer min-h-[52px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-8 w-8 rounded-lg bg-blue-600/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                  <Camera className="h-4 w-4 text-blue-400" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">
                    มุมกล้อง &amp; การเคลื่อนไหว
                  </p>
                  <p className="text-xs font-semibold text-white truncate">
                    {currentCameraOption.labelTh}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet("model")}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/75 hover:border-blue-500/40 px-3.5 py-3 text-left transition-colors cursor-pointer min-h-[52px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-8 w-8 rounded-lg bg-cyan-600/15 border border-cyan-500/25 flex items-center justify-center shrink-0">
                  <Video className="h-4 w-4 text-cyan-400" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">โมเดล &amp; สัดส่วน</p>
                  <p className="text-xs font-semibold text-white truncate">
                    {aspectRatio} · {duration} วิ · {resolution}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet("advanced")}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/75 hover:border-blue-500/40 px-3.5 py-3 text-left transition-colors cursor-pointer min-h-[52px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-8 w-8 rounded-lg bg-purple-600/15 border border-purple-500/25 flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="h-4 w-4 text-purple-300" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400">ตัวเลือกเสริม</p>
                  <p className="text-xs font-semibold text-white truncate">
                    {currentStyleOption.labelTh}
                    {negativePromptEn.trim() ? " · Negative" : ""}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
            </button>
          </div>

          {/* Friendly AI Fallback Card (never raw red server error banner) */}
          {fallbackNotice && (
            <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/95 p-3.5 space-y-2.5">
              <p className="text-xs text-slate-200 leading-relaxed">
                {fallbackNotice}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={openByokModal}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  ตั้งค่า BYOK ตอนนี้
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyCurrentPrompt()}
                >
                  <Copy className="h-3.5 w-3.5" />
                  คัดลอกพรอมต์ไปใช้ต่อ
                </Button>
              </div>
            </div>
          )}

          {/* Desktop Primary CTA */}
          <div className="hidden lg:block pt-1">
            <Button
              type="button"
              disabled={submittingJob}
              onClick={handleOpenConfirm}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold shadow-lg shadow-blue-950/50"
            >
              <Sparkles className="h-4 w-4" />
              {submittingJob ? "กำลังส่งคำสั่งสร้างวิดีโอ..." : "เริ่มสร้างวิดีโอ"}
            </Button>
          </div>
        </div>

        {/* Right Column: Compact Preview & Latest Result */}
        <div className="lg:col-span-5 space-y-3.5">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/65 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                ตัวอย่างวิดีโอ
              </span>
              <Badge variant="secondary" className="text-[10px]">
                {aspectRatio} · {duration} วิ
              </Badge>
            </div>

            {latestGeneration?.status === "completed" &&
            latestGeneration.videoUrl ? (
              <div className="aspect-video w-full rounded-xl border border-slate-800 bg-[#050811] overflow-hidden">
                <video
                  controls
                  playsInline
                  src={latestGeneration.videoUrl}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : imagePreviewUrl ? (
              <div className="aspect-video w-full rounded-xl border border-slate-800 bg-[#050811] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreviewUrl}
                  alt={sceneImageAsset?.name ?? "ภาพตัวอย่างของฉาก"}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 px-4 py-5 flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                  <Film className="h-4.5 w-4.5 text-slate-500" />
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  ยังไม่มีวิดีโอตัวอย่าง — พิมพ์พรอมต์แล้วแตะ &ldquo;เริ่มสร้างวิดีโอ&rdquo; ด้านล่าง
                </p>
              </div>
            )}

            {/* Latest Job Status */}
            {latestGeneration && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {latestGeneration.status === "completed" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : latestGeneration.status === "failed" ? (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    ) : (
                      <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                    )}
                    <span className="font-medium text-slate-200">
                      สถานะงานล่าสุด
                    </span>
                  </div>
                  <Badge
                    variant={STATUS_LABELS_TH[latestGeneration.status].variant}
                  >
                    {STATUS_LABELS_TH[latestGeneration.status].label}
                  </Badge>
                </div>

                {latestGeneration.errorMessageTh && (
                  <p className="text-xs text-slate-300">
                    {latestGeneration.errorMessageTh}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {latestGeneration.requestId &&
                    latestGeneration.status !== "completed" && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={pollingJob}
                        onClick={() =>
                          void checkExistingGenerationStatus(latestGeneration)
                        }
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${pollingJob ? "animate-spin" : ""}`}
                        />
                        อัปเดตสถานะ
                      </Button>
                    )}

                  {latestGeneration.status === "completed" &&
                    latestGeneration.videoUrl && (
                      <a
                        href={latestGeneration.videoUrl}
                        download={`${activeScene?.title ?? "veo-flow-video"}.mp4`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button type="button" size="sm">
                          <Download className="h-3.5 w-3.5" />
                          ดาวน์โหลด MP4
                        </Button>
                      </a>
                    )}
                </div>
              </div>
            )}

            {/* Quick Hint if AI not yet connected */}
            {!falConnected && !geminiConnected && !fallbackNotice && (
              <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">
                  ใส่คีย์ส่วนตัวเพื่อสร้างคลิปด้วยโควตาของคุณเอง
                </span>
                <Link
                  href="/settings"
                  className="text-cyan-400 hover:text-cyan-300 font-medium shrink-0"
                >
                  ตั้งค่า BYOK →
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Sticky Footer CTA (Thumb-Zone + Safe-Area above bottom nav) */}
      <div className="fixed bottom-[62px] inset-x-0 z-30 lg:hidden border-t border-slate-800/90 bg-[#070B14]/95 backdrop-blur-md px-4 pt-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={submittingJob}
          onClick={handleOpenConfirm}
          className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-blue-950/50 flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          {submittingJob ? "กำลังส่งคำสั่งสร้างวิดีโอ..." : "เริ่มสร้างวิดีโอ"}
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-32 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-xl flex items-center gap-1.5"
        >
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          {toastMessage}
        </div>
      )}

      {/* Sheet 1: Camera & Motion */}
      <BottomSheet
        open={activeSheet === "camera"}
        onClose={() => setActiveSheet(null)}
        title="มุมกล้อง & การเคลื่อนไหว"
        subtitle="เลือกรูปแบบการเคลื่อนไหวกล้องสำหรับฉากนี้"
      >
        <div className="grid grid-cols-2 gap-2">
          {CAMERA_MOVEMENT_OPTIONS.map((opt) => {
            const selected = cameraMovement === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectCameraMovement(opt.id)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                  selected
                    ? "border-blue-500 bg-blue-600/20 text-blue-100"
                    : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                }`}
              >
                {opt.labelTh}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <span className="text-slate-400">ต้องการปรับองศา แสง และสภาพแวดล้อมละเอียด?</span>
          <Link
            href="/motion"
            onClick={() => setActiveSheet(null)}
            className="text-blue-400 hover:text-blue-300 font-medium shrink-0"
          >
            เปิดหน้าควบคุมกล้อง →
          </Link>
        </div>
      </BottomSheet>

      {/* Sheet 2: Model, Aspect Ratio & Duration */}
      <BottomSheet
        open={activeSheet === "model"}
        onClose={() => setActiveSheet(null)}
        title="โมเดล & สัดส่วนวิดีโอ"
        subtitle={`${activeModel.displayName} · ประมาณการ $${estimatedCostUsd.toFixed(2)} USD`}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">โมเดล AI</label>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs text-slate-200 flex items-center justify-between">
              <span>{activeModel.displayName}</span>
              <Badge variant="secondary">{activeModel.providerName}</Badge>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              สัดส่วนภาพ
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ASPECT_RATIO_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    patchActiveScene({ aspectRatio: opt.value as AspectRatio })
                  }
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    aspectRatio === opt.value
                      ? "border-blue-500 bg-blue-600/20 text-blue-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-300"
                  }`}
                >
                  {opt.value}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">ความยาว</label>
            <div className="grid grid-cols-2 gap-2">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    patchActiveScene({
                      durationSeconds: opt.value as DurationOption,
                    })
                  }
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    duration === opt.value
                      ? "border-blue-500 bg-blue-600/20 text-blue-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-300"
                  }`}
                >
                  {opt.labelTh}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              ความละเอียด
            </label>
            <div className="grid grid-cols-3 gap-2">
              {RESOLUTION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    patchActiveScene({
                      resolution: opt.value as "480P" | "768P" | "1080P",
                    })
                  }
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    resolution === opt.value
                      ? "border-blue-500 bg-blue-600/20 text-blue-100"
                      : "border-slate-800 bg-slate-950/60 text-slate-300"
                  }`}
                >
                  {opt.value}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-blue-400 shrink-0" />
              <span className="text-xs font-medium text-slate-200">
                สร้างเสียงประกอบพร้อมวิดีโอ
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={generateAudio}
              onClick={() => patchActiveScene({ generateAudio: !generateAudio })}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors cursor-pointer ${
                generateAudio
                  ? "bg-blue-600 border-blue-500"
                  : "bg-slate-800 border-slate-700"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform ${
                  generateAudio ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Sheet 3: Advanced Options (Style, Negative Prompt, English Preview) */}
      <BottomSheet
        open={activeSheet === "advanced"}
        onClose={() => setActiveSheet(null)}
        title="ตัวเลือกเสริม"
        subtitle="สไตล์ภาพ, สิ่งที่ไม่ต้องการ และตัวอย่างพรอมต์ภาษาอังกฤษ"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">สไตล์ภาพ</label>
            <div className="flex flex-wrap gap-2">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => patchActiveScene({ stylePreset: preset.id })}
                  className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    stylePreset === preset.id
                      ? "border-blue-500 bg-blue-600/20 text-blue-200"
                      : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-100"
                  }`}
                >
                  {preset.labelTh}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="studio-negative-prompt"
              className="text-xs font-medium text-slate-300"
            >
              สิ่งที่ไม่ต้องการ (Negative Prompt)
            </label>
            <input
              id="studio-negative-prompt"
              type="text"
              value={negativePromptEn}
              onChange={(e) =>
                patchActiveScene({ negativePromptEn: e.target.value })
              }
              placeholder="เช่น blurry, distorted face, watermark, low quality"
              className="w-full h-10 rounded-xl border border-slate-700 bg-slate-950/90 px-3 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                ตัวอย่างพรอมต์ที่จะส่งให้ AI
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCurrentPrompt()}
                className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                คัดลอก
              </button>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs font-mono text-slate-300 leading-relaxed max-h-32 overflow-y-auto">
              {effectivePromptForRun || "ยังไม่มีพรอมต์ — กรุณาพิมพ์ในช่องพรอมต์หลัก"}
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* Mandatory Cost Confirmation Dialog */}
      <CostConfirmationDialog
        open={confirmOpen}
        submitting={submittingJob}
        details={{
          modelName: activeModel.displayName,
          mode,
          durationSeconds: duration,
          resolution,
          generateAudio,
          estimatedCostUsd,
          disclaimerTh: activeModel.pricingDisclaimerTh,
        }}
        onConfirm={() => void handleConfirmGenerate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
