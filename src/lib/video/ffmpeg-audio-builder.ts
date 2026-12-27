export interface AudioOverlayMixSpec {
  fileName: string;
  trackKind: "voice" | "bgm" | "sfx";
  delayMs: number;
  trimStartSec: number;
  trimEndSec?: number;
  volume: number;
  loop?: boolean;
  loopTargetDurationSec?: number;
  fadeOutSec?: number;
}

export interface VoiceDuckingRange {
  startSec: number;
  endSec: number;
}

function buildDuckingFilterExpr(
  intervals: VoiceDuckingRange[],
  duckingLevel: number
): string | null {
  if (intervals.length === 0) return null;
  const clamped = Math.min(0.5, Math.max(0.1, duckingLevel));
  const cond = intervals
    .map(
      (iv) =>
        `between(t,${Math.max(0, iv.startSec).toFixed(3)},${Math.max(
          iv.startSec + 0.05,
          iv.endSec
        ).toFixed(3)})`
    )
    .join("+");
  return `volume='if(${cond},${clamped.toFixed(2)},1)':eval=frame`;
}

/**
 * Builds FFmpeg args to synthesize a matching 44.1kHz stereo silent audio track
 * (`anullsrc`) for AI-generated or muted video clips so concat/xfade never drops audio.
 */
export function buildSilentClipInputArgs(params: {
  inFile: string;
  isImageShot: boolean;
  trimStartSec: number;
  sourceTrimDurSec: number;
  outDurSec: number;
}): string[] {
  if (params.isImageShot) {
    return [
      "-loop",
      "1",
      "-t",
      params.outDurSec.toFixed(3),
      "-i",
      params.inFile,
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=44100:cl=stereo",
    ];
  }
  return [
    "-ss",
    Math.max(0, params.trimStartSec).toFixed(3),
    "-t",
    Math.max(0.1, params.sourceTrimDurSec).toFixed(3),
    "-i",
    params.inFile,
    "-f",
    "lavfi",
    "-i",
    "anullsrc=r=44100:cl=stereo",
  ];
}

/**
 * Builds the complete FFmpeg command arguments for the final MP4 muxing stage:
 * - Normalizes all audio inputs to 44.1kHz stereo float planar
 * - Applies trim, volume, adelay=ms|ms, optional looping, and Auto-Ducking
 * - Mixes all streams via amix=inputs=N:duration=first:dropout_transition=0:normalize=0
 * - Maps BOTH video and mixed audio explicitly with AAC 192k + faststart
 */
export function buildFinalAudioMixArgs(params: {
  baseVideoFile: string;
  outputFile: string;
  totalDurationSec: number;
  watermarkFile?: string | null;
  overlays: AudioOverlayMixSpec[];
  autoDucking?: boolean;
  duckingLevel?: number;
  voiceDuckIntervals?: VoiceDuckingRange[];
}): string[] {
  const args: string[] = ["-i", params.baseVideoFile];
  let nextInputIdx = 1;
  let watermarkInputIdx: number | null = null;

  if (params.watermarkFile) {
    args.push("-i", params.watermarkFile);
    watermarkInputIdx = nextInputIdx;
    nextInputIdx += 1;
  }

  const overlayInputIndices: number[] = [];
  for (const ov of params.overlays) {
    if (ov.loop) {
      args.push("-stream_loop", "-1");
    }
    args.push("-i", ov.fileName);
    overlayInputIndices.push(nextInputIdx);
    nextInputIdx += 1;
  }

  const filterParts: string[] = [];
  const audioMixLabels: string[] = [];

  if (watermarkInputIdx !== null) {
    filterParts.push(
      `[0:v][${watermarkInputIdx}:v]overlay=W-w-24:H-h-24:format=auto[vout]`
    );
  }

  if (params.overlays.length > 0) {
    filterParts.push(
      "[0:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a0]"
    );
    audioMixLabels.push("[a0]");

    params.overlays.forEach((ov, idx) => {
      const inputIdx = overlayInputIndices[idx];
      const chain: string[] = [];

      if (ov.loop && ov.loopTargetDurationSec) {
        const targetDur = Math.max(0.2, ov.loopTargetDurationSec);
        chain.push(`atrim=0:${targetDur.toFixed(3)}`);
        chain.push("asetpts=PTS-STARTPTS");
        if (targetDur > 1.2) {
          const fadeOutStart = Math.max(0, targetDur - 0.5);
          chain.push(`afade=t=out:st=${fadeOutStart.toFixed(3)}:d=0.5`);
        }
      } else if (ov.trimStartSec > 0 || ov.trimEndSec !== undefined) {
        const endPart =
          ov.trimEndSec !== undefined ? `:end=${ov.trimEndSec.toFixed(3)}` : "";
        chain.push(`atrim=start=${ov.trimStartSec.toFixed(3)}${endPart}`);
        chain.push("asetpts=PTS-STARTPTS");
        if (
          ov.fadeOutSec &&
          ov.fadeOutSec > 0.05 &&
          ov.trimEndSec !== undefined
        ) {
          const clipDur = Math.max(0.2, ov.trimEndSec - ov.trimStartSec);
          const fadeDur = Math.min(ov.fadeOutSec, clipDur / 2);
          const fadeStart = Math.max(0, clipDur - fadeDur);
          chain.push(
            `afade=t=out:st=${fadeStart.toFixed(3)}:d=${fadeDur.toFixed(3)}`
          );
        }
      }

      chain.push(
        "aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo"
      );
      chain.push(`volume=${Math.max(0, ov.volume).toFixed(2)}`);

      if (ov.delayMs > 0) {
        chain.push(`adelay=${ov.delayMs}|${ov.delayMs}`);
      }

      if (
        params.autoDucking &&
        ov.trackKind === "bgm" &&
        params.voiceDuckIntervals &&
        params.voiceDuckIntervals.length > 0
      ) {
        const duckFilter = buildDuckingFilterExpr(
          params.voiceDuckIntervals,
          params.duckingLevel ?? 0.25
        );
        if (duckFilter) chain.push(duckFilter);
      }

      const label = `ao${inputIdx}`;
      filterParts.push(`[${inputIdx}:a]${chain.join(",")}[${label}]`);
      audioMixLabels.push(`[${label}]`);
    });

    filterParts.push(
      `${audioMixLabels.join("")}amix=inputs=${audioMixLabels.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`
    );
  }

  if (filterParts.length > 0) {
    args.push("-filter_complex", filterParts.join(";"));
  }

  if (watermarkInputIdx !== null) {
    args.push(
      "-map",
      "[vout]",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p"
    );
  } else {
    args.push("-map", "0:v:0", "-c:v", "copy");
  }

  if (params.overlays.length > 0) {
    args.push(
      "-map",
      "[aout]",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "44100",
      "-ac",
      "2"
    );
  } else {
    args.push(
      "-map",
      "0:a:0",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "44100",
      "-ac",
      "2"
    );
  }

  args.push(
    "-t",
    Math.max(0.1, params.totalDurationSec).toFixed(3),
    "-movflags",
    "+faststart",
    params.outputFile
  );

  return args;
}
