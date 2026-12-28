"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clapperboard,
  Film,
  FolderOpen,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import { NAV_ITEMS } from "./nav-items";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AccountMenu } from "@/components/auth/account-menu";
import { useAuth } from "@/components/auth/auth-provider";

const MOBILE_BOTTOM_TABS = [
  { href: "/", label: "หน้าหลัก", icon: LayoutDashboard, primary: false },
  { href: "/editor", label: "ตัดต่อ", icon: Film, primary: true },
  { href: "/studio", label: "AI สร้างคลิป", icon: Sparkles, primary: false },
  { href: "/library", label: "คลัง", icon: FolderOpen, primary: false },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { user } = useAuth();
  const isOwner = user?.role === "owner";
  const [collapsed, setCollapsed] = React.useState(false);

  const visibleSidebarItems = React.useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        // Consolidate Audio into /library and Motion into /studio (routes remain accessible directly)
        if (item.href === "/audio" || item.href === "/motion") return false;
        if (!isOwner && (item.href === "/models" || item.href === "/settings")) {
          return false;
        }
        return true;
      }),
    [isOwner]
  );

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const isEditorRoute =
    pathname === "/editor" || pathname.startsWith("/editor/");

  if (isEditorRoute) {
    return (
      <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#080B11] text-slate-100">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080B11] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label={t.nav.primaryNavigation}
        className={cn(
          "hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-white/[0.08] bg-[#0B0F18]/95 backdrop-blur-xl transition-[width] duration-200 shrink-0",
          collapsed ? "w-[76px]" : "w-64"
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-white/[0.08]">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60 rounded-md"
          >
            <div className="h-9 w-9 rounded-lg bg-sky-300/15 border border-sky-300/30 flex items-center justify-center shrink-0">
              <Clapperboard className="h-5 w-5 text-sky-300" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-wider text-white truncate">
                  {t.brand.name}
                </div>
                <div className="text-[11px] text-sky-300/80 font-medium truncate">
                  {t.brand.owner} · {t.brand.edition}
                </div>
              </div>
            )}
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleSidebarItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const label = t.nav[item.key];
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-sky-300/12 text-sky-200 border border-sky-300/30"
                    : "text-slate-400 border border-transparent hover:bg-white/[0.04] hover:text-slate-100",
                  collapsed && "justify-center px-0"
                )}
              >
                <Icon
                  className={cn(
                    "h-4.5 w-4.5 shrink-0",
                    active ? "text-sky-300" : "text-slate-400"
                  )}
                />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2">
          {!collapsed && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="truncate">{t.status.localFirstReady}</span>
            </div>
          )}
          <div className="flex items-center justify-end">
            <Button
              type="button"
              variant="ghost"
              size={collapsed ? "icon" : "sm"}
              onClick={() => setCollapsed((c) => !c)}
              aria-label={
                collapsed ? t.nav.expandSidebar : t.nav.collapseSidebar
              }
              title={collapsed ? t.nav.expandSidebar : t.nav.collapseSidebar}
              className={cn(!collapsed && "w-full justify-between text-xs")}
            >
              {!collapsed && <span>{t.nav.collapseSidebar}</span>}
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Context Header */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-white/[0.08] bg-[#0D111A]/80 backdrop-blur-xl px-3.5 sm:px-4 lg:px-8 flex items-center justify-between gap-2">
          {/* Mobile Brand (never truncates) */}
          <Link
            href="/"
            className="flex items-center gap-2 lg:hidden shrink-0"
          >
            <div className="h-8 w-8 rounded-lg bg-sky-300/15 border border-sky-300/30 flex items-center justify-center shrink-0">
              <Clapperboard className="h-4 w-4 text-sky-300" />
            </div>
            <span className="text-sm font-bold tracking-wider text-white shrink-0 whitespace-nowrap">
              VEO FLOW
            </span>
          </Link>

          {/* Desktop Subtle Status Dot */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400/90" />
            <span>{t.status.offlineCapable}</span>
          </div>

          {/* Mobile Right Controls: Owner Settings Icon + Account/Owner */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            {isOwner && (
              <Link
                href="/settings"
                aria-label="ตั้งค่า"
                title="ตั้งค่า"
                className={cn(
                  "inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors shrink-0",
                  isActive("/settings")
                    ? "border-blue-500/40 bg-blue-600/20 text-blue-300"
                    : "border-slate-800 bg-slate-900/80 text-slate-300 hover:bg-slate-800 hover:text-white"
                )}
              >
                <Settings className="h-4 w-4" />
              </Link>
            )}
            <AccountMenu compact />
          </div>

          {/* Desktop Right Controls */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <Link
              href="/studio"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-950/50 h-8 px-3 text-xs font-medium transition-all"
            >
              {t.common.openStudio}
            </Link>
            <AccountMenu />
          </div>
        </header>

        {/* Active Page Canvas */}
        <main className="flex-1 px-4 py-4 lg:px-8 lg:py-7 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (4 Crisp Tabs — Midnight Ice Glass) */}
      <nav
        aria-label={t.nav.mobileNavigation}
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-white/[0.08] bg-[#0D111A]/88 backdrop-blur-xl px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = isActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap",
                  active
                    ? "text-sky-300"
                    : tab.primary
                      ? "text-sky-200/90"
                      : "text-slate-400 hover:text-slate-200"
                )}
              >
                {tab.primary ? (
                  <span className="inline-flex items-center justify-center h-6 w-11 rounded-full bg-sky-300/20 border border-sky-300/40 text-sky-200">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                )}
                <span className="whitespace-nowrap leading-none">
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
