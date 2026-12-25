import { getOrSynthesizeSoundBlob } from "./sound-synthesizer";

export type SoundCatalogCategory = "nature" | "cinematic" | "creator" | "bgm";

export interface SoundCatalogItem {
  id: string;
  nameTh: string;
  descriptionTh: string;
  category: SoundCatalogCategory;
  defaultTrack: "bgm" | "sfx";
  loopable: boolean;
  durationSec: number;
  license: string;
  tags: string[];
  source: "synth" | "file";
  fileUrl?: string;
}

const CC0_SYNTH_LICENSE = "CC0 / สังเคราะห์ไร้ลิขสิทธิ์ 100%";

export const SOUND_CATEGORY_META: Record<
  SoundCatalogCategory,
  { labelTh: string; shortTh: string }
> = {
  nature: { labelTh: "เสียงธรรมชาติ", shortTh: "ธรรมชาติ" },
  cinematic: { labelTh: "เอฟเฟกต์หนัง & ไซไฟ", shortTh: "หนัง/ไซไฟ" },
  creator: { labelTh: "คลิปสั้น & UI", shortTh: "คลิปสั้น/UI" },
  bgm: { labelTh: "เพลงพื้นหลังไร้ลิขสิทธิ์", shortTh: "เพลง BGM" },
};

