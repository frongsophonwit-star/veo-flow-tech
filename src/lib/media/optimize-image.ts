"use client";

export interface OptimizedImageResult {
  blob: Blob;
  thumbnailDataUrl?: string;
  width: number;
  height: number;
  mimeType: string;
}

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|webp|gif|bmp|avif|jfif)$/i;

/**
 * Strictly classifies whether an uploaded File is an image so it is NEVER
 * routed through HTMLVideoElement metadata probing or FFmpeg video decoders.
 */
export function isImageFile(file: Pick<File, "type" | "name">): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  if (mime.startsWith("video/")) return false;
  return IMAGE_EXTENSION_RE.test(file.name || "");
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

function loadImageElement(objectUrl: string, timeoutMs: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      reject(new Error("โหลดรูปภาพใช้เวลานานเกินกำหนด"));
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(img);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพนี้ได้"));
    };

    img.src = objectUrl;
  });
}

/**
 * Client-side image optimizer for mobile/desktop camera uploads:
 * - Decodes via createImageBitmap (with HTMLImageElement fallback)
 * - Downscales longest edge to max 1920px and encodes compact JPEG (~0.85)
 * - Generates a lightweight 240px JPEG thumbnail (~0.65)
 * - Releases bitmaps, canvases, and Object URLs immediately in `finally`
 */
export async function optimizeImageForEditor(
  file: Blob,
  options?: {
    maxEdgePx?: number;
    quality?: number;
    thumbMaxEdgePx?: number;
    timeoutMs?: number;
  }
): Promise<OptimizedImageResult> {
  const maxEdgePx = options?.maxEdgePx ?? 1920;
  const quality = options?.quality ?? 0.85;
  const thumbMaxEdgePx = options?.thumbMaxEdgePx ?? 240;
  const timeoutMs = options?.timeoutMs ?? 15000;

  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;
  let imgEl: HTMLImageElement | null = null;

  try {
    let srcW = 0;
    let srcH = 0;

    if (typeof createImageBitmap === "function") {
      try {
        bitmap = await Promise.race([
          createImageBitmap(file),
          new Promise<never>((_, reject) =>
            window.setTimeout(
              () => reject(new Error("ถอดรหัสรูปภาพเกินเวลาที่กำหนด")),
              timeoutMs
            )
          ),
        ]);
        srcW = bitmap.width;
        srcH = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      imgEl = await loadImageElement(objectUrl, timeoutMs);
      srcW = imgEl.naturalWidth || 1280;
      srcH = imgEl.naturalHeight || 720;
    }

    const drawSource: CanvasImageSource | null = bitmap ?? imgEl;
    if (!drawSource || srcW <= 0 || srcH <= 0) {
      throw new Error("ไม่พบขนาดภาพที่ถูกต้อง");
    }

    const longest = Math.max(srcW, srcH);
    const scale = longest > maxEdgePx ? maxEdgePx / longest : 1;
    const outW = Math.max(2, Math.round(srcW * scale));
    const outH = Math.max(2, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");

    let optimizedBlob: Blob = file;
    let outMime = file.type || "image/jpeg";

    if (ctx) {
      ctx.drawImage(drawSource, 0, 0, outW, outH);
      const encoded = await canvasToBlob(canvas, "image/jpeg", quality);
      if (encoded && encoded.size > 0) {
        // Keep encoded JPEG if it downscaled or reduced file size
        if (scale < 1 || encoded.size <= file.size || !file.type) {
          optimizedBlob = encoded;
          outMime = "image/jpeg";
        }
      }
      canvas.width = 0;
      canvas.height = 0;
    }

    // Generate compact 240px thumbnail
    let thumbnailDataUrl: string | undefined;
    const thumbScale = longest > thumbMaxEdgePx ? thumbMaxEdgePx / longest : 1;
    const thumbW = Math.max(40, Math.round(srcW * thumbScale));
    const thumbH = Math.max(40, Math.round(srcH * thumbScale));
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const tCtx = thumbCanvas.getContext("2d");
    if (tCtx) {
      tCtx.drawImage(drawSource, 0, 0, thumbW, thumbH);
      thumbnailDataUrl = thumbCanvas.toDataURL("image/jpeg", 0.65);
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
    }

    return {
      blob: optimizedBlob,
      thumbnailDataUrl,
      width: outW,
      height: outH,
      mimeType: outMime,
    };
  } finally {
    if (bitmap) {
      try {
        bitmap.close();
      } catch {
        // ignore
      }
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
