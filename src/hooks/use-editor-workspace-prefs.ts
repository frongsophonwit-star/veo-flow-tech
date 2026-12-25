"use client";

import * as React from "react";

export type EditorUiMode = "easy" | "pro";
export type TimelineDensity = "compact" | "normal";

export interface EnabledToolTabs {
  trimSpeed: boolean;
  colorEffects: boolean;
  audio: boolean;
  text: boolean;
  transitions: boolean;
  bgmSfx: boolean;
  aiAssist: boolean;
}

export interface EditorWorkspacePrefs {
  uiMode: EditorUiMode;
  showMediaBin: boolean;
  showInspector: boolean;
  showVuMeter: boolean;
  timelineDensity: TimelineDensity;
  enabledToolTabs: EnabledToolTabs;
}

const STORAGE_KEY = "veo-flow-editor-prefs-v1";

export const DEFAULT_ENABLED_TOOL_TABS: EnabledToolTabs = {
  trimSpeed: true,
  colorEffects: true,
  audio: true,
  text: true,
  transitions: true,
  bgmSfx: true,
  aiAssist: true,
};

export const PRO_WORKSPACE_PREFS: EditorWorkspacePrefs = {
  uiMode: "pro",
  showMediaBin: true,
  showInspector: true,
  showVuMeter: true,
  timelineDensity: "normal",
  enabledToolTabs: { ...DEFAULT_ENABLED_TOOL_TABS },
};

export const EASY_WORKSPACE_PREFS: EditorWorkspacePrefs = {
  uiMode: "easy",
  showMediaBin: false,
  showInspector: false,
  showVuMeter: false,
  timelineDensity: "compact",
  enabledToolTabs: { ...DEFAULT_ENABLED_TOOL_TABS },
};

function sanitizePrefs(raw: unknown, fallback: EditorWorkspacePrefs): EditorWorkspacePrefs {
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Partial<EditorWorkspacePrefs>;
  const tabsRaw = (obj.enabledToolTabs ?? {}) as Partial<EnabledToolTabs>;
  return {
    uiMode: obj.uiMode === "easy" ? "easy" : "pro",
    showMediaBin:
      typeof obj.showMediaBin === "boolean"
        ? obj.showMediaBin
        : fallback.showMediaBin,
    showInspector:
      typeof obj.showInspector === "boolean"
        ? obj.showInspector
        : fallback.showInspector,
    showVuMeter:
      typeof obj.showVuMeter === "boolean"
        ? obj.showVuMeter
        : fallback.showVuMeter,
    timelineDensity: obj.timelineDensity === "compact" ? "compact" : "normal",
    enabledToolTabs: {
      trimSpeed:
        typeof tabsRaw.trimSpeed === "boolean" ? tabsRaw.trimSpeed : true,
      colorEffects:
        typeof tabsRaw.colorEffects === "boolean" ? tabsRaw.colorEffects : true,
      audio: typeof tabsRaw.audio === "boolean" ? tabsRaw.audio : true,
      text: typeof tabsRaw.text === "boolean" ? tabsRaw.text : true,
      transitions:
        typeof tabsRaw.transitions === "boolean" ? tabsRaw.transitions : true,
      bgmSfx: typeof tabsRaw.bgmSfx === "boolean" ? tabsRaw.bgmSfx : true,
      aiAssist: typeof tabsRaw.aiAssist === "boolean" ? tabsRaw.aiAssist : true,
    },
  };
}

/**
 * SSR-safe persisted workspace preferences for the editor.
 * Always initializes with deterministic server defaults and hydrates from
 * localStorage inside useEffect so 0 Next.js hydration mismatches occur.
 */
export function useEditorWorkspacePrefs() {
  const [prefs, setPrefs] = React.useState<EditorWorkspacePrefs>(
    PRO_WORKSPACE_PREFS
  );
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    const isDesktop = window.innerWidth >= 1024;
    const defaultForViewport = isDesktop
      ? PRO_WORKSPACE_PREFS
      : EASY_WORKSPACE_PREFS;

    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setPrefs(sanitizePrefs(JSON.parse(stored), defaultForViewport));
      } else {
        setPrefs(defaultForViewport);
      }
    } catch {
      setPrefs(defaultForViewport);
    } finally {
      setHydrated(true);
    }
  }, []);

  const persist = React.useCallback((next: EditorWorkspacePrefs) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private-mode errors
    }
  }, []);

  const updatePrefs = React.useCallback(
    (updater: (prev: EditorWorkspacePrefs) => EditorWorkspacePrefs) => {
      setPrefs((prev) => {
        const next = updater(prev);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setUiMode = React.useCallback(
    (mode: EditorUiMode) => {
      updatePrefs((prev) => ({
        ...(mode === "easy" ? EASY_WORKSPACE_PREFS : PRO_WORKSPACE_PREFS),
        enabledToolTabs: prev.enabledToolTabs,
      }));
    },
    [updatePrefs]
  );

  const toggleToolTab = React.useCallback(
    (key: keyof EnabledToolTabs) => {
      updatePrefs((prev) => {
        const nextTabs = {
          ...prev.enabledToolTabs,
          [key]: !prev.enabledToolTabs[key],
        };
        // Keep at least 1 tool tab enabled so the user is never stranded
        const anyEnabled = Object.values(nextTabs).some(Boolean);
        if (!anyEnabled) return prev;
        return { ...prev, enabledToolTabs: nextTabs };
      });
    },
    [updatePrefs]
  );

  const resetPrefs = React.useCallback(() => {
    const isDesktop =
      typeof window !== "undefined" ? window.innerWidth >= 1024 : true;
    const next = isDesktop ? PRO_WORKSPACE_PREFS : EASY_WORKSPACE_PREFS;
    setPrefs(next);
    persist(next);
  }, [persist]);

  return {
    prefs,
    hydrated,
    updatePrefs,
    setUiMode,
    toggleToolTab,
    resetPrefs,
  };
}
