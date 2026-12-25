"use client";

import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  clearAllLocalData,
  db,
  getOrInitSettings,
} from "@/lib/db/database";
import {
  clearByokKeys,
  getByokKeys,
  saveByokKeys,
} from "@/lib/ai/byok-storage";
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
  const [clearedNotice, setClearedNotice] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // BYOK client-only keys (localStorage only, SSR-safe hydration)
  const [byokGeminiKey, setByokGeminiKey] = React.useState("");
  const [byokFalKey, setByokFalKey] = React.useState("");
  const [showGeminiKey, setShowGeminiKey] = React.useState(false);
  const [showFalKey, setShowFalKey] = React.useState(false);
  const [byokSavedNotice, setByokSavedNotice] = React.useState<string | null>(null);
  const { entitlements } = useAuth();

  const projectCount =
    useLiveQuery(
      () => (typeof window === "undefined" ? 0 : db.projects.count()),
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
    const keys = getByokKeys();
    setByokGeminiKey(keys.geminiKey);
    setByokFalKey(keys.falKey);
  }, []);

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
    const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    saveByokKeys({ geminiKey: byokGeminiKey, falKey: byokFalKey });
    setByokSavedNotice("บันทึกคีย์ AI ส่วนตัวไว้ในอุปกรณ์นี้เรียบร้อยแล้ว");
    window.setTimeout(() => setByokSavedNotice(null), 2800);
  };

  const handleClearByok = () => {
    clearByokKeys();
    setByokGeminiKey("");
    setByokFalKey("");
    setByokSavedNotice("ล้างคีย์ส่วนตัวออกจากอุปกรณ์นี้แล้ว");
    window.setTimeout(() => setByokSavedNotice(null), 2800);
  };

  const hasAnyByok = Boolean(byokGeminiKey.trim() || byokFalKey.trim());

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

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    saveByokKeys({ geminiKey: byokGeminiKey, falKey: byokFalKey });
    setByokSavedNotice("บันทึกคีย์ AI ส่วนตัวไว้ในอุปกรณ์นี้เรียบร้อยแล้ว");
    window.setTimeout(() => setByokSavedNotice(null), 2800);
  };

  const handleClearByok = () => {
    clearByokKeys();
    setByokGeminiKey("");
    setByokFalKey("");
    setByokSavedNotice("ล้างคีย์ส่วนตัวออกจากอุปกรณ์นี้แล้ว");
    window.setTimeout(() => setByokSavedNotice(null), 2800);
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
            กำหนดค่าเริ่มต้นของวิดีโอ จัดการข้อมูลในเครื่อง และดูวิธีตั้งค่าคีย์ API อย่างปลอดภัย
          </p>
        </div>
      </div>

      {/* Preferences Form */}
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
                  โฟลเดอร์จัดเก็บโปรเจกต์ (สำหรับระยะถัดไป)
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="byok-gemini-key"
                  className="text-xs font-medium text-slate-300"
                >
                  Gemini API Key (สำหรับผู้ช่วย AI และเจนภาพ)
                </label>
                <div className="relative">
                  <input
                    id="byok-gemini-key"
                    type={showGeminiKey ? "text" : "password"}
                    autoComplete="off"
                    value={byokGeminiKey}
                    onChange={(e) => setByokGeminiKey(e.target.value)}
                    placeholder="AIza..."
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 pl-3 pr-9 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500"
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
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="byok-fal-key"
                  className="text-xs font-medium text-slate-300"
                >
                  fal.ai API Key (สำหรับสร้างวิดีโอ AI)
                </label>
                <div className="relative">
                  <input
                    id="byok-fal-key"
                    type={showFalKey ? "text" : "password"}
                    autoComplete="off"
                    value={byokFalKey}
                    onChange={(e) => setByokFalKey(e.target.value)}
                    placeholder="fal_..."
                    className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 pl-3 pr-9 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500"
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
              <Button type="submit" size="sm">
                <Save className="h-4 w-4" />
                บันทึกคีย์
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasAnyByok}
                onClick={handleClearByok}
              >
                <Trash2 className="h-4 w-4 text-rose-400" />
                ล้างคีย์
              </Button>
              {byokSavedNotice && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  {byokSavedNotice}
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Local Data Management */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4 text-blue-400" />
            จัดการข้อมูลในเครื่อง (IndexedDB)
          </CardTitle>
          <CardDescription>
            โปรเจกต์: {projectCount} · พรอมต์: {promptCount} · ประวัติการสร้าง:{" "}
            {generationCount}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          {confirmClear ? (
            <>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleClearLocalData}
              >
                <Trash2 className="h-4 w-4" />
                ยืนยันการล้างข้อมูลทั้งหมด
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmClear(false)}
              >
                ยกเลิก
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 className="h-4 w-4 text-red-400" />
              ล้างข้อมูลโปรเจกต์และประวัติในเครื่อง
            </Button>
          )}
          {clearedNotice && (
            <span className="text-xs text-emerald-400">
              ล้างข้อมูลในเครื่องเรียบร้อยแล้ว
            </span>
          )}
        </CardContent>
      </Card>

      {/* API Key Security Guide */}
      <Card className="border-amber-500/25 bg-amber-950/10">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-amber-200 text-base">
            <Lock className="h-4 w-4 text-amber-400" />
            วิธีตั้งค่าคีย์ API อย่างปลอดภัย
          </CardTitle>
          <CardDescription className="text-slate-300">
            ระบบจะไม่จัดเก็บคีย์ API ไว้ใน IndexedDB หรือ localStorage ของเบราว์เซอร์โดยเด็ดขาด
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-300 leading-relaxed">
          <ol className="list-decimal list-inside space-y-1.5">
            <li>
              คัดลอกไฟล์ <code className="font-mono text-blue-300">.env.example</code> เป็น{" "}
              <code className="font-mono text-blue-300">.env.local</code> ในโฟลเดอร์หลักของโปรเจกต์
            </li>
            <li>
              กำหนดค่า <code className="font-mono text-blue-300">FAL_KEY</code> และ{" "}
              <code className="font-mono text-blue-300">GEMINI_API_KEY</code> เฉพาะฝั่งเซิร์ฟเวอร์
            </li>
            <li>
              ห้ามส่งไฟล์ <code className="font-mono text-blue-300">.env.local</code> ขึ้น Git (ถูกตั้งค่าป้องกันไว้ใน{" "}
              <code className="font-mono text-blue-300">.gitignore</code> แล้ว)
            </li>
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
