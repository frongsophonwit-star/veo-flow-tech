"use client";

import * as React from "react";
import type { EditorProject } from "@/types/studio";

export type ProjectHistorySnapshot = Pick<
  EditorProject,
  "name" | "aspectRatio" | "shots" | "bgmTracks" | "autoDucking" | "duckingLevel"
>;

const MAX_HISTORY_STEPS = 30;

/**
 * Shallow-clones serializable project metadata & arrays while preserving
 * shared references to binary `videoBlob` objects (zero Blob duplication).
 */
export function createProjectSnapshot(
  project: EditorProject
): ProjectHistorySnapshot {
  return {
    name: project.name,
    aspectRatio: project.aspectRatio,
    autoDucking: project.autoDucking,
    duckingLevel: project.duckingLevel,
    shots: project.shots.map((shot) => ({
      ...shot,
      textOverlay: shot.textOverlay ? { ...shot.textOverlay } : undefined,
    })),
    bgmTracks: project.bgmTracks.map((tr) => ({ ...tr })),
  };
}

export function useUndoHistory(maxSteps: number = MAX_HISTORY_STEPS) {
  const [past, setPast] = React.useState<ProjectHistorySnapshot[]>([]);
  const [future, setFuture] = React.useState<ProjectHistorySnapshot[]>([]);

  const recordBeforeChange = React.useCallback(
    (currentProject: EditorProject) => {
      const snap = createProjectSnapshot(currentProject);
      setPast((prev) => {
        const next = [...prev, snap];
        return next.length > maxSteps ? next.slice(next.length - maxSteps) : next;
      });
      setFuture([]);
    },
    [maxSteps]
  );

  const popUndo = React.useCallback(
    (currentProject: EditorProject): ProjectHistorySnapshot | null => {
      if (past.length === 0) return null;
      const previous = past[past.length - 1];
      const currentSnap = createProjectSnapshot(currentProject);
      setPast((prev) => prev.slice(0, -1));
      setFuture((prev) => [currentSnap, ...prev].slice(0, maxSteps));
      return previous;
    },
    [past, maxSteps]
  );

  const popRedo = React.useCallback(
    (currentProject: EditorProject): ProjectHistorySnapshot | null => {
      if (future.length === 0) return null;
      const nextSnap = future[0];
      const currentSnap = createProjectSnapshot(currentProject);
      setFuture((prev) => prev.slice(1));
      setPast((prev) => [...prev, currentSnap].slice(-maxSteps));
      return nextSnap;
    },
    [future, maxSteps]
  );

  const clearHistory = React.useCallback(() => {
    setPast([]);
    setFuture([]);
  }, []);

  return {
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undoCount: past.length,
    redoCount: future.length,
    recordBeforeChange,
    popUndo,
    popRedo,
    clearHistory,
  };
}
