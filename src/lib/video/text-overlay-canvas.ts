"use client";

import type { ShotTextOverlay } from "@/types/studio";

const FONT_SIZE_RATIO: Record<ShotTextOverlay["fontSize"], number> = {
  sm: 0.042,
  md: 0.056,
  lg: 0.074,
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }

    // Wrap by words if spaces exist, and gracefully split long Thai phrases without spaces
    const tokens = trimmed.split(/(\s+)/);
    let currentLine = "";

    for (const token of tokens) {
      const candidate = currentLine + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine.trim()) {
        lines.push(currentLine.trim());
        currentLine = token.trimStart();
      } else {
        // Single long token (common in Thai text without spaces) -> break by grapheme/char
        let chunk = "";
        for (const ch of Array.from(token)) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk.length > 0) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine.trim());
    }
  }

  return lines.slice(0, 5);
}

/**
 * Renders a Thai/multilingual text overlay onto an offscreen transparent HTML5 Canvas
 * at the exact target export resolution and returns PNG bytes for FFmpeg `overlay=0:0`.
 * This completely avoids FFmpeg wasm `drawtext` Thai vowel/tone-mark misalignment.
 */
export async function renderTextOverlayToPngBytes(
  overlay: ShotTextOverlay,
  width: number,
  height: number
): Promise<Uint8Array | null> {
  const content = overlay.text?.trim();
  if (!content) return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  const baseDim = Math.min(width, height);
  const fontPx = Math.max(20, Math.round(baseDim * FONT_SIZE_RATIO[overlay.fontSize]));
  const lineHeight = Math.round(fontPx * 1.38);
  const maxTextWidth = Math.round(width * 0.84);

  ctx.font = `600 ${fontPx}px "Noto Sans Thai", "Inter", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapTextLines(ctx, content, maxTextWidth);
  if (lines.length === 0) return null;

  let maxMeasuredWidth = 0;
  for (const line of lines) {
    const w = ctx.measureText(line).width;
    if (w > maxMeasuredWidth) maxMeasuredWidth = w;
  }

  const padX = Math.round(fontPx * 0.65);
  const padY = Math.round(fontPx * 0.42);
  const boxWidth = Math.min(width - 24, Math.ceil(maxMeasuredWidth + padX * 2));
  const boxHeight = Math.ceil(lines.length * lineHeight + padY * 2);

  let boxY: number;
  if (overlay.position === "top") {
    boxY = Math.round(height * 0.08);
  } else if (overlay.position === "center") {
    boxY = Math.round((height - boxHeight) / 2);
  } else {
    boxY = Math.round(height - boxHeight - height * 0.08);
  }

  const boxX = Math.round((width - boxWidth) / 2);

  const bgOpacity = Math.min(1, Math.max(0, overlay.bgOpacity ?? 0.6));
  if (bgOpacity > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${bgOpacity.toFixed(2)})`;
    drawRoundedRect(ctx, boxX, boxY, boxWidth, boxHeight, Math.round(fontPx * 0.35));
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = overlay.color || "#ffffff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = Math.max(4, Math.round(fontPx * 0.14));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(1, Math.round(fontPx * 0.05));

  const centerX = Math.round(width / 2);
  const firstLineCenterY = boxY + padY + lineHeight / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, firstLineCenterY + idx * lineHeight);
  });
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/png");
  });

  if (!blob) return null;
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}
