"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { createSafeId } from "@/lib/utils/id";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  ImagePlus,
  Loader2,
  RefreshCw,
  Sparkles,
  Type,
  Volume2,
  XCircle,
} from "lucide-react";
import {
  attachImageAssetToScene,
  createGenerationRecord,
  createProject,
  createScene,
  db,
  deleteProjectCascade,
  deleteScene,
  duplicateScene,
  ensureInitialProjectAndScene,
  ensureProjectHasScene,
  removeImageFromScene,
  renameProject,
  updateGenerationRecord,
  updateScene,
} from "@/lib/db/database";
import {
  ASPECT_RATIO_OPTIONS,
  DURATION_OPTIONS,
  EMPTY_PROMPT_STRUCTURE,
  RESOLUTION_OPTIONS,
  STYLE_PRESETS,
} from "@/config/studio-config";
import {
  ACTIVE_VIDEO_MODEL_KEY,
  estimateGenerationCostUsd,
  VIDEO_MODEL_REGISTRY,
} from "@/config/provider-registry";
import { logAndFormatError } from "@/lib/errors/studio-error";
import type {
  AspectRatio,
  DurationOption,
  GenerationRecord,
  GenerationStatus,
  PromptStructure,
  StudioMode,
  VisualStylePreset,
} from "@/types/studio";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProjectSceneBar } from "./project-scene-bar";
import { ImageUploadPanel } from "./image-upload-panel";
import { PromptEditorPanel } from "./prompt-editor-panel";
import { CostConfirmationDialog } from "./cost-confirmation-dialog";

const ACTIVE_PROJECT_KEY = "veo_flow_active_project_id";
const ACTIVE_SCENE_KEY = "veo_flow_active_scene_id";

