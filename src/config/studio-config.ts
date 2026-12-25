import type {
  AspectRatio,
  DurationOption,
  ModelCatalogRecord,
  PromptStructure,
  ResolutionOption,
  VisualStylePreset,
} from "@/types/studio";

export const STUDIO_DEFAULTS = {
  language: "th" as const,
  aiGenerationLanguage: "en" as const,
  qualityProfile: "balanced" as const,
  durationSeconds: 10 as DurationOption,
  aspectRatio: "16:9" as AspectRatio,
  resolution: "768P" as ResolutionOption,
};

export const EMPTY_PROMPT_STRUCTURE: PromptStructure = {
  subject: "",
  subjectAppearance: "",
  subjectMovement: "",
  environment: "",
  camera: "",
  lighting: "",
  visualStyle: "",
  atmosphere: "",
  audio: "",
  negativePrompt: "",
};

export const DURATION_OPTIONS: { value: DurationOption; labelTh: string }[] = [
  { value: 5, labelTh: "5 วินาที" },
  { value: 10, labelTh: "10 วินาที (ค่าเริ่มต้น)" },
  { value: 15, labelTh: "15 วินาที" },
];

export const ASPECT_RATIO_OPTIONS: { value: AspectRatio; labelTh: string }[] = [
  { value: "16:9", labelTh: "16:9 (แนวนอนมาตรฐาน)" },
  { value: "9:16", labelTh: "9:16 (แนวตั้งสำหรับมือถือ)" },
  { value: "1:1", labelTh: "1:1 (สี่เหลี่ยมจัตุรัส)" },
];

export const RESOLUTION_OPTIONS: { value: ResolutionOption; labelTh: string }[] =
  [
    { value: "480P", labelTh: "480P (ร่างเร็ว / ประหยัด)" },
    { value: "768P", labelTh: "768P (ค่าเริ่มต้น)" },
    { value: "1080P", labelTh: "1080P (คมชัดสูง)" },
  ];

export const STYLE_PRESETS: {
  id: VisualStylePreset;
  labelTh: string;
  promptFragmentEn: string;
}[] = [
  {
    id: "cinematic",
    labelTh: "ภาพยนตร์ (Cinematic)",
    promptFragmentEn: "cinematic film look, rich contrast, anamorphic lens",
  },
  {
    id: "realistic",
    labelTh: "สมจริง (Realistic)",
    promptFragmentEn: "photorealistic, natural textures, documentary lighting",
  },
  {
    id: "2d-animation",
    labelTh: "แอนิเมชัน 2D",
    promptFragmentEn: "clean 2D hand-drawn animation style, expressive linework",
  },
  {
    id: "3d-animation",
    labelTh: "แอนิเมชัน 3D",
    promptFragmentEn:
      "stylized 3D CGI animation, subsurface scattering, global illumination",
  },
  {
    id: "anime",
    labelTh: "อนิเมะ (Anime)",
    promptFragmentEn:
      "high-budget Japanese anime cinematography, detailed cel shading",
  },
];

export interface PromptTemplateItem {
  id: string;
  nameTh: string;
  categoryTh: string;
  promptTh: string;
  promptEn: string;
  structure: PromptStructure;
}

