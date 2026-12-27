"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  Save,
  Settings as SettingsIcon,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  clearAllLocalData,
  db,
  getOrInitSettings,
} from "@/lib/db/database";
import {
  BYOK_CHANGED_EVENT,
  clearByokKeys,
  getByokKeys,
  saveByokKeys,
} from "@/lib/ai/byok-storage";
import {
  GEMINI_AI_STUDIO_APIKEY_URL,
  sanitizeApiKeyInput,
  validateGeminiApiKey,
} from "@/lib/ai/byok-validation";
import {
  formatBytes,
  useStorageEstimate,
} from "@/hooks/use-storage-estimate";
import {
  cleanupOrphanedLocalFiles,
  estimateDeviceStorage,
  type StorageUsageSummary,
} from "@/lib/storage/storage-guard";
import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { logAndFormatError } from "@/lib/errors/studio-error";
import {
  ASPECT_RATIO_OPTIONS,
  DURATION_OPTIONS,
  RESOLUTION_OPTIONS,
  STUDIO_DEFAULTS,
} from "@/config/studio-config";
import type {
  AspectRatio,
  DurationOption,
  QualityProfile,
  ResolutionOption,
} from "@/types/studio";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function SettingsView() {
  const [qualityProfile, setQualityProfile] = React.useState<QualityProfile>(
    STUDIO_DEFAULTS.qualityProfile
  );
  const [defaultDurationSeconds, setDefaultDurationSeconds] =
    React.useState<DurationOption>(STUDIO_DEFAULTS.durationSeconds);
  const [defaultAspectRatio, setDefaultAspectRatio] =
    React.useState<AspectRatio>(STUDIO_DEFAULTS.aspectRatio);
  const [defaultResolution, setDefaultResolution] =
    React.useState<ResolutionOption>(STUDIO_DEFAULTS.resolution);
  const [localStoragePath, setLocalStoragePath] = React.useState("");
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [confirmClearByok, setConfirmClearByok] = React.useState(false);
  const [confirmCleanupOrphans, setConfirmCleanupOrphans] = React.useState(false);
  const [orphanCleanupNotice, setOrphanCleanupNotice] = React.useState<string | null>(null);
  const [deviceStorage, setDeviceStorage] = React.useState<StorageUsageSummary | null>(null);
  const [pwaHintDismissed, setPwaHintDismissed] = React.useState(false);
  const [clearedNotice, setClearedNotice] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // BYOK client-only keys (localStorage only, SSR-safe hydration)
  const [byokGeminiKey, setByokGeminiKey] = React.useState("");
  const [byokFalKey, setByokFalKey] = React.useState("");
  const [showGeminiKey, setShowGeminiKey] = React.useState(false);
  const [showFalKey, setShowFalKey] = React.useState(false);
  const [byokSavedNotice, setByokSavedNotice] = React.useState<{
    type: "success" | "warning";
    message: string;
  } | null>(null);
  const { user, entitlements, signOut } = useAuth();
  const isOwner = user?.role === "owner";
  const storage = useStorageEstimate();
  const [providerStatus, setProviderStatus] = React.useState<{
    falConfigured: boolean;
    geminiConfigured: boolean;
    loaded: boolean;
  }>({ falConfigured: false, geminiConfigured: false, loaded: false });

  const editorProjectCount =
    useLiveQuery(
      () => (typeof window === "undefined" ? 0 : db.editorProjects.count()),
      []
    ) ?? 0;
  const projectCount =
    useLiveQuery(
      () => (typeof window === "undefined" ? 0 : db.projects.count()),
      []
    ) ?? 0;
  const assetCount =
    useLiveQuery(
      () => (typeof window === "undefined" ? 0 : db.media_assets.count()),
      []
    ) ?? 0;
  const promptCount =
    useLiveQuery(
      () => (typeof window === "undefined" ? 0 : db.prompts.count()),
      []
    ) ?? 0;
  const generationCount =
    useLiveQuery(
      () => (typeof window === "undefined" ? 0 : db.generations.count()),
      []
    ) ?? 0;

  React.useEffect(() => {
    const syncKeys = () => {
      const keys = getByokKeys(user?.uid ?? null);
      setByokGeminiKey(keys.geminiKey);
      setByokFalKey(keys.falKey);
    };
    syncKeys();
    window.addEventListener(BYOK_CHANGED_EVENT, syncKeys);
    return () => window.removeEventListener(BYOK_CHANGED_EVENT, syncKeys);
  }, [user?.uid]);

  React.useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetch("/api/ai/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.providers) return;
        setProviderStatus({
          falConfigured: Boolean(data.providers.fal?.configured),
          geminiConfigured: Boolean(data.providers.gemini?.configured),
          loaded: true,
        });
      })
      .catch(() => {
        if (active) {
          setProviderStatus((prev) => ({ ...prev, loaded: true }));
        }
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  React.useEffect(() => {
    let mounted = true;
    getOrInitSettings()
      .then((s) => {
        if (!mounted) return;
        setQualityProfile(s.qualityProfile);
        setDefaultDurationSeconds(s.defaultDurationSeconds);
        setDefaultAspectRatio(s.defaultAspectRatio);
        setDefaultResolution(s.defaultResolution);
        setLocalStoragePath(s.localStoragePath);
      })
      .catch((err) => {
        logAndFormatError(
          "SettingsView.loadSettings",
          err,
          "ไม่สามารถโหลดการตั้งค่าจากฐานข้อมูลในเครื่องได้"
        );
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    try {
      await db.app_settings.put({
        id: "default",
        language: "th",
        aiGenerationLanguage: "en",
        qualityProfile,
        defaultDurationSeconds,
        defaultAspectRatio,
        defaultResolution,
        localStoragePath: localStoragePath.trim(),
        updatedAt: Date.now(),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      const formatted = logAndFormatError(
        "SettingsView.saveSettings",
        err,
        "ไม่สามารถบันทึกการตั้งค่าลงฐานข้อมูลในเครื่องได้ กรุณาลองใหม่อีกครั้ง"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  React.useEffect(() => {
    void estimateDeviceStorage().then(setDeviceStorage);
  }, []);

  const handleCleanupOrphanFiles = async () => {
    setConfirmCleanupOrphans(false);
    const result = await cleanupOrphanedLocalFiles();
    setOrphanCleanupNotice(result.messageThai);
    void estimateDeviceStorage().then(setDeviceStorage);
    window.setTimeout(() => setOrphanCleanupNotice(null), 3500);
  };

  const handleClearLocalData = async () => {
    setErrorMessage(null);
    try {
      await clearAllLocalData();
      setConfirmClear(false);
      setClearedNotice(true);
      setTimeout(() => setClearedNotice(false), 2500);
    } catch (err) {
      const formatted = logAndFormatError(
        "SettingsView.clearLocalData",
        err,
        "ไม่สามารถล้างข้อมูลในเครื่องได้ กรุณาลองใหม่อีกครั้ง"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const geminiKeyValidation = React.useMemo(
    () => validateGeminiApiKey(byokGeminiKey),
    [byokGeminiKey]
  );
  const isGeminiKeyInvalid =
    geminiKeyValidation.cleaned.length > 0 && !geminiKeyValidation.valid;

  const showByokNotice = (type: "success" | "warning", message: string) => {
    setByokSavedNotice({ type, message });
    window.setTimeout(() => setByokSavedNotice(null), 3200);
  };

  const handlePasteByokClipboard = async (target: "gemini" | "fal") => {
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard ||
        typeof navigator.clipboard.readText !== "function"
      ) {
        showByokNotice(
          "warning",
          "ไม่สามารถอ่านคลิปบอร์ดได้ กรุณาแตะค้างในช่องแล้วกดวางเอง"
        );
        return;
      }

      const rawText = await navigator.clipboard.readText();
      const cleaned = sanitizeApiKeyInput(rawText);
      if (!cleaned) {
        showByokNotice(
          "warning",
          "ไม่สามารถอ่านคลิปบอร์ดได้ กรุณาแตะค้างในช่องแล้วกดวางเอง"
        );
        return;
      }

      if (target === "gemini") {
        setByokGeminiKey(validateGeminiApiKey(cleaned).cleaned);
      } else {
        setByokFalKey(cleaned);
      }
      showByokNotice("success", "วางคีย์จากคลิปบอร์ดแล้ว");
    } catch {
      showByokNotice(
        "warning",
        "ไม่สามารถอ่านคลิปบอร์ดได้ กรุณาแตะค้างในช่องแล้วกดวางเอง"
      );
    }
  };

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGeminiKeyInvalid) {
      return;
    }
    saveByokKeys(
      {
        geminiKey: geminiKeyValidation.cleaned,
        falKey: sanitizeApiKeyInput(byokFalKey),
      },
      user?.uid ?? null
    );
    showByokNotice("success", "บันทึก API Key เรียบร้อยแล้ว");
  };

  const handleClearByok = () => {
    clearByokKeys(user?.uid ?? null);
    setByokGeminiKey("");
    setByokFalKey("");
    setConfirmClearByok(false);
    showByokNotice("success", "ล้างคีย์ส่วนตัวออกจากอุปกรณ์นี้แล้ว");
  };

  const hasAnyByok = Boolean(byokGeminiKey.trim() || byokFalKey.trim());

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-start gap-3.5">
        <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
          <SettingsIcon className="h-5 w-5 text-blue-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            ตั้งค่า
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {isOwner
              ? "กำหนดค่าเริ่มต้นของวิดีโอ จัดการคีย์ AI ส่วนตัว และการตั้งค่าสำหรับผู้ดูแลระบบ"
              : "จัดการคีย์ AI ส่วนตัว (BYOK) และข้อมูลความเป็นส่วนตัวของบัญชีคุณ"}
          </p>
        </div>
      </div>

      {/* Owner-Only Preferences Form */}
      {isOwner && (
      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>ค่าเริ่มต้นของแอปพลิเคชัน</CardTitle>
            <CardDescription>
              ค่าเริ่มต้นมาตรฐาน: ภาษาไทย, วิดีโอ 10 วินาที, อัตราส่วน 16:9, ความละเอียด 768P
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  ภาษาของอินเทอร์เฟซ
                </label>
                <div className="h-10 rounded-lg border border-slate-800 bg-slate-950/60 px-3 text-sm text-slate-200 flex items-center">
                  ภาษาไทย (ค่าเริ่มต้น)
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  ภาษาคำสั่งสำหรับ AI
                </label>
                <div className="h-10 rounded-lg border border-slate-800 bg-slate-950/60 px-3 text-sm text-slate-200 flex items-center">
                  ภาษาอังกฤษ (ค่าเริ่มต้นสำหรับ AI)
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="setting-duration"
                  className="text-xs font-medium text-slate-300"
                >
                  ความยาววิดีโอเริ่มต้น
                </label>
                <select
                  id="setting-duration"
                  value={defaultDurationSeconds}
                  onChange={(e) =>
                    setDefaultDurationSeconds(
                      Number(e.target.value) as DurationOption
                    )
                  }
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                  htmlFor="setting-ratio"
                  className="text-xs font-medium text-slate-300"
                >
                  อัตราส่วนภาพเริ่มต้น
                </label>
                <select
                  id="setting-ratio"
                  value={defaultAspectRatio}
                  onChange={(e) =>
                    setDefaultAspectRatio(e.target.value as AspectRatio)
                  }
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {ASPECT_RATIO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.labelTh}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setting-resolution"
                  className="text-xs font-medium text-slate-300"
                >
                  ความละเอียดเริ่มต้น
                </label>
                <select
                  id="setting-resolution"
                  value={defaultResolution}
                  onChange={(e) =>
                    setDefaultResolution(e.target.value as ResolutionOption)
                  }
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {RESOLUTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.labelTh}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="setting-quality"
                  className="text-xs font-medium text-slate-300"
                >
                  โปรไฟล์คุณภาพเริ่มต้น
                </label>
                <select
                  id="setting-quality"
                  value={qualityProfile}
                  onChange={(e) =>
                    setQualityProfile(e.target.value as QualityProfile)
                  }
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="draft">ฉบับร่าง (Draft)</option>
                  <option value="balanced">สมดุล (Balanced)</option>
                  <option value="high">คุณภาพสูง (High)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setting-storage"
                  className="text-xs font-medium text-slate-300"
                >
                  โฟลเดอร์จัดเก็บโปรเจกต์
                </label>
                <input
                  id="setting-storage"
                  type="text"
                  value={localStoragePath}
                  onChange={(e) => setLocalStoragePath(e.target.value)}
                  placeholder="C:\Users\TEC\Videos\VeoFlowProjects"
                  className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {errorMessage && (
              <p className="text-xs text-red-400">{errorMessage}</p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit">
                <Save className="h-4 w-4" />
                บันทึกการตั้งค่า
              </Button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                  <Check className="h-4 w-4" />
                  บันทึกเรียบร้อยแล้ว
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </form>
      )}

      {/* BYOK Personal AI Keys */}
      <Card className="border-cyan-500/30 bg-cyan-950/10">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base text-cyan-100">
              <KeyRound className="h-4 w-4 text-cyan-400" />
              คีย์ AI ส่วนตัว (BYOK — ใช้โควตาของตัวเองไม่เสียเครดิตแอป)
            </CardTitle>
            {hasAnyByok ? (
              <Badge variant="success">กำลังใช้: คีย์ส่วนตัว (BYOK)</Badge>
            ) : entitlements.tier === "owner" ? (
              <Badge variant="default">โหมดเจ้าของ (Owner)</Badge>
            ) : (
              <Badge variant="warning">ต้องใส่คีย์หรือเติมเครดิต</Badge>
            )}
          </div>
          <CardDescription className="text-slate-300">
            ใส่คีย์ Gemini หรือ fal.ai ของคุณเองเพื่อใช้งานผู้ช่วย AI และเจนภาพฟรีโดยไม่หักเครดิตแอป
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveByok} className="space-y-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="byok-gemini-key"
                    className="text-xs font-medium text-slate-300"
                  >
                    Gemini API Key (สำหรับผู้ช่วย AI และเจนภาพ)
                  </label>
                  <span className="text-[11px] text-cyan-200/90">
                    1. กดรับคีย์ฟรีแล้วคัดลอก → 2. กลับมาแตะวางจากคลิปบอร์ด
                  </span>
                </div>

                <a
                  href={GEMINI_AI_STUDIO_APIKEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-4 text-xs sm:text-sm font-medium text-cyan-200 transition-colors"
                >
                  <span>รับคีย์ฟรี (Google AI Studio) ↗</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="byok-gemini-key"
                      type={showGeminiKey ? "text" : "password"}
                      autoComplete="off"
                      value={byokGeminiKey}
                      onChange={(e) => setByokGeminiKey(e.target.value)}
                      placeholder="AIza..."
                      aria-invalid={isGeminiKeyInvalid}
                      className={`w-full min-h-[44px] rounded-lg border bg-slate-950/90 pl-3 pr-10 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 ${
                        isGeminiKeyInvalid
                          ? "border-amber-500/70 focus:ring-amber-500"
                          : geminiKeyValidation.valid
                            ? "border-emerald-500/60 focus:ring-emerald-500"
                            : "border-slate-700 focus:ring-cyan-500"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey((v) => !v)}
                      aria-label={showGeminiKey ? "ซ่อนคีย์ Gemini" : "แสดงคีย์ Gemini"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showGeminiKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handlePasteByokClipboard("gemini")}
                    className="min-h-[44px] shrink-0"
                  >
                    <ClipboardPaste className="h-4 w-4 text-cyan-400" />
                    วางจากคลิปบอร์ด
                  </Button>
                </div>

                {geminiKeyValidation.messageThai && (
                  <div
                    className={`inline-flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs ${
                      geminiKeyValidation.valid
                        ? "bg-emerald-950/40 border border-emerald-500/35 text-emerald-300"
                        : "bg-amber-950/40 border border-amber-500/35 text-amber-300"
                    }`}
                  >
                    {geminiKeyValidation.valid ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <span>
                      {geminiKeyValidation.valid
                        ? `✓ ${geminiKeyValidation.messageThai}`
                        : geminiKeyValidation.messageThai}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="byok-fal-key"
                  className="text-xs font-medium text-slate-300"
                >
                  fal.ai API Key (สำหรับสร้างวิดีโอ AI)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="byok-fal-key"
                      type={showFalKey ? "text" : "password"}
                      autoComplete="off"
                      value={byokFalKey}
                      onChange={(e) => setByokFalKey(e.target.value)}
                      placeholder="fal_..."
                      className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-950/90 pl-3 pr-10 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFalKey((v) => !v)}
                      aria-label={showFalKey ? "ซ่อนคีย์ fal.ai" : "แสดงคีย์ fal.ai"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showFalKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handlePasteByokClipboard("fal")}
                    className="min-h-[44px] shrink-0"
                  >
                    <ClipboardPaste className="h-4 w-4 text-slate-400" />
                    วางจากคลิปบอร์ด
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 flex items-start gap-2 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                ความปลอดภัย: คีย์ส่วนตัวจะถูกเก็บไว้เฉพาะในเบราว์เซอร์บนอุปกรณ์นี้เท่านั้น
                และส่งผ่าน Header แบบชั่วคราวเฉพาะตอนเรียก AI โดยไม่มีการบันทึกหรือ Log ไว้บนเซิร์ฟเวอร์
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="submit" size="sm" disabled={isGeminiKeyInvalid}>
                <Save className="h-4 w-4" />
                บันทึกคีย์
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasAnyByok}
                onClick={() => setConfirmClearByok(true)}
              >
                <Trash2 className="h-4 w-4 text-rose-400" />
                ล้างคีย์
              </Button>
              {byokSavedNotice && (
                <span
                  className={`inline-flex items-center gap-1 text-xs ${
                    byokSavedNotice.type === "success"
                      ? "text-emerald-400"
                      : "text-amber-300"
                  }`}
                >
                  {byokSavedNotice.type === "success" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  )}
                  {byokSavedNotice.message}
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Safe Personal Account, Storage Guard & PWA Hint Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-blue-400" />
            ความเป็นส่วนตัว พื้นที่ในเครื่อง และบัญชีผู้ใช้
          </CardTitle>
          <CardDescription>
            ไฟล์วิดีโอของคุณประมวลผลบนอุปกรณ์นี้โดยตรง ไม่มีค่าตั้งค่าที่กระทบการทำงานของระบบ
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <HardDrive className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>{deviceStorage?.labelThai ?? "กำลังตรวจสอบพื้นที่ในเครื่อง..."}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setConfirmCleanupOrphans(true)}
            >
              <Trash2 className="h-3.5 w-3.5 text-amber-400" />
              ล้างไฟล์ชั่วคราวที่ไม่ใช้
            </Button>
          </div>

          {orphanCleanupNotice && (
            <p className="text-xs text-emerald-400 flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" />
              {orphanCleanupNotice}
            </p>
          )}

          {!pwaHintDismissed && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3 py-2 flex items-center justify-between gap-2 text-xs text-cyan-200/90">
              <span className="inline-flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-cyan-400 shrink-0" />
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

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/privacy">
              <Button type="button" variant="secondary" size="sm">
                <Shield className="h-4 w-4" />
                นโยบายความเป็นส่วนตัว
              </Button>
            </Link>
            {user && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void signOut()}
              >
                <LogOut className="h-4 w-4" />
                ออกจากระบบ
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Owner-Only Advanced / Developer Section (Collapsed by Default) */}
      {isOwner && (
      <details className="group rounded-xl border border-slate-800/90 bg-slate-900/50 overflow-hidden">
        <summary className="flex items-center justify-between gap-3 px-5 py-4 cursor-pointer select-none list-none text-sm font-semibold text-slate-200 hover:bg-slate-800/40 transition-colors">
          <span className="flex items-center gap-2.5">
            <Wrench className="h-4 w-4 text-slate-400" />
            ตั้งค่าขั้นสูง / สำหรับนักพัฒนา (Developer)
          </span>
          <ChevronDown className="h-4 w-4 text-slate-400 transition-transform duration-200 group-open:rotate-180 shrink-0" />
        </summary>

        <div className="px-5 pb-5 pt-2 space-y-5 border-t border-slate-800/80">
          {/* API Connection Status & Model Hub */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Cpu className="h-4 w-4 text-blue-400" />
                <span>สถานะการเชื่อมต่อ API และโมเดล</span>
              </div>
              <Link href="/models">
                <Button variant="outline" size="sm">
                  ศูนย์รวมโมเดล
                </Button>
              </Link>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
                <span className="text-slate-300">ฐานข้อมูลในเครื่อง (IndexedDB)</span>
                <Badge variant="success">พร้อมใช้งาน</Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
                <span className="text-slate-300">
                  fal.ai (<code className="font-mono text-slate-400">FAL_KEY</code>)
                </span>
                <Badge variant={providerStatus.falConfigured ? "success" : "secondary"}>
                  {!providerStatus.loaded
                    ? "กำลังตรวจสอบ..."
                    : providerStatus.falConfigured
                      ? "เชื่อมต่อแล้ว"
                      : "ยังไม่ตั้งค่า"}
                </Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
                <span className="text-slate-300">
                  Google Gemini (<code className="font-mono text-slate-400">GEMINI_API_KEY</code>)
                </span>
                <Badge variant={providerStatus.geminiConfigured ? "success" : "secondary"}>
                  {!providerStatus.loaded
                    ? "กำลังตรวจสอบ..."
                    : providerStatus.geminiConfigured
                      ? "เชื่อมต่อแล้ว"
                      : "ยังไม่ตั้งค่า"}
                </Badge>
              </div>
            </div>
          </div>

          {/* Local Storage & IndexedDB Management */}
          <div className="space-y-3 pt-4 border-t border-slate-800/70">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <HardDrive className="h-4 w-4 text-blue-400" />
              <span>พื้นที่จัดเก็บและข้อมูลในเครื่อง (IndexedDB)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                <p className="text-slate-400">โปรเจกต์ตัดต่อ</p>
                <p className="text-base font-bold text-white tabular-nums mt-0.5">
                  {editorProjectCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                <p className="text-slate-400">โปรเจกต์สตูดิโอ</p>
                <p className="text-base font-bold text-white tabular-nums mt-0.5">
                  {projectCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                <p className="text-slate-400">ไฟล์สื่อในเครื่อง</p>
                <p className="text-base font-bold text-white tabular-nums mt-0.5">
                  {assetCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
                <p className="text-slate-400">พรอมต์ / สร้างคลิป</p>
                <p className="text-base font-bold text-white tabular-nums mt-0.5">
                  {promptCount} / {generationCount}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              {storage.loading ? (
                <p className="text-xs text-slate-400">กำลังตรวจสอบพื้นที่จัดเก็บ...</p>
              ) : storage.supported ? (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      ใช้งานแล้ว {formatBytes(storage.usageBytes)}
                    </span>
                    <span className="text-slate-500">
                      โควต้า {formatBytes(storage.quotaBytes)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all"
                      style={{
                        width: `${Math.max(2, storage.percentUsed)}%`,
                      }}
                    />
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-400">
                  เบราว์เซอร์นี้ไม่รองรับการรายงานขนาดพื้นที่อัตโนมัติ (IndexedDB ยังทำงานได้ปกติ)
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmClear(true)}
              >
                <Database className="h-4 w-4 text-red-400" />
                ล้างข้อมูลโปรเจกต์และประวัติในเครื่อง
              </Button>
              {clearedNotice && (
                <span className="text-xs text-emerald-400">
                  ล้างข้อมูลในเครื่องเรียบร้อยแล้ว
                </span>
              )}
            </div>
          </div>

          {/* .env.local Server Key Guide */}
          <div className="space-y-2 pt-4 border-t border-slate-800/70">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Lock className="h-4 w-4 text-slate-400" />
              <span>วิธีตั้งค่าคีย์ฝั่งเซิร์ฟเวอร์ (.env.local)</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-400 leading-relaxed">
              <li>
                คัดลอกไฟล์ <code className="font-mono text-blue-300">.env.example</code> เป็น{" "}
                <code className="font-mono text-blue-300">.env.local</code> ในโฟลเดอร์หลักของโปรเจกต์
              </li>
              <li>
                กำหนดค่า <code className="font-mono text-blue-300">FAL_KEY</code> และ{" "}
                <code className="font-mono text-blue-300">GEMINI_API_KEY</code> เฉพาะฝั่งเซิร์ฟเวอร์
              </li>
              <li>
                ห้ามส่งไฟล์ <code className="font-mono text-blue-300">.env.local</code> ขึ้น Git (ป้องกันไว้ใน{" "}
                <code className="font-mono text-blue-300">.gitignore</code> แล้ว)
              </li>
            </ol>
          </div>
        </div>
      </details>
      )}

      {/* 2-Step Confirmation Modal: Clean Orphan Temporary Files */}
      <ConfirmDialog
        open={confirmCleanupOrphans}
        title="ยืนยันล้างไฟล์ชั่วคราวที่ไม่ใช้งาน?"
        description="ระบบจะลบเฉพาะไฟล์เสียงหรือไฟล์สื่อที่ไม่ได้ถูกใช้งานในโปรเจกต์ใดเลย โปรเจกต์ตัดต่อทั้งหมดของคุณจะยังคงอยู่ครบถ้วน"
        confirmLabel="ยืนยันล้างไฟล์ไม่ใช้"
        onConfirm={() => void handleCleanupOrphanFiles()}
        onCancel={() => setConfirmCleanupOrphans(false)}
      />

      {/* 2-Step Confirmation Modal: Clear BYOK Keys */}
      <ConfirmDialog
        open={confirmClearByok}
        title="ยืนยันการล้างคีย์ AI ส่วนตัว?"
        description="คีย์ Gemini และ fal.ai ที่บันทึกไว้ในเบราว์เซอร์บนอุปกรณ์นี้จะถูกลบออกทั้งหมด คุณสามารถกรอกใหม่ได้ทุกเมื่อ"
        confirmLabel="ยืนยันล้างคีย์"
        onConfirm={handleClearByok}
        onCancel={() => setConfirmClearByok(false)}
      />

      {/* 2-Step Confirmation Modal: Clear Local IndexedDB Data (Owner Only) */}
      <ConfirmDialog
        open={isOwner && confirmClear}
        title="ยืนยันการล้างข้อมูลทั้งหมดในเครื่อง?"
        description="การดำเนินการนี้จะลบโปรเจกต์สตูดิโอ ฉาก พรอมต์ ไฟล์สื่อ และประวัติการสร้างทั้งหมดใน IndexedDB อย่างถาวร และไม่สามารถกู้คืนได้"
        confirmLabel="ยืนยันล้างข้อมูลทั้งหมด"
        onConfirm={() => void handleClearLocalData()}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