const STATUS_LABELS_TH: Record<
  GenerationStatus,
  { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive" }
> = {
  waiting: { label: "รอส่งคำสั่ง", variant: "secondary" },
  queued: { label: "อยู่ในคิว fal.ai", variant: "warning" },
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
  const projects = useLiveQuery(
    () => db.projects.orderBy("updatedAt").reverse().toArray(),
    []
  );

  const [selectedProjectId, setSelectedProjectId] = React.useState<string>(
    () =>
      typeof window !== "undefined"
        ? (window.sessionStorage.getItem(ACTIVE_PROJECT_KEY) ?? "")
        : ""
  );
  const [selectedSceneId, setSelectedSceneId] = React.useState<string>(() =>
    typeof window !== "undefined"
      ? (window.sessionStorage.getItem(ACTIVE_SCENE_KEY) ?? "")
      : ""
  );

  const [providerStatus, setProviderStatus] =
    React.useState<ProviderStatusPayload | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [submittingJob, setSubmittingJob] = React.useState(false);
  const [pollingJob, setPollingJob] = React.useState(false);
  const [studioError, setStudioError] = React.useState<string | null>(null);
  const pendingNonceRef = React.useRef<string | null>(null);

  // Check real server-side API configuration status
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
      if (!activeProjectId) return undefined;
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
      activeScene?.imageAssetId
        ? db.media_assets.get(activeScene.imageAssetId)
        : undefined,
    [activeScene?.imageAssetId]
  );

  const sceneGenerations = useLiveQuery(
    async () => {
      if (!activeScene?.id) return [];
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
  const structure: PromptStructure =
    activeScene?.structure ?? EMPTY_PROMPT_STRUCTURE;

  const effectivePromptEn = (
    activeScene?.enhancedPromptEn?.trim() ||
    activeScene?.promptEn?.trim() ||
    ""
  ).trim();

  const estimatedCostUsd = estimateGenerationCostUsd({
    modelKey: ACTIVE_VIDEO_MODEL_KEY,
    resolution,
    durationSeconds: duration,
  });

  const falConnected = providerStatus?.providers.fal.configured ?? false;

  const checkExistingGenerationStatus = React.useCallback(
    async (gen: GenerationRecord) => {
      if (!gen.requestId || pollingJob) return;
      setPollingJob(true);
      setStudioError(null);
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
          setStudioError(
            data.errorTh || "ไม่สามารถตรวจสอบสถานะงานจาก fal.ai ได้"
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
          "เกิดข้อผิดพลาดระหว่างตรวจสอบสถานะงาน (สามารถกดตรวจสอบอีกครั้งได้โดยไม่ถูกคิดเงินซ้ำ)"
        );
        setStudioError(formatted.userMessageTh);
      } finally {
        setPollingJob(false);
      }
    },
    [pollingJob]
  );

  // Automatic status polling every 5s while job is queued/processing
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
    setStudioError(null);
    if (!falConnected) {
      setStudioError(
        "ยังไม่ได้ตั้งค่า FAL_KEY ในไฟล์ .env.local ฝั่งเซิร์ฟเวอร์ กรุณาตั้งค่าก่อนสร้างวิดีโอ"
      );
      return;
    }
    if (!effectivePromptEn || effectivePromptEn.length < 3) {
      setStudioError(
        "กรุณากรอกพรอมต์ภาษาอังกฤษ (หรือใช้ปุ่มปรับปรุงพรอมต์ด้วย Gemini) ก่อนเริ่มสร้างวิดีโอ"
      );
      return;
    }
    if (mode === "image-to-video" && !sceneImageAsset?.blob) {
      setStudioError(
        "โหมดภาพเป็นวิดีโอต้องอัปโหลดภาพต้นฉบับก่อนเริ่มสร้างวิดีโอ"
      );
      return;
    }
    pendingNonceRef.current = createSafeId();
    setConfirmOpen(true);
  };

  const handleConfirmGenerate = async () => {
    if (!activeProject || !activeScene || submittingJob) return;
    setSubmittingJob(true);
    setStudioError(null);

    try {
      let uploadedImageUrl: string | undefined;

      if (mode === "image-to-video") {
        if (!sceneImageAsset?.blob) {
          setStudioError("ไม่พบไฟล์ภาพต้นฉบับของฉากนี้");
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
        const uploadRes = await fetch("/api/uploads/images", {
          method: "POST",
          body: formData,
        });
        const uploadData = (await uploadRes.json()) as {
          imageUrl?: string;
          errorTh?: string;
        };
        if (!uploadRes.ok || !uploadData.imageUrl) {
          setStudioError(
            uploadData.errorTh || "ไม่สามารถอัปโหลดภาพไปยัง fal.ai ได้"
          );
          setSubmittingJob(false);
          setConfirmOpen(false);
          return;
        }
        uploadedImageUrl = uploadData.imageUrl;
      }

      const genRes = await fetch("/api/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelKey: ACTIVE_VIDEO_MODEL_KEY,
          mode,
          prompt: effectivePromptEn,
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
        setStudioError(
          genData.errorTh || "ไม่สามารถส่งคำสั่งสร้างวิดีโอไปยัง fal.ai ได้"
        );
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
        promptTh: activeScene.promptTh,
        promptEn: activeScene.promptEn ?? "",
        enhancedPromptEn: effectivePromptEn,
        negativePromptEn: activeScene.negativePromptEn,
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
    } catch (err) {
      const formatted = logAndFormatError(
        "StudioView.confirmGenerate",
        err,
        "เกิดข้อผิดพลาดระหว่างส่งคำสั่งสร้างวิดีโอ กรุณาอย่าส่งซ้ำทันทีและตรวจสอบสถานะงานก่อน"
      );
      setStudioError(formatted.userMessageTh);
    } finally {
      setSubmittingJob(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Sparkles className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white">
                สร้างวิดีโอ
              </h1>
              <Badge variant={falConnected ? "success" : "warning"}>
                fal.ai: {falConnected ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ"}
              </Badge>
              <Badge
                variant={
                  providerStatus?.providers.gemini.configured
                    ? "success"
                    : "warning"
                }
              >
                Gemini:{" "}
                {providerStatus?.providers.gemini.configured
                  ? "เชื่อมต่อแล้ว"
                  : "ยังไม่เชื่อมต่อ"}
              </Badge>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              สร้างวิดีโอจริงผ่าน fal.ai (MiniMax H3 Max Turbo) และปรับปรุงพรอมต์ด้วย Google Gemini API
            </p>
          </div>
        </div>
        <Link href="/models">
          <Button variant="outline" size="sm">
            ศูนย์รวมโมเดล
          </Button>
        </Link>
      </div>

      {/* Project & Scene Management Bar */}
      <ProjectSceneBar
        projects={projects ?? []}
        activeProject={activeProject}
        scenes={scenes ?? []}
        activeScene={activeScene}
        onSelectProject={(id) => {
          setSelectedProjectId(id);
          setSelectedSceneId("");
        }}
        onCreateProject={async (name) => {
          const project = await createProject({
            name,
            description: "",
            aspectRatio: "16:9",
          });
          const scene = await createScene(project.id, { title: "ฉากที่ 1" });
          setSelectedProjectId(project.id);
          setSelectedSceneId(scene.id);
        }}
        onRenameProject={async (id, name) => {
          await renameProject(id, name);
        }}
        onDeleteProject={async (id) => {
          await deleteProjectCascade(id);
          setSelectedProjectId("");
          setSelectedSceneId("");
        }}
        onSelectScene={(id) => setSelectedSceneId(id)}
        onCreateScene={async () => {
          if (!activeProject) return;
          const scene = await createScene(activeProject.id);
          setSelectedSceneId(scene.id);
        }}
        onRenameScene={async (sceneId, title) => {
          await updateScene(sceneId, { title });
        }}
        onDuplicateScene={async (sceneId) => {
          const copy = await duplicateScene(sceneId);
          if (copy) setSelectedSceneId(copy.id);
        }}
        onDeleteScene={async (sceneId) => {
          await deleteScene(sceneId);
          setSelectedSceneId("");
        }}
      />

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="โหมดการสร้างวิดีโอ"
        className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-slate-900/90 p-1 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "text-to-video"}
          onClick={() => patchActiveScene({ mode: "text-to-video" })}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            mode === "text-to-video"
              ? "bg-blue-600 text-white"
              : "text-slate-400 hover:text-slate-100"
          }`}
        >
          <Type className="h-4 w-4" />
          ข้อความเป็นวิดีโอ (Text-to-Video)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "image-to-video"}
          onClick={() => patchActiveScene({ mode: "image-to-video" })}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            mode === "image-to-video"
              ? "bg-blue-600 text-white"
              : "text-slate-400 hover:text-slate-100"
          }`}
        >
          <ImagePlus className="h-4 w-4" />
          ภาพเป็นวิดีโอ (Image-to-Video)
        </button>
      </div>

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Image Upload + Prompt Editor */}
        <div className="lg:col-span-7 space-y-5">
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

          <PromptEditorPanel
            projectId={activeProject?.id}
            sceneId={activeScene?.id}
            stylePreset={stylePreset}
            promptTh={activeScene?.promptTh ?? ""}
            promptEn={activeScene?.promptEn ?? ""}
            enhancedPromptEn={activeScene?.enhancedPromptEn ?? ""}
            negativePromptEn={activeScene?.negativePromptEn ?? ""}
            structure={structure}
            onChangePromptTh={(promptTh) => patchActiveScene({ promptTh })}
            onChangePromptEn={(promptEn) => patchActiveScene({ promptEn })}
            onChangeEnhancedPromptEn={(enhancedPromptEn) =>
              patchActiveScene({ enhancedPromptEn })
            }
            onChangeNegativePromptEn={(negativePromptEn) =>
              patchActiveScene({ negativePromptEn })
            }
            onChangeStructure={(next) => patchActiveScene({ structure: next })}
            onClearAll={() =>
              patchActiveScene({
                promptTh: "",
                promptEn: "",
                enhancedPromptEn: "",
                negativePromptEn: "",
                structure: { ...EMPTY_PROMPT_STRUCTURE },
              })
            }
          />
        </div>

        {/* Right Column: Real Video/Image Preview + Generation Settings */}
        <div className="lg:col-span-5 space-y-5">
          {/* Real Preview Area */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">พื้นที่แสดงตัวอย่าง</CardTitle>
                <Badge variant="secondary">
                  {aspectRatio} · {resolution} · {duration} วินาที
                </Badge>
              </div>
              <CardDescription>
                แสดงวิดีโอ MP4 จริงจาก fal.ai หรือภาพต้นฉบับของฉากนี้
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="aspect-video w-full rounded-xl border border-slate-800 bg-[#050811] overflow-hidden flex flex-col items-center justify-center p-3 text-center">
                {latestGeneration?.status === "completed" &&
                latestGeneration.videoUrl ? (
                  <video
                    controls
                    playsInline
                    src={latestGeneration.videoUrl}
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : imagePreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imagePreviewUrl}
                    alt={sceneImageAsset?.name ?? "ภาพตัวอย่างของฉาก"}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="space-y-2.5 max-w-xs">
                    <div className="mx-auto h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                      <Film className="h-6 w-6 text-slate-500" />
                    </div>
                    <p className="text-sm font-medium text-slate-200">
                      ยังไม่มีวิดีโอหรือภาพตัวอย่าง
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      เมื่อส่งคำสั่งสร้างวิดีโอไปยัง fal.ai เสร็จสมบูรณ์ วิดีโอ MP4 จริงจะแสดงที่นี่
                    </p>
                  </div>
                )}
              </div>

              {/* Active Job Status Tracker */}
              {latestGeneration && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {latestGeneration.status === "completed" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : latestGeneration.status === "failed" ? (
                        <XCircle className="h-4 w-4 text-red-400" />
                      ) : (
                        <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                      )}
                      <span className="font-medium text-slate-100">
                        สถานะงานล่าสุด
                      </span>
                    </div>
                    <Badge
                      variant={
                        STATUS_LABELS_TH[latestGeneration.status].variant
                      }
                    >
                      {STATUS_LABELS_TH[latestGeneration.status].label}
                    </Badge>
                  </div>

                  {latestGeneration.requestId && (
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      Request ID: {latestGeneration.requestId}
                    </p>
                  )}

                  {latestGeneration.errorMessageTh && (
                    <p className="text-xs text-red-400">
                      {latestGeneration.errorMessageTh}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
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
                            className={`h-3.5 w-3.5 ${
                              pollingJob ? "animate-spin" : ""
                            }`}
                          />
                          ตรวจสอบสถานะอีกครั้ง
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
                            ดาวน์โหลด MP4 ต้นฉบับ
                          </Button>
                        </a>
                      )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Generation Settings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">ตั้งค่าการสร้างวิดีโอ</CardTitle>
              <CardDescription>
                MiniMax H3 Max Turbo (Prompt Expansion: Balanced · Safety Checker: เปิด)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Style Presets */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  สไตล์ภาพ
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        patchActiveScene({ stylePreset: preset.id })
                      }
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        stylePreset === preset.id
                          ? "border-blue-500 bg-blue-600/20 text-blue-300"
                          : "border-slate-700 bg-slate-950/60 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {preset.labelTh}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Allowlisted Model */}
              <div className="space-y-1.5">
                <label
                  htmlFor="studio-model"
                  className="text-xs font-medium text-slate-300"
                >
                  โมเดลสร้างวิดีโอที่เปิดใช้งาน
                </label>
                <select
                  id="studio-model"
                  value={ACTIVE_VIDEO_MODEL_KEY}
                  onChange={() => {}}
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={ACTIVE_VIDEO_MODEL_KEY}>
                    {activeModel.displayName} ({activeModel.providerName})
                  </option>
                </select>
              </div>

              {/* Duration / Aspect Ratio / Resolution */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="studio-duration"
                    className="text-xs font-medium text-slate-300"
                  >
                    ความยาว
                  </label>
                  <select
                    id="studio-duration"
                    value={duration}
                    onChange={(e) =>
                      patchActiveScene({
                        durationSeconds: Number(
                          e.target.value
                        ) as DurationOption,
                      })
                    }
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelTh}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="studio-ratio"
                    className="text-xs font-medium text-slate-300"
                  >
                    อัตราส่วนภาพ
                  </label>
                  <select
                    id="studio-ratio"
                    value={aspectRatio}
                    onChange={(e) =>
                      patchActiveScene({
                        aspectRatio: e.target.value as AspectRatio,
                      })
                    }
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.value}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="studio-resolution"
                    className="text-xs font-medium text-slate-300"
                  >
                    ความละเอียด
                  </label>
                  <select
                    id="studio-resolution"
                    value={resolution}
                    onChange={(e) =>
                      patchActiveScene({
                        resolution: e.target.value as "480P" | "768P" | "1080P",
                      })
                    }
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {RESOLUTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelTh}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Generate Audio Toggle */}
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Volume2 className="h-4 w-4 text-blue-400 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-slate-200">
                      สร้างเสียงประกอบพร้อมวิดีโอ (Generate Audio)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      MiniMax H3 Max Turbo รองรับการเปิด/ปิดเสียงประกอบ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={generateAudio}
                  aria-label="เปิดหรือปิดการสร้างเสียงประกอบ"
                  onClick={() =>
                    patchActiveScene({ generateAudio: !generateAudio })
                  }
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

              {/* Live Cost Estimate */}
              <div className="rounded-lg border border-blue-500/25 bg-blue-950/15 p-3 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-300 space-y-0.5">
                  <p className="font-semibold text-blue-200">
                    ประมาณการค่าใช้จ่าย: ${estimatedCostUsd.toFixed(2)} USD (
                    {resolution} · {duration} วินาที)
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {activeModel.pricingDisclaimerTh}
                  </p>
                </div>
              </div>

              {studioError && (
                <p className="text-xs text-red-400" role="alert">
                  {studioError}
                </p>
              )}

              <Button
                type="button"
                className="w-full"
                disabled={submittingJob}
                onClick={handleOpenConfirm}
              >
                <Sparkles className="h-4 w-4" />
                {submittingJob
                  ? "กำลังส่งคำสั่งสร้างวิดีโอ..."
                  : "ตรวจสอบราคาและเริ่มสร้างวิดีโอ"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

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