export const PROMPT_TEMPLATES: PromptTemplateItem[] = [
  {
    id: "cyberpunk-bangkok",
    nameTh: "ถนนกรุงเทพไซไฟยามฝนตก",
    categoryTh: "ภาพยนตร์",
    promptTh:
      "นักเดินทางสวมเสื้อคลุมกันฝนสีเข้มเดินผ่านถนนกรุงเทพยามค่ำคืนหลังฝนตก แสงไฟนีออนสีฟ้าและส้มสะท้อนบนพื้นถนนเปียก กล้องเคลื่อนตามอย่างนุ่มนวล",
    promptEn:
      "A lone traveler in a dark rain coat walks along a rain-slicked Bangkok street at night, glowing cyan and amber neon signs reflecting on wet asphalt, smooth tracking camera",
    structure: {
      subject: "Lone traveler",
      subjectAppearance: "Dark waterproof trench coat, wet hair, subtle futuristic backpack",
      subjectMovement: "Walking steadily forward through light rain, looking around",
      environment: "Rain-slicked Bangkok street at night with glowing neon signs and reflections",
      camera: "Smooth medium tracking shot moving alongside the subject, shallow depth of field",
      lighting: "Moody neon cyan and warm amber street reflections, rim light on shoulders",
      visualStyle: "Cinematic 35mm film, anamorphic lens flare, high dynamic range",
      atmosphere: "Mysterious, humid night air, light mist rising from warm asphalt",
      audio: "Soft rain falling on pavement, distant city traffic hum",
      negativePrompt: "blurry, distorted limbs, watermark, text overlay, shaky camera",
    },
  },
  {
    id: "luxury-product-showcase",
    nameTh: "โฆษณาสินค้าพรีเมียมในสตูดิโอ",
    categoryTh: "โฆษณา",
    promptTh:
      "ขวดน้ำหอมแก้วใสวางบนแท่นหินอ่อนสีดำ มีละอองน้ำบางๆ ลอยในอากาศ แสงริมไลท์สีทองค่อยๆ เคลื่อนผ่านตัวขวด กล้องโคจรรอบอย่างช้าๆ",
    promptEn:
      "Minimalist glass perfume bottle resting on a matte black marble pedestal, fine water mist drifting in slow motion, slow orbital studio camera with golden rim lighting",
    structure: {
      subject: "Minimalist luxury glass perfume bottle",
      subjectAppearance: "Crystal-clear faceted glass, brushed metallic cap, amber liquid inside",
      subjectMovement: "Static product while delicate mist particles drift smoothly around it",
      environment: "Dark slate studio background with matte black marble pedestal",
      camera: "Slow 180-degree orbital macro shot, crisp focus pull",
      lighting: "Controlled studio softbox with sweeping warm golden rim light",
      visualStyle: "Commercial product cinematography, ultra-sharp glass refraction",
      atmosphere: "Refined, calm, high-end luxury mood",
      audio: "Subtle ambient chime and gentle air shimmer",
      negativePrompt: "fingerprints, harsh noise, warped text, cluttered background",
    },
  },
  {
    id: "stylized-3d-explorer",
    nameTh: "ตัวละครแอนิเมชัน 3D ผจญภัยในป่าเรืองแสง",
    categoryTh: "แอนิเมชัน 3D",
    promptTh:
      "หุ่นยนต์สำรวจขนาดเล็กตาเรืองแสงสีฟ้าเดินสำรวจป่ามหัศจรรย์ที่มีพืชเรืองแสงในยามพลบค่ำ กล้องมุมต่ำติดตามอย่างนุ่มนวล",
    promptEn:
      "A small friendly explorer robot with glowing blue eyes walks through a bioluminescent twilight forest, low-angle tracking shot, stylized 3D CGI animation",
    structure: {
      subject: "Small friendly explorer robot",
      subjectAppearance: "Rounded white-and-slate ceramic shell, expressive glowing blue eyes, tiny antenna",
      subjectMovement: "Curious gentle footsteps, tilting head to inspect glowing plants",
      environment: "Lush twilight forest filled with soft bioluminescent ferns and floating spores",
      camera: "Low-angle smooth dolly tracking shot, soft background bokeh",
      lighting: "Cool twilight skylight balanced with warm bioluminescent plant glow",
      visualStyle: "Feature-film stylized 3D CGI animation, rich subsurface scattering",
      atmosphere: "Whimsical, peaceful wonder, floating glowing dust particles",
      audio: "Gentle forest crickets, soft mechanical footsteps",
      negativePrompt: "low poly, jagged edges, flicker, harsh shadows, watermark",
    },
  },
];

export interface MotionOption {
  id: string;
  labelTh: string;
  instructionEn: string;
}

export const CAMERA_MOVEMENTS: MotionOption[] = [
  { id: "static", labelTh: "กล้องนิ่ง (Static)", instructionEn: "locked-off static camera shot" },
  { id: "pan", labelTh: "แพนกล้อง (Pan)", instructionEn: "smooth horizontal camera pan" },
  { id: "tilt", labelTh: "ก้ม-เงยกล้อง (Tilt)", instructionEn: "controlled vertical camera tilt" },
  { id: "zoom", labelTh: "ซูมภาพ (Zoom)", instructionEn: "gradual cinematic lens zoom" },
  { id: "dolly", labelTh: "เคลื่อนเข้า-ออก (Dolly)", instructionEn: "steady dolly push-in camera movement" },
  { id: "orbit", labelTh: "โคจรรอบวัตถุ (Orbit)", instructionEn: "slow 360-degree orbital camera arc around subject" },
  { id: "tracking", labelTh: "ติดตามวัตถุ (Tracking)", instructionEn: "dynamic tracking shot following subject motion" },
  { id: "crane", labelTh: "ยกกล้องสูง (Crane)", instructionEn: "sweeping crane camera elevation" },
];

export const CAMERA_ANGLES: MotionOption[] = [
  { id: "eye-level", labelTh: "ระดับสายตา (Eye Level)", instructionEn: "eye-level camera angle" },
  { id: "low-angle", labelTh: "มุมต่ำเสยขึ้น (Low Angle)", instructionEn: "dramatic low-angle shot looking upward" },
  { id: "high-angle", labelTh: "มุมสูงกดลง (High Angle)", instructionEn: "high-angle shot looking down" },
  { id: "birds-eye", labelTh: "มุมนกมอง (Bird's Eye)", instructionEn: "overhead bird's-eye top-down perspective" },
  { id: "dutch-tilt", labelTh: "มุมเอียง (Dutch Angle)", instructionEn: "subtle dutch-tilt cinematic framing" },
];

