"use client";

import * as React from "react";

export interface StorageUsageState {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  loading: boolean;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function useStorageEstimate(): StorageUsageState {
  const [state, setState] = React.useState<StorageUsageState>({
    supported: false,
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
    loading: false,
  });

  React.useEffect(() => {
    let active = true;
    if (
      typeof navigator === "undefined" ||
      !navigator.storage ||
      typeof navigator.storage.estimate !== "function"
    ) {
      return;
    }

    navigator.storage
      .estimate()
      .then((estimate) => {
        if (!active) return;
        const usage = estimate.usage ?? 0;
        const quota = estimate.quota ?? 0;
        const percent = quota > 0 ? Math.min(100, (usage / quota) * 100) : 0;
        setState({
          supported: true,
          usageBytes: usage,
          quotaBytes: quota,
          percentUsed: percent,
          loading: false,
        });
      })
      .catch(() => {
        if (!active) return;
        setState((prev) => ({ ...prev, supported: false, loading: false }));
      });

    return () => {
      active = false;
    };
  }, []);

  return state;
}
