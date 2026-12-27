import { NextResponse } from "next/server";
import {
  splitTtsTextIntoChunks,
  validateTtsRequest,
} from "@/lib/audio/tts-validator";

const TTS_TIMEOUT_MS = 15_000;

async function fetchFreeThaiTtsChunk(
  chunk: string,
  rate: number,
  signal: AbortSignal
): Promise<Uint8Array> {
  const ttsSpeed = rate < 0.92 ? "0.8" : "1";
  const encoded = encodeURIComponent(chunk);

  const endpoints = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=th&client=gtx&ttsspeed=${ttsSpeed}&q=${encoded}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&tl=th&client=tw-ob&ttsspeed=${ttsSpeed}&q=${encoded}`,
  ];

  let lastStatus = 502;
  for (const url of endpoints) {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "audio/mpeg, audio/*;q=0.9, */*;q=0.8",
      },
      signal,
    });

    if (res.ok) {
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > 0) {
        return buf;
      }
    } else {
      lastStatus = res.status;
      if (res.status === 429) {
        const rateErr = new Error("TTS_RATE_LIMITED");
        (rateErr as Error & { status?: number }).status = 429;
        throw rateErr;
      }
    }
  }

  const upErr = new Error(`TTS_UPSTREAM_${lastStatus}`);
  (upErr as Error & { status?: number }).status = lastStatus;
  throw upErr;
}

function concatUint8Arrays(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json().catch(() => null);
    const validated = validateTtsRequest(rawBody);

    if (!validated.ok) {
      return NextResponse.json(
        { ok: false, error: validated.errorTh },
        { status: 400 }
      );
    }

    const { text, voice, rate } = validated.data;
    const chunks = splitTtsTextIntoChunks(text, 170);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

    try {
      const audioParts: Uint8Array[] = [];
      for (const chunk of chunks) {
        const bytes = await fetchFreeThaiTtsChunk(chunk, rate, controller.signal);
        audioParts.push(bytes);
      }

      const merged = concatUint8Arrays(audioParts);
      const bodyBuffer = new ArrayBuffer(merged.byteLength);
      new Uint8Array(bodyBuffer).set(merged);

      return new NextResponse(bodyBuffer, {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "X-TTS-Voice": voice,
          "X-TTS-Rate": String(rate),
        },
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.message.includes("aborted"));

    if (isAbort) {
      return NextResponse.json(
        {
          ok: false,
          error: "การสร้างเสียงพากย์ใช้เวลานานเกิน 15 วินาที กรุณาลองใหม่อีกครั้ง",
        },
        { status: 504 }
      );
    }

    const status =
      typeof err === "object" &&
      err !== null &&
      "status" in err &&
      typeof (err as { status: unknown }).status === "number"
        ? (err as { status: number }).status
        : 502;

    if (status === 429) {
      return NextResponse.json(
        {
          ok: false,
          error: "ระบบสร้างเสียงพากย์ฟรีถูกจำกัดความถี่ชั่วคราว กรุณารอสักครู่แล้วลองใหม่",
        },
        { status: 429 }
      );
    }

    console.error("[VEO_FLOW_TECH:api/tts]", err instanceof Error ? err.message : "Unknown TTS error");

    return NextResponse.json(
      {
        ok: false,
        error: "ไม่สามารถเชื่อมต่อบริการแปลงข้อความเป็นเสียงได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
      },
      { status: 502 }
    );
  }
}
