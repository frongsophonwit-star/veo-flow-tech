"use client";

import * as React from "react";

const MOBILE_LANDSCAPE_QUERY =
  "(max-width: 1023px) and (orientation: landscape) and (max-height: 560px)";

/**
 * Hydration-safe hook detecting mobile landscape viewports (< lg AND landscape AND height <= 560px).
 * Leaves Mobile Portrait (< lg) and Desktop (>= lg) completely unchanged.
 */
export function useMobileLandscape(): boolean {
  const [isLandscape, setIsLandscape] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mq = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
    const update = () => setIsLandscape(mq.matches);
    update();

    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return isLandscape;
}
