export type ThaiTtsVoice = "female" | "male";

export interface ValidatedTtsRequest {
  text: string;
  voice: ThaiTtsVoice;
  rate: number;
}

export type TtsValidationResult =
  | { ok: true; data: ValidatedTtsRequest }
  | { ok: false; errorTh: string };

export const TTS_MAX_CHARS = 600;
export const TTS_MIN_RATE = 0.75;
export const TTS_MAX_RATE = 1.5;

export function clampTtsRate(rate: unknown): number {
  if (typeof rate !== "number" || !Number.isFinite(rate)) {
    return 1.0;
  }
  return Math.min(TTS_MAX_RATE, Math.max(TTS_MIN_RATE, Number(rate.toFixed(2))));
}

/**
 * Validates and normalizes incoming POST /api/tts request payloads.
 */
export function validateTtsRequest(raw: unknown): TtsValidationResult {
  if (!raw || typeof raw !== "object") {
    return {
      ok: false,
      errorTh: "รูปแบบคำขอไม่ถูกต้อง กรุณากรอกบทพากย์ภาษาไทย",
    };
  }

  const body = raw as Record<string, unknown>;
  const rawText = typeof body.text === "string" ? body.text : "";
  const trimmed = rawText.replace(/\s+/g, " ").trim();

  if (trimmed.length === 0) {
    return {
      ok: false,
      errorTh: "กรุณาพิมพ์บทพากย์ภาษาไทยก่อนสร้างเสียง",
    };
  }

  if (trimmed.length > TTS_MAX_CHARS) {
    return {
      ok: false,
      errorTh: `ข้อความยาวเกิน ${TTS_MAX_CHARS} ตัวอักษร กรุณาย่อบทพากย์ให้สั้นลง`,
    };
  }

  const voice: ThaiTtsVoice = body.voice === "male" ? "male" : "female";
  const rate = clampTtsRate(body.rate);

  return {
    ok: true,
    data: {
      text: trimmed,
      voice,
      rate,
    },
  };
}

/**
 * Splits a Thai/English script into chunks <= maxChunkLength characters
 * so free TTS endpoints synthesize long scripts without truncation.
 */
export function splitTtsTextIntoChunks(
  text: string,
  maxChunkLength = 170
): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  const chunks: string[] = [];
  let remaining = clean;

  while (remaining.length > maxChunkLength) {
    const slice = remaining.slice(0, maxChunkLength);
    // Prefer splitting at sentence punctuation or spaces
    const breakIdx = Math.max(
      slice.lastIndexOf(" "),
      slice.lastIndexOf("."),
      slice.lastIndexOf(","),
      slice.lastIndexOf("!"),
      slice.lastIndexOf("?")
    );
    const cutAt = breakIdx > Math.floor(maxChunkLength * 0.4) ? breakIdx + 1 : maxChunkLength;
    chunks.push(remaining.slice(0, cutAt).trim());
    remaining = remaining.slice(cutAt).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }

  return chunks;
}
