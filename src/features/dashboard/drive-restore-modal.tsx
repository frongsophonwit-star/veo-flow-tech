"use client";

import * as React from "react";
import {
  Cloud,
  CloudDownload,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { requestGoogleDriveAccessToken } from "@/lib/drive/drive-auth";
import {
  deleteDriveBackup,
  DriveAuthExpiredError,
  listDriveBackups,
  restoreProjectFromDrive,
  type DriveBackupSummary,
} from "@/lib/drive/drive-sync";
import { Button } from "@/components/ui/button";

interface DriveRestoreModalProps {
  open: boolean;
  onClose: () => void;
  onRestored: (projectId: string) => void;
}

function formatThaiDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString("th-TH", {
      day: "numeric",
      month: "short",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function DriveRestoreModal({
  open,
  onClose,
  onRestored,
}: DriveRestoreModalProps) {
  const [backups, setBackups] = React.useState<DriveBackupSummary[]>([]);
  const [loadingList, setLoadingList] = React.useState(false);
  const [connectedToken, setConnectedToken] = React.useState<string | null>(
    null
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = React.useState(false);

  const [restoringId, setRestoringId] = React.useState<string | null>(null);
  const [restorePct, setRestorePct] = React.useState(0);
  const [restoreStage, setRestoreStage] = React.useState("");

  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(
    null
  );
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const loadBackups = React.useCallback(async (forcePrompt = false) => {
    setErrorMsg(null);
    setNeedsReconnect(false);
    setLoadingList(true);
    try {
      const token = await requestGoogleDriveAccessToken(forcePrompt);
      setConnectedToken(token);
      const list = await listDriveBackups(token);
      setBackups(list);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsReconnect(true);
        setConnectedToken(null);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "ไม่สามารถเชื่อมต่อ Google Drive ได้"
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    void loadBackups(false);
  }, [open, loadBackups]);

  if (!open) return null;

  const handleRestore = async (item: DriveBackupSummary) => {
    setErrorMsg(null);
    setNeedsReconnect(false);
    setRestoringId(item.folderId);
    setRestorePct(5);
    setRestoreStage("กำลังเตรียมดาวน์โหลด...");

    try {
      const token = connectedToken ?? (await requestGoogleDriveAccessToken());
      setConnectedToken(token);
      const restored = await restoreProjectFromDrive(
        item.folderId,
        token,
        (pct, stage) => {
          setRestorePct(pct);
          setRestoreStage(stage);
        }
      );
      onRestored(restored.id);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsReconnect(true);
        setConnectedToken(null);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "ไม่สามารถดึงโปรเจกต์จาก Google Drive ได้"
      );
    } finally {
      setRestoringId(null);
      setRestorePct(0);
      setRestoreStage("");
    }
  };

  const handleDeleteBackup = async (folderId: string) => {
    setErrorMsg(null);
    setDeletingId(folderId);
    try {
      const token = connectedToken ?? (await requestGoogleDriveAccessToken());
      setConnectedToken(token);
      await deleteDriveBackup(folderId, token);
      setBackups((prev) => prev.filter((b) => b.folderId !== folderId));
      setConfirmDeleteId(null);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsReconnect(true);
        setConnectedToken(null);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "ไม่สามารถลบข้อมูลสำรองบน Google Drive ได้"
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-restore-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => !restoringId && onClose()}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-700/90 bg-[#0B1222] shadow-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700 shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-blue-500/15 border border-blue-500/35 flex items-center justify-center shrink-0">
              <Cloud className="h-5 w-5 text-blue-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="drive-restore-title"
                className="text-base font-semibold text-white"
              >
                ดึงโปรเจกต์จาก Google Drive
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                โฟลเดอร์ <code className="font-mono text-cyan-300">VEO FLOW Backups</code> ใน Google Drive ส่วนตัวของคุณ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={loadingList || Boolean(restoringId)}
              onClick={() => void loadBackups(false)}
              aria-label="รีเฟรชรายการ"
              title="รีเฟรชรายการ"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`}
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={Boolean(restoringId)}
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Active Restore Progress */}
        {restoringId && (
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-3 space-y-2 shrink-0">
            <div className="flex items-center justify-between text-xs text-cyan-200">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {restoreStage || "กำลังดาวน์โหลดโปรเจกต์..."}
              </span>
              <span className="font-mono">{restorePct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-500 transition-all duration-150"
                style={{ width: `${Math.max(5, restorePct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Error / Reconnect Banner */}
        {errorMsg && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-3 space-y-2 text-xs text-rose-200 shrink-0">
            <p>{errorMsg}</p>
            {needsReconnect && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void loadBackups(true)}
              >
                เชื่อมต่อ Google Drive ใหม่อีกครั้ง
              </Button>
            )}
          </div>
        )}

        {/* Backup List */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-0.5">
          {loadingList ? (
            <div className="py-10 text-center space-y-2 text-xs text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-blue-400 mx-auto" />
              <p>กำลังเชื่อมต่อและอ่านรายการจาก Google Drive...</p>
            </div>
          ) : backups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-8 px-4 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-300">
                ยังไม่มีโปรเจกต์สำรองใน Google Drive
              </p>
              <p className="text-xs text-slate-500">
                เปิดโปรเจกต์ในหน้าตัดต่อแล้วกดปุ่ม &ldquo;สำรองลง Drive&rdquo; เพื่อซิงก์ข้ามเครื่องได้ฟรี
              </p>
            </div>
          ) : (
            backups.map((item) => {
              const isBusy =
                restoringId === item.folderId || deletingId === item.folderId;
              return (
                <div
                  key={item.folderId}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      สำรองล่าสุด: {formatThaiDateTime(item.updatedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      disabled={Boolean(restoringId) || isBusy}
                      onClick={() => void handleRestore(item)}
                      className="min-h-[38px] bg-blue-600 hover:bg-blue-500 text-white text-xs"
                    >
                      <CloudDownload className="h-3.5 w-3.5" />
                      ดาวน์โหลดมาตัดต่อ
                    </Button>

                    {confirmDeleteId === item.folderId ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleDeleteBackup(item.folderId)}
                        >
                          {deletingId === item.folderId
                            ? "กำลังลบ..."
                            : "ยืนยันลบ"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          ยกเลิก
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={Boolean(restoringId) || isBusy}
                        onClick={() => setConfirmDeleteId(item.folderId)}
                        className="text-slate-400 hover:text-rose-400 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบสำรอง
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