export const BUILTIN_SOUND_CATALOG: SoundCatalogItem[] = [
  // 1. Nature Ambience (8 seamless loops, 6–8s)
  {
    id: "nature-light-rain",
    nameTh: "ฝนตกปรอยๆ",
    descriptionTh: "เสียงฝนตกเบาๆ พร้อมหยดน้ำอ่อนโยน วนลูปเนียน",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 7,
    license: CC0_SYNTH_LICENSE,
    tags: ["ฝน", "ฝนตก", "น้ำฝน", "ธรรมชาติ", "rain", "light rain", "ambience"],
    source: "synth",
  },
  {
    id: "nature-thunderstorm",
    nameTh: "พายุฟ้าร้อง",
    descriptionTh: "เสียงฝนตกหนักผสมเสียงฟ้าร้องคำรามต่ำ",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 8,
    license: CC0_SYNTH_LICENSE,
    tags: ["พายุ", "ฟ้าร้อง", "ฝน", "thunder", "storm", "rain"],
    source: "synth",
  },
  {
    id: "nature-mountain-wind",
    nameTh: "ลมแรง / ลมภูเขา",
    descriptionTh: "เสียงลมพัดผ่านหุบเขาและยอดดอยแบบพริ้วไหว",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 7,
    license: CC0_SYNTH_LICENSE,
    tags: ["ลม", "ลมแรง", "ภูเขา", "wind", "mountain", "breeze"],
    source: "synth",
  },
  {
    id: "nature-ocean-waves",
    nameTh: "คลื่นทะเล",
    descriptionTh: "เสียงคลื่นซัดฝั่งเป็นจังหวะผ่อนคลาย วนลูปต่อเนื่อง",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 8,
    license: CC0_SYNTH_LICENSE,
    tags: ["ทะเล", "คลื่น", "ชายหาด", "ocean", "waves", "sea", "beach"],
    source: "synth",
  },
  {
    id: "nature-forest-stream",
    nameTh: "ลำธารน้ำไหล",
    descriptionTh: "เสียงน้ำไหลในลำธารกลางป่าใสสะอาด",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 6,
    license: CC0_SYNTH_LICENSE,
    tags: ["ลำธาร", "น้ำไหล", "น้ำตก", "ป่า", "stream", "river", "water"],
    source: "synth",
  },
  {
    id: "nature-fireplace",
    nameTh: "เสียงกองไฟ",
    descriptionTh: "เสียงไฟลุกอุ่นๆ พร้อมเสียงไม้ปะทุเบาๆ",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 7,
    license: CC0_SYNTH_LICENSE,
    tags: ["ไฟ", "กองไฟ", "เตาผิง", "แคมป์", "fire", "fireplace", "camp"],
    source: "synth",
  },
  {
    id: "nature-night-crickets",
    nameTh: "กลางคืนจิ้งหรีด",
    descriptionTh: "บรรยากาศยามค่ำคืนและเสียงจิ้งหรีดร้องเป็นจังหวะ",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 6,
    license: CC0_SYNTH_LICENSE,
    tags: ["กลางคืน", "จิ้งหรีด", "ป่า", "night", "crickets", "insects"],
    source: "synth",
  },
  {
    id: "nature-deep-space",
    nameTh: "บรรยากาศอวกาศ",
    descriptionTh: "เสียงโดรนความถี่ต่ำลึกลับสำหรับฉากอวกาศและไซไฟ",
    category: "nature",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 8,
    license: CC0_SYNTH_LICENSE,
    tags: ["อวกาศ", "ไซไฟ", "โดรน", "space", "drone", "scifi", "ambience"],
    source: "synth",
  },

  // 2. Cinematic & Sci-Fi SFX (7 one-shots, 1–3.5s)
  {
    id: "cine-whoosh",
    nameTh: "วูบเปลี่ยนฉาก (Whoosh)",
    descriptionTh: "เสียงลมวูบสำหรับเปลี่ยนช็อตหรือสไลด์ภาพ",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 1.0,
    license: CC0_SYNTH_LICENSE,
    tags: ["วูบ", "เปลี่ยนฉาก", "ทรานซิชัน", "whoosh", "transition", "swoosh"],
    source: "synth",
  },
  {
    id: "cine-impact-boom",
    nameTh: "กระแทกหนัก (Impact Boom)",
    descriptionTh: "เสียงเบสกระแทกหนักสำหรับเปิดฉากหรือเน้นจังหวะ",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 1.4,
    license: CC0_SYNTH_LICENSE,
    tags: ["กระแทก", "บูม", "ระเบิด", "impact", "boom", "hit", "cinematic"],
    source: "synth",
  },
  {
    id: "cine-tension-riser",
    nameTh: "เร่งจังหวะ (Tension Riser)",
    descriptionTh: "เสียงไต่ระดับความตื่นเต้นก่อนเข้าฉากสำคัญ",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 3.0,
    license: CC0_SYNTH_LICENSE,
    tags: ["เร่งจังหวะ", "ตื่นเต้น", "riser", "tension", "buildup"],
    source: "synth",
  },
  {
    id: "cine-scifi-glitch",
    nameTh: "กลิตช์ไซไฟ (Sci-Fi Glitch)",
    descriptionTh: "เสียงสัญญาณดิจิทัลรบกวนสไตล์ไซไฟ",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 1.0,
    license: CC0_SYNTH_LICENSE,
    tags: ["กลิตช์", "ไซไฟ", "ดิจิทัล", "glitch", "scifi", "cyberpunk"],
    source: "synth",
  },
  {
    id: "cine-portal-warp",
    nameTh: "วาร์ปประตูมิติ (Portal Warp)",
    descriptionTh: "เสียงพลังงานวาร์ปข้ามมิติหรือย้อนเวลา",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 2.2,
    license: CC0_SYNTH_LICENSE,
    tags: ["วาร์ป", "ประตูมิติ", "ไซไฟ", "portal", "warp", "scifi"],
    source: "synth",
  },
  {
    id: "cine-system-alert",
    nameTh: "สัญญาณเตือนยาน (System Alert)",
    descriptionTh: "เสียงเตือนระบบยานอวกาศหรือห้องควบคุม",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 1.5,
    license: CC0_SYNTH_LICENSE,
    tags: ["เตือน", "สัญญาณ", "ยาน", "alert", "alarm", "scifi", "system"],
    source: "synth",
  },
  {
    id: "cine-heartbeat",
    nameTh: "หัวใจเต้นตึกตัก (Suspense Heartbeat)",
    descriptionTh: "เสียงหัวใจเต้นลุ้นระทึกสำหรับฉากดราม่าหรือสยองขวัญ",
    category: "cinematic",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 2.4,
    license: CC0_SYNTH_LICENSE,
    tags: ["หัวใจ", "เต้น", "ลุ้น", "ระทึก", "heartbeat", "suspense"],
    source: "synth",
  },

  // 3. Creator & UI SFX (5 short one-shots, 0.3–1.2s)
  {
    id: "creator-pop",
    nameTh: "ป๊อปเด้งข้อความ (Pop)",
    descriptionTh: "เสียงป๊อปนุ่มๆ เมื่อข้อความหรือสติกเกอร์เด้งขึ้นจอ",
    category: "creator",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 0.35,
    license: CC0_SYNTH_LICENSE,
    tags: ["ป๊อป", "เด้ง", "ข้อความ", "pop", "bubble", "ui"],
    source: "synth",
  },
  {
    id: "creator-ding",
    nameTh: "ติ๊งแจ้งเตือน (Ding)",
    descriptionTh: "เสียงกระดิ่งใสสำหรับเน้นคำสำคัญหรือแจ้งเตือน",
    category: "creator",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 1.0,
    license: CC0_SYNTH_LICENSE,
    tags: ["ติ๊ง", "กระดิ่ง", "แจ้งเตือน", "ding", "bell", "chime"],
    source: "synth",
  },
  {
    id: "creator-shutter",
    nameTh: "กดชัตเตอร์ / คลิก (Shutter Click)",
    descriptionTh: "เสียงลั่นชัตเตอร์กล้องหรือคลิกปุ่มคมชัด",
    category: "creator",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 0.3,
    license: CC0_SYNTH_LICENSE,
    tags: ["ชัตเตอร์", "กล้อง", "คลิก", "shutter", "camera", "click"],
    source: "synth",
  },
  {
    id: "creator-swipe",
    nameTh: "ปัดหน้าจอ (Swipe)",
    descriptionTh: "เสียงปัดหน้าจอสั้นๆ สำหรับคลิปสั้น TikTok/Reels",
    category: "creator",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 0.45,
    license: CC0_SYNTH_LICENSE,
    tags: ["ปัด", "สไลด์", "swipe", "slide", "ui"],
    source: "synth",
  },
  {
    id: "creator-error-buzz",
    nameTh: "เสียงผิดพลาด (Error Buzz)",
    descriptionTh: "เสียงแจ้งเตือนผิดพลาดหรือฉากฮา",
    category: "creator",
    defaultTrack: "sfx",
    loopable: false,
    durationSec: 0.55,
    license: CC0_SYNTH_LICENSE,
    tags: ["ผิดพลาด", "บัซ", "ฮา", "error", "buzz", "wrong"],
    source: "synth",
  },

  // 4. Royalty-Free BGM Loops (4 seamless musical loops, 8–12s)
  {
    id: "bgm-dark-pad",
    nameTh: "แพดหม่นดราม่า (Dark Emotional Pad)",
    descriptionTh: "คอร์ดไมเนอร์โทนอุ่นหม่น เหมาะกับฉากเล่าเรื่องและดราม่า",
    category: "bgm",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 10,
    license: CC0_SYNTH_LICENSE,
    tags: ["ดราม่า", "เศร้า", "แพด", "เพลง", "dark", "emotional", "pad", "bgm"],
    source: "synth",
  },
  {
    id: "bgm-scifi-pulse",
    nameTh: "ซินธ์ไซไฟลึกลับ (Sci-Fi Mystery Pulse)",
    descriptionTh: "ซินธ์เบสจังหวะลึกลับสำหรับคอนเทนต์เทคโนโลยีและไซไฟ",
    category: "bgm",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 8,
    license: CC0_SYNTH_LICENSE,
    tags: ["ไซไฟ", "ซินธ์", "ลึกลับ", "เทคโนโลยี", "scifi", "mystery", "synth", "bgm"],
    source: "synth",
  },
  {
    id: "bgm-lofi-loop",
    nameTh: "โลไฟผ่อนคลาย (Warm Lo-Fi Loop)",
    descriptionTh: "จังหวะโลไฟนุ่มสบายหู เหมาะกับ Vlog และคลิปรีวิว",
    category: "bgm",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 10,
    license: CC0_SYNTH_LICENSE,
    tags: ["โลไฟ", "ผ่อนคลาย", "ชิล", "vlog", "lofi", "chill", "warm", "bgm"],
    source: "synth",
  },
  {
    id: "bgm-action-beat",
    nameTh: "แอ็กชันเร่งเร้า (Action Pulse Beat)",
    descriptionTh: "จังหวะบีทเร้าใจ 120 BPM สำหรับฉากแอ็กชันและเปิดตัวสินค้า",
    category: "bgm",
    defaultTrack: "bgm",
    loopable: true,
    durationSec: 8,
    license: CC0_SYNTH_LICENSE,
    tags: ["แอ็กชัน", "มันส์", "เร่งเร้า", "บีท", "action", "beat", "pulse", "bgm"],
    source: "synth",
  },
];

