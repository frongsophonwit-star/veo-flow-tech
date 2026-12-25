"use client";

import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_SETTINGS, getOrInitSettings } from "@/lib/db/database";
import type { AppSettingsRecord } from "@/types/studio";

export function useStudioSettings(): {
  settings: AppSettingsRecord;
  loading: boolean;
} {
  const [initialized, setInitialized] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getOrInitSettings()
      .catch(() => {})
      .finally(() => {
        if (active) setInitialized(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const live = useLiveQuery(() => db.app_settings.get("default"), []);

  return {
    settings: live ?? DEFAULT_SETTINGS,
    loading: !initialized && !live,
  };
}
