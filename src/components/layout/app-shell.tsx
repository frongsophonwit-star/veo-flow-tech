"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clapperboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import { NAV_ITEMS } from "./nav-items";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AccountMenu } from "@/components/auth/account-menu";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const primaryMobileItems = React.useMemo(
    () => NAV_ITEMS.filter((item) => item.primaryMobile),
    []
  );
  const secondaryMobileItems = React.useMemo(
    () => NAV_ITEMS.filter((item) => !item.primaryMobile),
    []
  );

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const isEditorRoute =
    pathname === "/editor" || pathname.startsWith("/editor/");

  if (isEditorRoute) {
    return (
      <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#0f1115] text-slate-100">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label={t.nav.primaryNavigation}
        className={cn(
          "hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-slate-800/80 bg-[#0A101E]/95 backdrop-blur-md transition-[width] duration-200 shrink-0",
          collapsed ? "w-[76px]" : "w-64"
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-slate-800/80">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
          >
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-md shadow-blue-950/60 shrink-0">
              <Clapperboard className="h-5 w-5 text-white" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-wider text-white truncate">
                  {t.brand.name}
                </div>
                <div className="text-[11px] text-blue-400/90 font-medium truncate">
                  {t.brand.owner} · {t.brand.edition}
                </div>
              </div>
            )}
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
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
                    ? "bg-blue-600/20 text-blue-300 border border-blue-500/30 shadow-sm shadow-blue-950/30"
                    : "text-slate-400 border border-transparent hover:bg-slate-800/60 hover:text-slate-100",
                  collapsed && "justify-center px-0"
                )}
              >
                <Icon
                  className={cn(
                    "h-4.5 w-4.5 shrink-0",
                    active ? "text-blue-400" : "text-slate-400"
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
        <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden min-w-0">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shrink-0">
              <Clapperboard className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold tracking-wider text-white truncate">
              {t.brand.name}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
            <Badge variant="success">{t.status.offlineCapable}</Badge>
            <Badge variant="warning">{t.status.providerNotConfigured}</Badge>
          </div>

          <div className="flex items-center gap-2">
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
        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-7 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Secondary Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/70 backdrop-blur-xs flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-slate-700 bg-[#0B1222] p-5 pb-8 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-100">
                {t.brand.name} — {t.nav.more}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t.nav.closeMenu}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {secondaryMobileItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition-colors",
                      active
                        ? "border-blue-500/40 bg-blue-600/20 text-blue-300"
                        : "border-slate-800 bg-slate-900/80 text-slate-300 hover:bg-slate-800"
                    )}
                  >
                    <Icon className="h-4 w-4 text-blue-400 shrink-0" />
                    <span className="truncate">{t.nav[item.key]}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label={t.nav.mobileNavigation}
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-slate-800/90 bg-[#0A101E]/95 backdrop-blur-md px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {primaryMobileItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors",
                  active ? "text-blue-400" : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Icon className="h-4.5 w-4.5" />
                <span className="truncate max-w-full px-1">
                  {t.nav[item.key]}
                </span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors cursor-pointer",
              mobileMenuOpen
                ? "text-blue-400"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            <Menu className="h-4.5 w-4.5" />
            <span>{t.nav.more}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