interface ExternalManifestShape {
  items?: Array<Partial<SoundCatalogItem> & { id: string; nameTh: string; fileUrl: string }>;
}

const externalBlobCache = new Map<string, Blob>();

/**
 * Optionally loads additional user-dropped CC0 audio files listed in
 * `/audio/cc0-manifest.json` without requiring any code changes.
 */
export async function loadExternalCc0Manifest(): Promise<SoundCatalogItem[]> {
  if (typeof window === "undefined") return [];
  try {
    const res = await fetch("/audio/cc0-manifest.json", { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as ExternalManifestShape;
    if (!Array.isArray(data.items)) return [];

    return data.items
      .filter((it) => Boolean(it?.id && it?.nameTh && it?.fileUrl))
      .map((it) => ({
        id: it.id,
        nameTh: it.nameTh,
        descriptionTh: it.descriptionTh ?? "ไฟล์เสียง CC0 จากแพ็กเสริมในเครื่อง",
        category: it.category ?? "nature",
        defaultTrack: it.defaultTrack ?? "bgm",
        loopable: Boolean(it.loopable),
        durationSec: typeof it.durationSec === "number" && it.durationSec > 0 ? it.durationSec : 8,
        license: it.license ?? CC0_SYNTH_LICENSE,
        tags: Array.isArray(it.tags) ? it.tags : [it.nameTh],
        source: "file" as const,
        fileUrl: it.fileUrl,
      }));
  } catch {
    return [];
  }
}

export async function resolveCatalogSoundBlob(
  item: SoundCatalogItem
): Promise<Blob> {
  if (item.source === "file" && item.fileUrl) {
    const cached = externalBlobCache.get(item.id);
    if (cached) return cached;
    const res = await fetch(item.fileUrl);
    if (!res.ok) {
      throw new Error(`ไม่สามารถโหลดไฟล์เสียง ${item.nameTh} ได้`);
    }
    const blob = await res.blob();
    externalBlobCache.set(item.id, blob);
    return blob;
  }
  return getOrSynthesizeSoundBlob(item.id, item.durationSec);
}

export function filterSoundCatalog(
  items: SoundCatalogItem[],
  category: "all" | SoundCatalogCategory,
  query: string
): SoundCatalogItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    const catOk = category === "all" || item.category === category;
    if (!catOk) return false;
    if (!q) return true;
    return (
      item.nameTh.toLowerCase().includes(q) ||
      item.descriptionTh.toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  });
}
