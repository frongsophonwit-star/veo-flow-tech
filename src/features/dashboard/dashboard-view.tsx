"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ChevronRight,
  Clock,
  Film,
  Sparkles,
} from "lucide-react";
import {
  createEditorProject,
  db,
  updateEditorProject,
} from "@/lib/db/database";
import { logAndFormatError } from "@/lib/errors/studio-error";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function formatShortDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function DashboardView() {
  const router = useRouter();
  const [creating, setCreating] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const recentEditorProjects = useLiveQuery(
    () =>
      typeof window === "undefined"
        ? []
        : db.editorProjects.orderBy("updatedAt").reverse().limit(6).toArray(),
    []
  );

  const handleCreateEditorProject = async () => {
    if (creating) return;
    setCreating(true);
    setErrorMessage(null);
    try {
      await createEditorProject({ aspectRatio: "16:9" });
      router.push("/editor");
    } catch (err) {
      const formatted = logAndFormatError(
        "Dashboard.createEditorProject",
        err,
        "ไม่สามารถสร้างโปรเจกต์ตัดต่อใหม่ได้ กรุณาลองใหม่อีกครั้ง"
      );
      setErrorMessage(formatted.userMessageTh);
      setCreating(false);
    }
  };

  const handleOpenEditorProject = async (projectId: string) => {
    try {
      await updateEditorProject(projectId, {});
    } catch {
      // Navigate to editor even if timestamp touch fails
    }
    router.push("/editor");
  };

  return (
    <div className="space-y-5 lg:space-y-6 max-w-5xl mx-auto">
      {/* Top Action Area */}
      <section className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-slate-900/95 via-[#0C1426] to-blue-950/35 p-4 sm:p-6 space-y-3.5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            เริ่มตัดต่อวิดีโอของคุณ
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            ตัดต่อบนเครื่องได้ทันที หรือสร้างคลิปใหม่ด้วย AI
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <Button
            type="button"
            disabled={creating}
            onClick={handleCreateEditorProject}
            className="h-12 sm:h-11 px-5 text-sm font-semibold rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white shadow-lg shadow-blue-950/50 cursor-pointer"
          >
            <Film className="h-4.5 w-4.5" />
            {creating ? "กำลังสร้างโปรเจกต์..." : "+ สร้างโปรเจกต์ตัดต่อใหม่"}
          </Button>

          <Link href="/studio" className="sm:w-auto">
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto h-10 sm:h-11 px-4 text-xs sm:text-sm rounded-xl border border-slate-700/80 bg-slate-900/90 hover:bg-slate-800 text-slate-200"
            >
              <Sparkles className="h-4 w-4 text-cyan-400" />
              สร้างคลิปด้วย AI
            </Button>
          </Link>
        </div>

        {errorMessage && (
          <p className="text-xs text-red-400">{errorMessage}</p>
        )}
      </section>

      {/* Recent Projects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="text-sm sm:text-base font-semibold text-slate-100">
            โปรเจกต์ล่าสุด
          </h2>
          <Link
            href="/editor"
            className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
          >
            เปิดหน้าตัดต่อ →
          </Link>
        </div>

        {!recentEditorProjects || recentEditorProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-5 py-8 text-center space-y-2.5">
            <div className="mx-auto h-10 w-10 rounded-xl bg-slate-800/80 border border-slate-700/70 flex items-center justify-center">
              <Film className="h-5 w-5 text-blue-400" />
            </div>
            <p className="text-sm font-medium text-slate-200">
              ยังไม่มีโปรเจกต์ตัดต่อ
            </p>
            <p className="text-xs text-slate-400">
              แตะปุ่ม &ldquo;+ สร้างโปรเจกต์ตัดต่อใหม่&rdquo; ด้านบนเพื่อเริ่มตัดต่อได้ทันที
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {recentEditorProjects.map((project) => {
              const shotCount = project.shots?.length ?? 0;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => void handleOpenEditorProject(project.id)}
                  className="group text-left rounded-xl border border-slate-800/90 bg-slate-900/70 hover:bg-slate-900 hover:border-blue-500/40 px-3.5 py-3 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <div className="h-10 w-10 rounded-lg bg-blue-600/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                    <Film className="h-4.5 w-4.5 text-blue-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-100 truncate">
                        {project.name}
                      </h3>
                      <Badge
                        variant="secondary"
                        className="shrink-0 text-[10px] px-1.5 py-0"
                      >
                        {project.aspectRatio}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] text-slate-400 mt-1">
                      <span>{shotCount} ช็อต</span>
                      <span className="inline-flex items-center gap-1 text-slate-500 truncate">
                        <Clock className="h-3 w-3 shrink-0" />
                        {formatShortDate(project.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-blue-400 shrink-0 transition-colors" />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
