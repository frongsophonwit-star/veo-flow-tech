"use client";

import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BookTemplate,
  Check,
  Copy,
  Eraser,
  History,
  Info,
  Layers,
  Save,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { db, togglePromptFavorite } from "@/lib/db/database";
import {
  EMPTY_PROMPT_STRUCTURE,
  PROMPT_TEMPLATES,
  type PromptTemplateItem,
} from "@/config/studio-config";
import { compilePromptStructure } from "@/lib/prompt/prompt-assistant";
import { logAndFormatError } from "@/lib/errors/studio-error";
import { createSafeId } from "@/lib/utils/id";
import type {
  PromptRecord,
  PromptStructure,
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

interface PromptEditorPanelProps {
  projectId?: string;
  sceneId?: string;
  stylePreset: VisualStylePreset;
  promptTh: string;
  promptEn: string;
  enhancedPromptEn: string;
  negativePromptEn: string;
  structure: PromptStructure;
  onChangePromptTh: (val: string) => void;
  onChangePromptEn: (val: string) => void;
  onChangeEnhancedPromptEn: (val: string) => void;
  onChangeNegativePromptEn: (val: string) => void;
  onChangeStructure: (next: PromptStructure) => void;
  onClearAll: () => void;
}

type EditorTab = "editor" | "structure" | "templates" | "history";

const STRUCTURE_FIELDS: {
  key: keyof PromptStructure;
  labelTh: string;
  placeholderEn: string;
}[] = [
  { key: "subject", labelTh: "ตัวละครหรือวัตถุหลัก (Subject)", placeholderEn: "e.g., Lone traveler" },
  { key: "subjectAppearance", labelTh: "รูปลักษณ์และรายละเอียด (Subject Appearance)", placeholderEn: "e.g., Dark waterproof trench coat, wet hair" },
  { key: "subjectMovement", labelTh: "การเคลื่อนไหวของตัวละคร/วัตถุ (Subject Movement)", placeholderEn: "e.g., Walking slowly forward, looking around" },
  { key: "environment", labelTh: "สภาพแวดล้อมและฉากหลัง (Environment)", placeholderEn: "e.g., Rain-slicked Bangkok street at night" },
  { key: "camera", labelTh: "มุมกล้องและการเคลื่อนไหวกล้อง (Camera)", placeholderEn: "e.g., Smooth medium tracking shot, shallow DOF" },
  { key: "lighting", labelTh: "แสงและเงา (Lighting)", placeholderEn: "e.g., Moody cyan neon and warm amber reflections" },
  { key: "visualStyle", labelTh: "สไตล์ภาพ (Visual Style)", placeholderEn: "e.g., Cinematic 35mm film, anamorphic lens" },
  { key: "atmosphere", labelTh: "บรรยากาศและอารมณ์ (Atmosphere)", placeholderEn: "e.g., Humid night mist, mysterious mood" },
  { key: "audio", labelTh: "เสียงประกอบ (Audio)", placeholderEn: "e.g., Soft rain on pavement, distant city hum" },
  { key: "negativePrompt", labelTh: "สิ่งที่ไม่ต้องการ (Negative Prompt)", placeholderEn: "e.g., blurry, distorted face, watermark" },
];

export function PromptEditorPanel({
  projectId,
  sceneId,
  stylePreset,
  promptTh,
  promptEn,
  enhancedPromptEn,
  negativePromptEn,
  structure,
  onChangePromptTh,
  onChangePromptEn,
  onChangeEnhancedPromptEn,
  onChangeNegativePromptEn,
  onChangeStructure,
  onClearAll,
}: PromptEditorPanelProps) {
  const [activeTab, setActiveTab] = React.useState<EditorTab>("editor");
  const [favoritesOnly, setFavoritesOnly] = React.useState(false);
  const [enhancing, setEnhancing] = React.useState(false);
  const [assistantNotice, setAssistantNotice] = React.useState<string | null>(
    null
  );
  const [copied, setCopied] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const savedPrompts = useLiveQuery(
    () => db.prompts.orderBy("createdAt").reverse().limit(30).toArray(),
    []
  );

  const visibleHistory = React.useMemo(() => {
    if (!savedPrompts) return [];
    return favoritesOnly
      ? savedPrompts.filter((p) => p.isFavorite)
      : savedPrompts;
  }, [savedPrompts, favoritesOnly]);

  const handleEnhance = async () => {
    setErrorMessage(null);
    setAssistantNotice(null);
    setEnhancing(true);
    try {
      const compiledStruct = compilePromptStructure(structure);
      const response = await fetch("/api/ai/enhance-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalThaiPrompt: promptTh,
          originalEnglishPrompt: promptEn || compiledStruct.promptEn,
          negativePrompt: negativePromptEn || compiledStruct.negativePromptEn,
          sceneContext: structure.environment || "",
          visualStyle: stylePreset,
          cameraGuidance: structure.camera || "",
        }),
      });

      const data = (await response.json()) as {
        enhancedEnglishPrompt?: string;
        suggestedNegativePrompt?: string;
        explanationThai?: string;
        modelUsed?: string;
        errorTh?: string;
      };

      if (!response.ok) {
        setErrorMessage(
          data.errorTh ||
            "ไม่สามารถเรียก Gemini API เพื่อปรับปรุงพรอมต์ได้ กรุณาตรวจสอบ GEMINI_API_KEY ใน .env.local"
        );
        return;
      }

      if (data.enhancedEnglishPrompt) {
        onChangeEnhancedPromptEn(data.enhancedEnglishPrompt);
      }
      if (data.suggestedNegativePrompt && !negativePromptEn.trim()) {
        onChangeNegativePromptEn(data.suggestedNegativePrompt);
      }
      setAssistantNotice(
        data.explanationThai
          ? `${data.explanationThai}${data.modelUsed ? ` (${data.modelUsed})` : ""}`
          : "ปรับปรุงพรอมต์ด้วย Gemini API เรียบร้อยแล้ว คุณสามารถแก้ไขเพิ่มเติมก่อนสร้างวิดีโอได้"
      );
    } catch (err) {
      const formatted = logAndFormatError(
        "PromptEditorPanel.enhance",
        err,
        "เกิดข้อผิดพลาดระหว่างเรียก Gemini API เพื่อปรับปรุงพรอมต์"
      );
      setErrorMessage(formatted.userMessageTh);
    } finally {
      setEnhancing(false);
    }
  };

  const handleCopyPrompt = async () => {
    const textToCopy =
      enhancedPromptEn.trim() || promptEn.trim() || promptTh.trim();
    if (!textToCopy) {
      setErrorMessage("ยังไม่มีข้อความพรอมต์สำหรับคัดลอก");
      return;
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      const formatted = logAndFormatError(
        "PromptEditorPanel.copy",
        err,
        "ไม่สามารถคัดลอกพรอมต์ไปยังคลิปบอร์ดได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleSaveToHistory = async () => {
    if (!promptTh.trim() && !promptEn.trim() && !enhancedPromptEn.trim()) {
      setErrorMessage("กรุณากรอกพรอมต์อย่างน้อย 1 ช่องก่อนบันทึกลงประวัติ");
      return;
    }
    setErrorMessage(null);
    const now = Date.now();
    try {
      await db.prompts.add({
        id: createSafeId(),
        projectId,
        sceneId,
        title: (
          promptTh.trim() ||
          enhancedPromptEn.trim() ||
          promptEn.trim()
        ).slice(0, 64),
        promptTh: promptTh.trim() || undefined,
        promptEn: promptEn.trim(),
        enhancedPromptEn: enhancedPromptEn.trim() || undefined,
        negativePromptEn: negativePromptEn.trim() || undefined,
        structure: { ...structure },
        isFavorite: false,
        tags: [stylePreset],
        createdAt: now,
        updatedAt: now,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      const formatted = logAndFormatError(
        "PromptEditorPanel.saveHistory",
        err,
        "ไม่สามารถบันทึกพรอมต์ลงฐานข้อมูลในเครื่องได้"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleApplyTemplate = (tpl: PromptTemplateItem) => {
    onChangePromptTh(tpl.promptTh);
    onChangePromptEn(tpl.promptEn);
    onChangeNegativePromptEn(tpl.structure.negativePrompt);
    onChangeStructure({ ...tpl.structure });
    setActiveTab("editor");
  };

  const handleLoadHistoryItem = (item: PromptRecord) => {
    onChangePromptTh(item.promptTh ?? "");
    onChangePromptEn(item.promptEn ?? "");
    onChangeEnhancedPromptEn(item.enhancedPromptEn ?? "");
    onChangeNegativePromptEn(item.negativePromptEn ?? "");
    onChangeStructure(
      item.structure ? { ...item.structure } : { ...EMPTY_PROMPT_STRUCTURE }
    );
    setActiveTab("editor");
  };

  const handleToggleFavorite = async (item: PromptRecord) => {
    await togglePromptFavorite(item.id, !item.isFavorite);
  };

  const handleCompileStructure = () => {
    const compiled = compilePromptStructure(structure);
    if (compiled.promptEn) {
      onChangePromptEn(compiled.promptEn);
    }
    if (compiled.negativePromptEn) {
      onChangeNegativePromptEn(compiled.negativePromptEn);
    }
    setActiveTab("editor");
  };

  return (
    <Card>
      <CardHeader className="pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">ตัวแก้ไขพรอมต์ (Prompt Editor)</CardTitle>
            <CardDescription>
              รองรับทั้งภาษาไทยและภาษาอังกฤษ พร้อมแยกเก็บต้นฉบับและพรอมต์ที่ปรับปรุงแล้ว
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyPrompt}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "คัดลอกแล้ว" : "คัดลอก"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSaveToHistory}
            >
              <Save className="h-3.5 w-3.5" />
              {savedNotice ? "บันทึกแล้ว" : "บันทึกประวัติ"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAssistantNotice(null);
                setErrorMessage(null);
                onClearAll();
              }}
            >
              <Eraser className="h-3.5 w-3.5" />
              ล้าง
            </Button>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("editor")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "editor"
                ? "bg-blue-600/20 text-blue-300 border border-blue-500/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            ตัวแก้ไขหลัก
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("structure")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "structure"
                ? "bg-blue-600/20 text-blue-300 border border-blue-500/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            โครงสร้าง 10 ส่วน
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("templates")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "templates"
                ? "bg-blue-600/20 text-blue-300 border border-blue-500/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <BookTemplate className="h-3.5 w-3.5" />
            แม่แบบ ({PROMPT_TEMPLATES.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === "history"
                ? "bg-blue-600/20 text-blue-300 border border-blue-500/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            ประวัติ &amp; รายการโปรด ({savedPrompts?.length ?? 0})
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {activeTab === "editor" && (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor="prompt-th"
                className="text-xs font-medium text-slate-300"
              >
                พรอมต์ภาษาไทยต้นฉบับ (Original Thai Prompt)
              </label>
              <textarea
                id="prompt-th"
                rows={3}
                value={promptTh}
                onChange={(e) => onChangePromptTh(e.target.value)}
                placeholder="อธิบายฉาก ตัวละคร แสง และบรรยากาศที่ต้องการเป็นภาษาไทย..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950/90 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="prompt-en"
                className="text-xs font-medium text-slate-300"
              >
                พรอมต์ภาษาอังกฤษต้นฉบับ (Original English Prompt)
              </label>
              <textarea
                id="prompt-en"
                rows={2}
                value={promptEn}
                onChange={(e) => onChangePromptEn(e.target.value)}
                placeholder="Optional direct English video description..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950/90 p-3 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
            </div>

            {/* Prompt Assistant Action Bar */}
            <div className="rounded-xl border border-blue-500/25 bg-blue-950/15 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-blue-200">
                  ผู้ช่วยปรับปรุงพรอมต์ด้วย Gemini API
                </p>
                <p className="text-[11px] text-slate-400">
                  แปลงคำอธิบายไทยเป็นพรอมต์อังกฤษระดับมืออาชีพ คงความหมายเดิม และแยกเก็บต้นฉบับไว้ต่างหาก
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={enhancing}
                onClick={handleEnhance}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {enhancing ? "กำลังประมวลผล..." : "ปรับปรุงพรอมต์"}
              </Button>
            </div>

            {assistantNotice && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 p-3 flex items-start gap-2 text-xs text-amber-200">
                <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{assistantNotice}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="prompt-enhanced-en"
                  className="text-xs font-medium text-blue-300"
                >
                  พรอมต์ภาษาอังกฤษที่ปรับปรุงแล้ว (Enhanced English Prompt — แก้ไขได้ก่อนสร้าง)
                </label>
                <Badge variant="default">AI Input (EN)</Badge>
              </div>
              <textarea
                id="prompt-enhanced-en"
                rows={3}
                value={enhancedPromptEn}
                onChange={(e) => onChangeEnhancedPromptEn(e.target.value)}
                placeholder="ผลลัพธ์พรอมต์ภาษาอังกฤษระดับมืออาชีพจะแสดงที่นี่ และคุณสามารถแก้ไขเพิ่มเติมได้ก่อนส่งสร้างวิดีโอ..."
                className="w-full rounded-lg border border-blue-500/40 bg-slate-950/90 p-3 text-xs font-mono text-blue-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="prompt-negative-en"
                className="text-xs font-medium text-slate-300"
              >
                คำสั่งสิ่งที่ไม่ต้องการ (Negative Prompt — ภาษาอังกฤษ)
              </label>
              <input
                id="prompt-negative-en"
                type="text"
                value={negativePromptEn}
                onChange={(e) => onChangeNegativePromptEn(e.target.value)}
                placeholder="blurry, distorted limbs, watermark, text overlay, flicker"
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-xs font-mono text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </>
        )}

        {activeTab === "structure" && (
          <div className="space-y-4">
            <p className="text-xs text-slate-400">
              กรอกรายละเอียดทั้ง 10 ส่วนเป็นภาษาอังกฤษ แล้วกดประกอบเพื่อสร้างพรอมต์แบบมีโครงสร้าง
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STRUCTURE_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1">
                  <label
                    htmlFor={`struct-${field.key}`}
                    className="text-xs font-medium text-slate-300"
                  >
                    {field.labelTh}
                  </label>
                  <input
                    id={`struct-${field.key}`}
                    type="text"
                    value={structure[field.key]}
                    onChange={(e) =>
                      onChangeStructure({
                        ...structure,
                        [field.key]: e.target.value,
                      })
                    }
                    placeholder={field.placeholderEn}
                    className="w-full h-9 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" size="sm" onClick={handleCompileStructure}>
                <Sparkles className="h-3.5 w-3.5" />
                ประกอบโครงสร้างเป็นพรอมต์อังกฤษ
              </Button>
            </div>
          </div>
        )}

        {activeTab === "templates" && (
          <div className="space-y-3">
            {PROMPT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-white">
                      {tpl.nameTh}
                    </h4>
                    <Badge variant="secondary">{tpl.categoryTh}</Badge>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleApplyTemplate(tpl)}
                  >
                    ใช้แม่แบบนี้
                  </Button>
                </div>
                <p className="text-xs text-slate-300">{tpl.promptTh}</p>
                <p className="text-[11px] font-mono text-slate-500 line-clamp-2">
                  {tpl.promptEn}
                </p>
              </div>
            ))}
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                บันทึกไว้ในเครื่อง (IndexedDB)
              </span>
              <Button
                type="button"
                variant={favoritesOnly ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setFavoritesOnly((v) => !v)}
              >
                <Star className="h-3.5 w-3.5" />
                เฉพาะรายการโปรด
              </Button>
            </div>

            {visibleHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-xs text-slate-400">
                {favoritesOnly
                  ? "ยังไม่มีพรอมต์ในรายการโปรด"
                  : "ยังไม่มีประวัติพรอมต์ที่บันทึกไว้"}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {visibleHistory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-slate-100 line-clamp-2">
                        {item.promptTh || item.enhancedPromptEn || item.promptEn}
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="สลับรายการโปรด"
                          onClick={() => void handleToggleFavorite(item)}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              item.isFavorite
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-500"
                            }`}
                          />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-red-400"
                          aria-label="ลบประวัติพรอมต์"
                          onClick={() => void db.prompts.delete(item.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 font-mono">
                        {new Date(item.createdAt).toLocaleString("th-TH")}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 text-xs"
                        onClick={() => handleLoadHistoryItem(item)}
                      >
                        นำมาใช้งาน
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
