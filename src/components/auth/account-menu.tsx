"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  KeyRound,
  LogIn,
  LogOut,
  Shield,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AccountMenuProps {
  compact?: boolean;
}

export function AccountMenu({ compact = false }: AccountMenuProps) {
  const {
    user,
    entitlements,
    loading,
    isFirebaseConfigured,
    authError,
    hasByokKeys,
    openByokModal,
    signIn,
    signOut,
    deleteAccount,
  } = useAuth();

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen]);

  const rolePill =
    entitlements.tier === "owner"
      ? { label: "Owner", cls: "bg-emerald-600/25 text-emerald-300 border-emerald-500/40" }
      : entitlements.tier === "pro"
        ? { label: "Pro", cls: "bg-cyan-600/25 text-cyan-200 border-cyan-500/40" }
        : { label: "Free", cls: "bg-slate-800 text-slate-300 border-slate-700" };

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const res = await deleteAccount(deleteConfirmText.trim());
      if (!res.ok) {
        setDeleteError(res.errorTh || "ไม่สามารถลบบัญชีได้");
        return;
      }
      setDeleteModalOpen(false);
      setDeleteConfirmText("");
      setMenuOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  if (!user) {
    return (
      <div ref={containerRef} className="relative">
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            if (!isFirebaseConfigured) {
              setMenuOpen((v) => !v);
            } else {
              void signIn();
            }
          }}
          className={cn(
            "rounded-md border border-[#2a303c] bg-[#1a1e27] hover:bg-[#232936] text-slate-200 font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
            compact ? "h-7 px-2 text-[11px]" : "h-8 px-3 text-xs"
          )}
        >
          <LogIn className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <span className="truncate">
            {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบด้วย Google"}
          </span>
        </button>

        {menuOpen && !isFirebaseConfigured && (
          <div className="absolute right-0 mt-1.5 z-50 w-72 rounded-xl border border-[#2d3442] bg-[#12151b]/98 backdrop-blur-md shadow-2xl p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-300">
                โหมดผู้เยี่ยมชม (Guest)
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="ปิดหน้าต่างบัญชี"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              ยังไม่ได้ตั้งค่า Firebase ใน <code className="font-mono text-cyan-300">.env.local</code>{" "}
              คุณยังสามารถตัดต่อออฟไลน์ในโหมดผู้เยี่ยมชมได้ทันที (ส่งออก 720p พร้อมลายน้ำ)
            </p>
            <div className="flex items-center justify-between pt-1 border-t border-[#242933]">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openByokModal();
                }}
                className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
              >
                จัดการ API Key (BYOK)
              </button>
              <Link
                href="/privacy"
                onClick={() => setMenuOpen(false)}
                className="text-[11px] text-slate-400 hover:text-slate-200"
              >
                นโยบายความเป็นส่วนตัว
              </Link>
            </div>
          </div>
        )}

        {authError && (
          <div className="absolute right-0 mt-1.5 z-50 w-64 rounded-lg border border-rose-500/40 bg-rose-950/95 p-2.5 text-[11px] text-rose-200 shadow-xl">
            {authError}
          </div>
        )}
      </div>
    );
  }

  const initials = (user.displayName || user.email || "U")
    .slice(0, 1)
    .toUpperCase();

  return (
    <>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className={cn(
            "rounded-md border border-[#2a303c] bg-[#1a1e27] hover:bg-[#232936] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0",
            compact ? "h-7 px-1.5 text-[11px]" : "h-8 px-2 text-xs"
          )}
        >
          {user.photoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.photoURL}
              alt={user.displayName}
              className="h-5 w-5 rounded-full object-cover shrink-0"
            />
          ) : (
            <span className="h-5 w-5 rounded-full bg-cyan-600/30 text-cyan-200 text-[10px] font-bold flex items-center justify-center shrink-0">
              {initials}
            </span>
          )}
          <span
            className={cn(
              "rounded border px-1.5 py-0.5 text-[9px] font-semibold leading-none",
              rolePill.cls
            )}
          >
            {rolePill.label}
          </span>
        </button>

        {menuOpen && (
          <div className="absolute right-0 mt-1.5 z-50 w-68 rounded-xl border border-[#2d3442] bg-[#12151b]/98 backdrop-blur-md shadow-2xl p-3 space-y-2.5 text-xs">
            <div className="space-y-1 border-b border-[#242933] pb-2.5">
              <div className="flex items-center gap-2">
                <UserIcon className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span className="font-semibold text-white truncate">
                  {user.displayName}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-slate-400">สิทธิ์ปัจจุบัน:</span>
                <span className="font-medium text-emerald-300">
                  {entitlements.badgeThai}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">เครดิต AI คงเหลือ:</span>
                <span className="font-mono text-cyan-300">
                  {user.role === "owner" ? "ไม่จำกัด (Owner)" : `${user.credits} เครดิต`}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openByokModal();
                }}
                className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-slate-200 hover:bg-[#1d222c] cursor-pointer text-left"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <KeyRound className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">จัดการ API Key (BYOK)</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[10px] shrink-0">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      hasByokKeys ? "bg-emerald-400" : "bg-slate-500"
                    )}
                  />
                  <span
                    className={
                      hasByokKeys ? "text-emerald-300" : "text-slate-400"
                    }
                  >
                    {hasByokKeys ? "เชื่อมต่อคีย์แล้ว" : "ยังไม่ใส่คีย์"}
                  </span>
                </span>
              </button>
              <Link
                href="/privacy"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#1d222c]"
              >
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                นโยบายความเป็นส่วนตัว (PDPA)
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void signOut();
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-slate-200 hover:bg-[#1d222c] cursor-pointer text-left"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-400" />
                ออกจากระบบ
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDeleteError(null);
                  setDeleteConfirmText("");
                  setDeleteModalOpen(true);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-rose-300 hover:bg-rose-950/35 cursor-pointer text-left"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ลบบัญชีถาวร
              </button>
            </div>
          </div>
        )}
      </div>

      {/* PDPA Permanent Account Deletion Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isDeleting && setDeleteModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#0B1222] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-white">
                  ยืนยันการลบบัญชีถาวร (PDPA)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  การลบบัญชีจะลบข้อมูลโปรไฟล์และเครดิตออกจากระบบ Firebase ถาวรและไม่สามารถกู้คืนได้
                  (ไฟล์วิดีโอในเครื่องของคุณจะไม่ได้รับผลกระทบ)
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">
                พิมพ์คำว่า <strong className="font-mono text-rose-300">DELETE</strong> เพื่อยืนยัน:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            {deleteError && (
              <p className="text-xs text-rose-300 bg-rose-950/35 border border-rose-500/30 rounded-lg px-3 py-2">
                {deleteError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={isDeleting}
                onClick={() => setDeleteModalOpen(false)}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isDeleting || deleteConfirmText.trim() !== "DELETE"}
                onClick={() => void handleConfirmDelete()}
              >
                {isDeleting ? "กำลังลบบัญชี..." : "ลบบัญชีถาวร"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