export const ENVIRONMENT_MOTIONS: MotionOption[] = [
  { id: "none", labelTh: "ไม่มีการเคลื่อนไหวพิเศษ", instructionEn: "" },
  { id: "wind", labelTh: "ลมพัด (Wind)", instructionEn: "gentle wind moving hair, fabric, and foliage" },
  { id: "water", labelTh: "ผิวน้ำและฝน (Water)", instructionEn: "rippling water reflections and light rain droplets" },
  { id: "smoke", labelTh: "ควันและหมอก (Smoke)", instructionEn: "drifting atmospheric mist and volumetric smoke" },
  { id: "fire", labelTh: "เปลวไฟและประกายไฟ (Fire)", instructionEn: "flickering warm firelight and rising embers" },
  { id: "particles", labelTh: "ละอองแสงและฝุ่น (Particles)", instructionEn: "floating dust motes and subtle light particles in air" },
];

export const LIGHTING_ATMOSPHERES: MotionOption[] = [
  { id: "golden-hour", labelTh: "แสงเย็นโกลเด้นอาวร์", instructionEn: "warm golden hour sunlight, soft long shadows, shallow depth of field" },
  { id: "neon-night", labelTh: "กลางคืนแสงนีออน", instructionEn: "moody night lighting, cyan and blue neon reflections, cinematic bokeh" },
  { id: "studio-soft", labelTh: "แสงสตูดิโอนุ่มนวล", instructionEn: "balanced softbox studio lighting, crisp rim light, clean shadows" },
  { id: "dramatic-noir", labelTh: "แสงเงาเข้มแบบภาพยนตร์", instructionEn: "high-contrast chiaroscuro lighting, volumetric haze, dramatic shadows" },
];

export const INITIAL_MODEL_CATALOG: Omit<ModelCatalogRecord, "updatedAt">[] = [
  {
    id: "fal-hailuo-candidate",
    providerId: "fal",
    name: "Hailuo H3 Max Turbo (รุ่นเป้าหมาย)",
    category: "video",
    supportedModes: ["text-to-video", "image-to-video"],
    supportsNativeCameraControl: false,
    supportsAudioGeneration: false,
    maxDurationSeconds: 10,
    resolutions: ["768P", "1080P"],
    connectionStatus: "not-connected",
    pricingNoteTh: "ยังไม่เชื่อมต่อ API — จะดึงข้อมูลราคาและรหัสโมเดลจริงในระยะที่ 4",
    capabilityNoteTh:
      "รองรับข้อความเป็นวิดีโอและภาพเป็นวิดีโอ (พารามิเตอร์ที่เลือกได้จะถูกตรวจสอบกับ Schema จริงในระยะที่ 4)",
  },
  {
    id: "fal-kling-candidate",
    providerId: "fal",
    name: "Kling V3 (รุ่นเป้าหมาย)",
    category: "video",
    supportedModes: ["text-to-video", "image-to-video"],
    supportsNativeCameraControl: false,
    supportsAudioGeneration: true,
    maxDurationSeconds: 15,
    resolutions: ["480P", "768P", "1080P"],
    connectionStatus: "not-connected",
    pricingNoteTh: "ยังไม่เชื่อมต่อ API — จะตรวจสอบราคาและพารามิเตอร์จริงในระยะที่ 4",
    capabilityNoteTh:
      "รองรับข้อความเป็นวิดีโอและภาพเป็นวิดีโอ เหมาะกับฉากภาพยนตร์ (พารามิเตอร์ที่เลือกได้จะถูกตรวจสอบกับ Schema จริงในระยะที่ 4)",
  },
  {
    id: "gemini-prompt-enhancer",
    providerId: "gemini",
    name: "Google Gemini API (ปรับปรุงพรอมต์)",
    category: "prompt-enhancement",
    supportedModes: ["text-to-video", "image-to-video"],
    supportsNativeCameraControl: false,
    supportsAudioGeneration: false,
    resolutions: [],
    connectionStatus: "not-connected",
    pricingNoteTh: "ยังไม่เชื่อมต่อ API — ต้องกำหนด GEMINI_API_KEY ในไฟล์ .env.local ฝั่งเซิร์ฟเวอร์",
    capabilityNoteTh:
      "ใช้สำหรับแปลงคำอธิบายภาษาไทยเป็นพรอมต์สร้างวิดีโอภาษาอังกฤษระดับมืออาชีพในระยะที่ 4",
  },
];
