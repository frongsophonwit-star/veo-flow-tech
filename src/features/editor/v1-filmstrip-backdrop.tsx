"use client";

import * as React from "react";
import {
  generateClipFilmstrip,
  getCachedFilmstrip,
} from "@/lib/video/filmstrip";
import type { EditorShot } from "@/types/studio";

interface V1FilmstripBackdropProps {
  shot: EditorShot;
  videoBlob?: Blob;
  disableAutoDecode?: boolean;
}

export function V1FilmstripBackdrop({
  shot,
  videoBlob,
  disableAutoDecode = false,
}: V1FilmstripBackdropProps) {
  const [frames, setFrames] = React.useState<string[]>(
    () => getCachedFilmstrip(shot.id) ?? []
  );

  React.useEffect(() => {
    let active = true;
    if (shot.mediaType === "image" || disableAutoDecode) return;

    const cached = getCachedFilmstrip(shot.id);
    if (cached && cached.length > 0) {
      setFrames(cached);
      return;
    }

    const blob = shot.videoBlob ?? videoBlob;
    if (!blob) return;

    // Defer filmstrip decoding until after initial hydration & layout settle
    // so mobile Chrome PWA resume never deadlocks competing hardware decoders.
    const deferTimer = window.setTimeout(() => {
      if (!active || document.visibilityState === "hidden") return;
      void generateClipFilmstrip(blob, shot.durationSec, {
        shotId: shot.id,
        maxFrames: 12,
        maxWidth: 128,
        quality: 0.5,
      }).then((generated) => {
        if (active && generated.length > 0) {
          setFrames(generated);
        }
      });
    }, 650);

    return () => {
      active = false;
      window.clearTimeout(deferTimer);
    };
  }, [
    shot.id,
    shot.mediaType,
    shot.videoBlob,
    shot.durationSec,
    videoBlob,
    disableAutoDecode,
  ]);

  if (shot.mediaType === "image" && shot.thumbnailDataUrl) {
    return (
      <div className="absolute inset-0 flex overflow-hidden pointer-events-none select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shot.thumbnailDataUrl}
          alt=""
          draggable={false}
          className="w-full h-full object-cover opacity-55 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/20 to-black/55 pointer-events-none" />
      </div>
    );
  }

  if (frames.length > 0) {
    return (
      <div className="absolute inset-0 flex overflow-hidden pointer-events-none select-none">
        {frames.map((src, idx) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${shot.id}-f-${idx}`}
            src={src}
            alt=""
            draggable={false}
            className="h-full flex-1 min-w-0 object-cover opacity-65 pointer-events-none select-none"
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/15 to-black/60 pointer-events-none" />
      </div>
    );
  }

  if (shot.thumbnailDataUrl) {
    return (
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shot.thumbnailDataUrl}
          alt=""
          draggable={false}
          className="w-full h-full object-cover opacity-40 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/20 to-black/55 pointer-events-none" />
      </div>
    );
  }

  return null;
}
