"use client";

import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  AudioLines,
  Check,
  Download,
  Edit3,
  Film,
  FolderKanban,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AudioView } from "@/features/audio/audio-view";
import { cn } from "@/lib/utils";
import {
  createProject,
  db,
  deleteGenerationRecord,
  deleteProjectCascade,
  renameGenerationRecord,
} from "@/lib/db/database";
import { logAndFormatError } from "@/lib/errors/studio-error";
import { ASPECT_RATIO_OPTIONS } from "@/config/studio-config";
import type { AspectRatio, GenerationStatus } from "@/types/studio";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

const STATUS_TEXT_TH: Record<GenerationStatus, string> = {
  waiting: "รอส่ง",
  queued: "อยู่ในคิว",
  processing: "กำลังสร้าง",
  completed: "เสร็จสมบูรณ์",
  failed: "ไม่สำเร็จ",
  cancelled: "ยกเลิก",
};

export function LibraryView() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "audio" ? "audio" : "media";
  const [libraryTab, setLibraryTab] = React.useState<"media" | "audio">(
    initialTab
  );
  const projects = useLiveQuery(
    () => db.projects.orderBy("updatedAt").reverse().toArray(),
    []
  );
  const generations = useLiveQuery(
    () => db.generations.orderBy("createdAt").reverse().toArray(),
    []
  );

  const [searchQuery, setSearchQuery] = React.useState("");
  const [ratioFilter, setRatioFilter] = React.useState<AspectRatio | "all">(
    "all"
  );
  const [statusFilter, setStatusFilter] = React.useState<
    GenerationStatus | "all"
  >("all");
  const [quickName, setQuickName] = React.useState("");
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = React.useState<
    string | null
  >(null);
  const [confirmDeleteGenId, setConfirmDeleteGenId] = React.useState<
    string | null
  >(null);
  const [renamingGenId, setRenamingGenId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState("");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const filteredProjects = React.useMemo(() => {
    if (!projects) return [];
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesRatio =
        ratioFilter === "all" || p.aspectRatio === ratioFilter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchesRatio && matchesQuery;
    });
  }, [projects, searchQuery, ratioFilter]);

  const filteredGenerations = React.useMemo(() => {
    if (!generations) return [];
    const q = searchQuery.trim().toLowerCase();
    return generations.filter((g) => {
      const matchesRatio =
        ratioFilter === "all" || g.aspectRatio === ratioFilter;
      const matchesStatus =
        statusFilter === "all" || g.status === statusFilter;
      const matchesQuery =
        !q ||
        (g.title ?? "").toLowerCase().includes(q) ||
        (g.promptTh ?? "").toLowerCase().includes(q) ||
        (g.enhancedPromptEn ?? "").toLowerCase().includes(q) ||
        g.promptEn.toLowerCase().includes(q) ||
        (g.requestId ?? "").toLowerCase().includes(q);
      return matchesRatio && matchesStatus && matchesQuery;
    });
  }, [generations, searchQuery, ratioFilter, statusFilter]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) return;
    setErrorMessage(null);
    try {
      await createProject({
        name: quickName,
        description: "",
        aspectRatio: "16:9",
      });
      setQuickName("");
    } catch (err) {
      const formatted = logAndFormatError(
        "LibraryView.quickAddProject",
        err,
        "ไม่สามารถสร้างโปรเจกต์ใหม่ได้ กรุณาลองอีกครั้ง"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleDeleteProject = async (id: string) => {
    setErrorMessage(null);
    try {
      await deleteProjectCascade(id);
      setConfirmDeleteProjectId(null);
    } catch (err) {
      const formatted = logAndFormatError(
        "LibraryView.deleteProject",
        err,
        "ไม่สามารถลบโปรเจกต์ได้ กรุณาลองอีกครั้ง"
      );
      setErrorMessage(formatted.userMessageTh);
    }
  };

  const handleSaveRenameGen = async (id: string) => {
    if (!renameDraft.trim()) return;
    await renameGenerationRecord(id, renameDraft.trim());
    setRenamingGenId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <FolderKanban className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              คลังผลงาน
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              จัดการโปรเจกต์ในเครื่อง เล่นวิดีโอที่สร้างเสร็จ และดาวน์โหลดไฟล์ MP4 เก็บไว้ในเครื่อง
            </p>
          </div>
        </div>
        <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            placeholder="ระบุชื่อโปรเจกต์ใหม่..."
            className="h-9 rounded-lg border border-slate-700 bg-slate-950/90 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <Button type="submit" size="sm">
            <Plus className="h-4 w-4" />
            สร้างโปรเจกต์
          </Button>
        </form>
      </div>

      {/* Consolidated Library Section Tabs (โปรเจกต์และวิดีโอ | เสียง) */}
      <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#0F141E] p-1 gap-1">
        <button
          type="button"
          onClick={() => setLibraryTab("media")}
          className={cn(
            "h-9 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer",
            libraryTab === "media"
              ? "bg-sky-300/15 border border-sky-300/35 text-sky-200"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          )}
        >
          <Film className="h-3.5 w-3.5" />
          โปรเจกต์และวิดีโอ
        </button>
        <button
          type="button"
          onClick={() => setLibraryTab("audio")}
          className={cn(
            "h-9 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer",
            libraryTab === "audio"
              ? "bg-sky-300/15 border border-sky-300/35 text-sky-200"
              : "text-slate-400 hover:text-slate-200 border border-transparent"
          )}
        >
          <AudioLines className="h-3.5 w-3.5" />
          เสียง
        </button>
      </div>

      {libraryTab === "audio" ? (
        <AudioView />
      ) : (
      <>
      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อโปรเจกต์ พรอมต์ หรือ Request ID..."
            className="w-full h-10 rounded-lg border border-slate-700 bg-slate-900/90 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          aria-label="กรองตามอัตราส่วนภาพ"
          value={ratioFilter}
          onChange={(e) =>
            setRatioFilter(e.target.value as AspectRatio | "all")
          }
          className="h-10 rounded-lg border border-slate-700 bg-slate-900/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">ทุกอัตราส่วนภาพ</option>
          {ASPECT_RATIO_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.value}
            </option>
          ))}
        </select>
        <select
          aria-label="กรองตามสถานะงาน"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as GenerationStatus | "all")
          }
          className="h-10 rounded-lg border border-slate-700 bg-slate-900/90 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">ทุกสถานะวิดีโอ</option>
          <option value="completed">เสร็จสมบูรณ์</option>
          <option value="processing">กำลังสร้าง</option>
          <option value="queued">อยู่ในคิว</option>
          <option value="failed">ไม่สำเร็จ</option>
        </select>
      </div>

      {errorMessage && <p className="text-xs text-red-400">{errorMessage}</p>}

      {/* Generated Videos */}
      <Card>
        <CardHeader>
          <CardTitle>รายการวิดีโอที่สร้าง ({filteredGenerations.length})</CardTitle>
          <CardDescription>
            ลิงก์วิดีโอจากผู้ให้บริการคลาวด์อาจหมดอายุได้ — แนะนำให้กดดาวน์โหลดไฟล์ MP4 ต้นฉบับเก็บไว้ในเครื่องเสมอ
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-amber-500/25 bg-amber-950/15 p-3 flex items-start gap-2 text-xs text-amber-200/90">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              หมายเหตุการจัดเก็บ: URL วิดีโอระยะไกลจาก fal.ai ไม่ถือเป็นการจัดเก็บถาวร
              กรุณาดาวน์โหลดไฟล์ MP4 ลงคอมพิวเตอร์ของคุณเพื่อเก็บไว้ใช้งานระยะยาว
            </span>
          </div>

          {filteredGenerations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-8 text-center space-y-2.5">
              <div className="mx-auto h-12 w-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                <Film className="h-6 w-6 text-slate-500" />
              </div>
              <p className="text-sm font-medium text-slate-300">
                ยังไม่มีรายการวิดีโอในคลังผลงาน
              </p>
              <p className="text-xs text-slate-500">
                สร้างวิดีโอจากหน้า &ldquo;สร้างวิดีโอ&rdquo; เพื่อเล่นและดาวน์โหลดไฟล์ MP4 จริงที่นี่
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredGenerations.map((gen) => (
                <div
                  key={gen.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="aspect-video rounded-lg bg-[#050811] border border-slate-800 overflow-hidden flex items-center justify-center">
                      {gen.status === "completed" && gen.videoUrl ? (
                        <video
                          controls
                          playsInline
                          src={gen.videoUrl}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-center p-4 space-y-1">
                          <Film className="h-6 w-6 text-slate-600 mx-auto" />
                          <p className="text-xs text-slate-500">
                            {STATUS_TEXT_TH[gen.status]}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      {renamingGenId === gen.id ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="flex-1 h-8 rounded-md border border-blue-500 bg-slate-950 px-2 text-xs text-slate-100"
                          />
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 px-2"
                            onClick={() => void handleSaveRenameGen(gen.id)}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2"
                            onClick={() => setRenamingGenId(null)}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <h3 className="text-sm font-semibold text-white truncate">
                          {gen.title || gen.promptTh || gen.enhancedPromptEn || gen.promptEn}
                        </h3>
                      )}
                      <Badge
                        variant={
                          gen.status === "completed"
                            ? "success"
                            : gen.status === "failed"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {STATUS_TEXT_TH[gen.status]}
                      </Badge>
                    </div>

                    {gen.promptTh && (
                      <p className="text-xs text-slate-300 line-clamp-2">
                        <span className="text-slate-500">ไทย: </span>
                        {gen.promptTh}
                      </p>
                    )}
                    <p className="text-[11px] font-mono text-slate-400 line-clamp-2">
                      {gen.enhancedPromptEn || gen.promptEn}
                    </p>

                    <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-400 font-mono">
                      <Badge variant="secondary">
                        {gen.modelName || gen.modelId}
                      </Badge>
                      <Badge variant="secondary">{gen.resolution}</Badge>
                      <Badge variant="secondary">{gen.durationSeconds}s</Badge>
                      {gen.requestId && (
                        <span className="text-slate-500 truncate max-w-full">
                          ID: {gen.requestId}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {new Date(gen.createdAt).toLocaleString("th-TH")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                    <div>
                      {gen.status === "completed" && gen.videoUrl && (
                        <a
                          href={gen.videoUrl}
                          download={`${gen.title || gen.id}.mp4`}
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

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setRenamingGenId(gen.id);
                          setRenameDraft(gen.title || "");
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        เปลี่ยนชื่อ
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteGenId(gen.id)}
                        className="text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบ
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Local Projects */}
      <Card>
        <CardHeader>
          <CardTitle>โปรเจกต์ในเครื่อง ({filteredProjects.length})</CardTitle>
          <CardDescription>
            ข้อมูลโปรเจกต์ทั้งหมดจัดเก็บแบบ Local-First ใน IndexedDB
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-8 text-center text-sm text-slate-400">
              {searchQuery || ratioFilter !== "all"
                ? "ไม่พบโปรเจกต์ที่ตรงกับเงื่อนไขการค้นหา"
                : "ยังไม่มีโปรเจกต์ในเครื่อง — สร้างโปรเจกต์แรกด้านบนได้เลย"}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white truncate">
                        {project.name}
                      </h3>
                      <Badge variant="secondary">{project.aspectRatio}</Badge>
                    </div>
                    {project.description && (
                      <p className="text-xs text-slate-400 mt-1.5">
                        {project.description}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-2 font-mono">
                      {new Date(project.updatedAt).toLocaleString("th-TH")}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDeleteProjectId(project.id)}
                      className="text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบ
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      {/* 2-Step Confirmation Modal: Delete Video Record */}
      <ConfirmDialog
        open={Boolean(confirmDeleteGenId)}
        title="ยืนยันการลบรายการวิดีโอ?"
        description="รายการวิดีโอนี้จะถูกลบออกจากคลังผลงานในเครื่องอย่างถาวร และไม่สามารถกู้คืนได้"
        confirmLabel="ยืนยันการลบ"
        onConfirm={async () => {
          if (!confirmDeleteGenId) return;
          await deleteGenerationRecord(confirmDeleteGenId);
          setConfirmDeleteGenId(null);
        }}
        onCancel={() => setConfirmDeleteGenId(null)}
      />

      {/* 2-Step Confirmation Modal: Delete Project */}
      <ConfirmDialog
        open={Boolean(confirmDeleteProjectId)}
        title="ยืนยันการลบโปรเจกต์?"
        description={`โปรเจกต์ "${projects?.find((p) => p.id === confirmDeleteProjectId)?.name ?? ""}" รวมถึงฉากและไฟล์สื่อที่เกี่ยวข้องทั้งหมดจะถูกลบอย่างถาวร`}
        confirmLabel="ยืนยันลบโปรเจกต์"
        onConfirm={async () => {
          if (!confirmDeleteProjectId) return;
          await handleDeleteProject(confirmDeleteProjectId);
        }}
        onCancel={() => setConfirmDeleteProjectId(null)}
      />
      </>
      )}
    </div>
  );
}
