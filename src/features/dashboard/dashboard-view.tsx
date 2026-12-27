"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  CloudDownload,
  Film,
  LogIn,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DriveRestoreModal } from "./drive-restore-modal";
import {
  createEditorProject,
  db,
  updateEditorProject,
} from "@/lib/db/database";
import { isQuotaExceededError } from "@/lib/video/media-helpers";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

const DB_CREATE_TIMEOUT_MS = 4000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error("INDEXEDDB_TIMEOUT"));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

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
  const { user, loading: authLoading, isFirebaseConfigured, signIn } = useAuth();
  const [creating, setCreating] = React.useState(false);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const [showRecoveryAction, setShowRecoveryAction] = React.useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [resettingCache, setResettingCache] = React.useState(false);
  const [driveModalOpen, setDriveModalOpen] = React.useState(false);

  const showToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Load lightweight project metadata only (strip video/image Blobs to keep Home fast)
  const recentEditorProjects = useLiveQuery(
    async () => {
      if (typeof window === "undefined") return [];
      try {
        const list = await db.editorProjects
          .orderBy("updatedAt")
          .reverse()
          .limit(6)
          .toArray();
        return list.map((p) => ({
          id: p.id,
          name: p.name,
          aspectRatio: p.aspectRatio,
          updatedAt: p.updatedAt,
          shotCount: p.shots?.length ?? 0,
        }));
      } catch {
        return [];
      }
    },
    []
  );

  const handleCreateEditorProject = async () => {
    if (creating) return;
    setCreating(true);
    setShowRecoveryAction(false);

    try {
      await withTimeout(
        createEditorProject({ aspectRatio: "16:9" }),
        DB_CREATE_TIMEOUT_MS
      );
      router.push("/editor");
    } catch (err) {
      const isQuota = isQuotaExceededError(err);
      const fallbackMsg = isQuota
        ? "พื้นที่เก็บข้อมูลในเครื่องเต็ม กำลังเปิดห้องตัดต่อแบบฉุกเฉิน..."
        : "ฐานข้อมูลในเครื่องตอบสนองช้า กำลังเปิดห้องตัดต่อแบบฉุกเฉิน...";
      showToast(fallbackMsg);
      setShowRecoveryAction(true);
      // Navigate to /editor anyway so the user is never blocked
      router.push("/editor");
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEditorProject = async (projectId: string) => {
    try {
      await withTimeout(updateEditorProject(projectId, {}), 2000);
    } catch {
      // Navigate to editor even if timestamp touch times out or fails
    }
    router.push("/editor");
  };

  const handleClearStuckCache = async () => {
    setResettingCache(true);
    try {
      await withTimeout(db.editorProjects.clear(), 4000);
      setConfirmResetOpen(false);
      setShowRecoveryAction(false);
      showToast("ล้างข้อมูลค้างในเครื่องเรียบร้อยแล้ว");
    } catch {
      setConfirmResetOpen(false);
      showToast("ไม่สามารถล้างข้อมูลได้ กรุณาปิดแท็บอื่นแล้วลองใหม่");
    } finally {
      setResettingCache(false);
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6 max-w-5xl mx-auto">
      {/* Prominent Non-Blocking Google Sign-In Banner for Guests */}
      {!user && (
        <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-[#0B162C] via-[#0E1B33] to-cyan-950/30 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
              <LogIn className="h-4.5 w-4.5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white leading-snug">
                เข้าสู่ระบบด้วย Google เพื่อบันทึกสิทธิ์และเชื่อมต่อ API Key ส่วนตัว
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                หรือใช้งานตัดต่อบนเครื่องต่อได้ทันทีโดยไม่ต้องล็อกอิน
              </p>
            </div>
          </div>
          <Button
            type="button"
            disabled={authLoading}
            onClick={() => {
              if (!isFirebaseConfigured) {
                showToast("ยังไม่ได้ตั้งค่า Firebase ใน .env.local — คุณยังใช้งานตัดต่อออฟไลน์ได้ทันที");
                return;
              }
              void signIn();
            }}
            className="min-h-[44px] w-full sm:w-auto shrink-0 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-semibold text-sm shadow-sm cursor-pointer"
          >
            <LogIn className="h-4 w-4 text-blue-600" />
            {authLoading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบด้วย Google"}
          </Button>
        </section>
      )}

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

        {showRecoveryAction && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-200 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              พบข้อมูลค้างในฐานข้อมูลเครื่อง
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
              className="h-8 text-xs border-rose-500/40 text-rose-200 hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              ล้างข้อมูลค้างในเครื่อง
            </Button>
          </div>
        )}
      </section>

      {/* Recent Projects */}
      <section className="space-y-3">
        <div className="space-y-1 px-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-slate-100">
              โปรเจกต์ล่าสุด
            </h2>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setDriveModalOpen(true)}
                className="h-8 px-2.5 text-xs border border-blue-500/35 bg-blue-950/30 hover:bg-blue-900/40 text-blue-200"
              >
                <CloudDownload className="h-3.5 w-3.5 text-cyan-400" />
                ดึงจาก Google Drive
              </Button>
              <Link
                href="/editor"
                className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
              >
                เปิดหน้าตัดต่อ →
              </Link>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            โปรเจกต์เก็บในเครื่องนี้เป็นหลัก · สามารถสำรองและดึงข้ามเครื่องฟรีผ่าน Google Drive ส่วนตัวของคุณ
          </p>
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
                      <span>{project.shotCount} ช็อต</span>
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

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-cyan-500/40 bg-[#0C1222]/95 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-cyan-100 shadow-2xl text-center"
        >
          {toastMessage}
        </div>
      )}

      {/* 2-Step Confirmation Modal: Clear Stuck Local Cache */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="ยืนยันล้างข้อมูลโปรเจกต์ที่ค้าง?"
        description="คำสั่งนี้จะล้างรายการโปรเจกต์ตัดต่อที่ค้างอยู่ใน IndexedDB บนอุปกรณ์นี้ เพื่อให้สามารถสร้างโปรเจกต์ใหม่ได้ตามปกติ"
        confirmLabel="ยืนยันล้างข้อมูลค้าง"
        loading={resettingCache}
        onConfirm={() => void handleClearStuckCache()}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Personal Google Drive Restore Modal / Bottom Sheet */}
      <DriveRestoreModal
        open={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        onRestored={() => {
          setDriveModalOpen(false);
          showToast("ดึงโปรเจกต์จาก Google Drive ลงเครื่องแล้ว");
          router.push("/editor");
        }}
      />
    </div>
  );
}
