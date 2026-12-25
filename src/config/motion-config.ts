import type {
  CameraDirection,
  CameraMovementType,
  MotionLabSettings,
  SpeedLevel,
} from "@/types/motion";

export interface SelectOption<T extends string = string> {
  id: T;
  labelTh: string;
  descriptionEn: string;
}

export const DEFAULT_MOTION_LAB_SETTINGS: MotionLabSettings = {
  camera: {
    movement: "orbit",
    angle: "eye-level",
    tiltDegrees: 0,
    rollDegrees: 0,
    orbitDegrees: 30,
    speed: "slow",
    zoomLevel: 1.0,
    direction: "clockwise",
  },
  subject: {
    characterMovement: "idle",
    facialExpression: "focused",
    bodyMovement: "natural-breathing",
    objectMovement: "none",
    subjectPosition: "center",
    subjectSpeed: "slow",
  },
  environment: {
    wind: "breeze",
    water: "none",
    smoke: "none",
    fire: "none",
    particles: "dust-motes",
    clouds: "slow-drift",
    backgroundMovement: "subtle-parallax",
  },
  visual: {
    lightingStyle: "golden-hour",
    shadowIntensity: "balanced",
    depthOfField: "shallow-bokeh",
    motionBlur: "subtle",
    cinematicAtmosphere: "hazy-glow",
    colorMood: "natural",
    timeOfDay: "golden-hour",
  },
  originalThaiPrompt: "",
  customEditedPromptEn: undefined,
  negativePromptEn:
    "blurry, distorted proportions, jittery camera, flicker, watermark, low resolution",
};

export const CAMERA_MOVEMENT_OPTIONS: SelectOption<CameraMovementType>[] = [
  { id: "static", labelTh: "กล้องนิ่ง (Static)", descriptionEn: "remains locked in a steady static frame" },
  { id: "pan", labelTh: "แพนกล้อง (Pan)", descriptionEn: "pans smoothly horizontally across the scene" },
  { id: "tilt", labelTh: "ก้ม-เงยกล้อง (Tilt)", descriptionEn: "tilts smoothly vertically to reveal the subject" },
  { id: "zoom", labelTh: "ซูมเลนส์ (Zoom)", descriptionEn: "performs a controlled optical lens zoom" },
  { id: "dolly", labelTh: "เคลื่อนดอลลี (Dolly)", descriptionEn: "glides smoothly on a dolly track" },
  { id: "orbit", labelTh: "โคจรรอบวัตถุ (Orbit)", descriptionEn: "orbits smoothly around the subject" },
  { id: "tracking", labelTh: "ติดตามวัตถุ (Tracking)", descriptionEn: "tracks alongside the subject in continuous motion" },
  { id: "crane", labelTh: "ยกกล้องเครน (Crane)", descriptionEn: "rises and sweeps gracefully on a cinema crane" },
];

export const CAMERA_ANGLE_OPTIONS: SelectOption[] = [
  { id: "eye-level", labelTh: "ระดับสายตา (Eye Level)", descriptionEn: "at eye level" },
  { id: "low-angle", labelTh: "มุมต่ำเสยขึ้น (Low Angle)", descriptionEn: "from a dramatic low angle looking upward" },
  { id: "high-angle", labelTh: "มุมสูงกดลง (High Angle)", descriptionEn: "from an elevated high angle looking down" },
  { id: "birds-eye", labelTh: "มุมนกมอง (Bird's Eye)", descriptionEn: "from an overhead bird's-eye perspective" },
  { id: "worms-eye", labelTh: "มุมต่ำติดพื้น (Worm's Eye)", descriptionEn: "from an extreme ground-level worm's-eye angle" },
  { id: "dutch-tilt", labelTh: "มุมเอียง (Dutch Angle)", descriptionEn: "with a subtle cinematic dutch tilt" },
  { id: "over-the-shoulder", labelTh: "ข้ามไหล่ (Over-the-Shoulder)", descriptionEn: "framed over the shoulder" },
];

export const CAMERA_DIRECTION_OPTIONS: SelectOption<CameraDirection>[] = [
  { id: "none", labelTh: "ตามธรรมชาติ (ไม่ระบุทิศ)", descriptionEn: "" },
  { id: "left", labelTh: "ไปทางซ้าย (Left)", descriptionEn: "to the left" },
  { id: "right", labelTh: "ไปทางขวา (Right)", descriptionEn: "to the right" },
  { id: "up", labelTh: "ขึ้นด้านบน (Up)", descriptionEn: "upward" },
  { id: "down", labelTh: "ลงด้านล่าง (Down)", descriptionEn: "downward" },
  { id: "in", labelTh: "เข้าหาวัตถุ (In)", descriptionEn: "inward toward the subject" },
  { id: "out", labelTh: "ถอยออกจากวัตถุ (Out)", descriptionEn: "outward away from the subject" },
  { id: "clockwise", labelTh: "ตามเข็มนาฬิกา (Clockwise)", descriptionEn: "clockwise" },
  { id: "counter-clockwise", labelTh: "ทวนเข็มนาฬิกา (Counter-Clockwise)", descriptionEn: "counter-clockwise" },
];

export const SPEED_OPTIONS: SelectOption<SpeedLevel>[] = [
  { id: "very-slow", labelTh: "ช้ามาก (Very Slow)", descriptionEn: "very slowly" },
  { id: "slow", labelTh: "ช้า (Slow)", descriptionEn: "slowly" },
  { id: "medium", labelTh: "ปานกลาง (Medium)", descriptionEn: "at a steady medium pace" },
  { id: "fast", labelTh: "เร็ว (Fast)", descriptionEn: "rapidly with dynamic energy" },
];

export const CHARACTER_MOVEMENT_OPTIONS: SelectOption[] = [
  { id: "idle", labelTh: "ยืน/อยู่นิ่งอย่างเป็นธรรมชาติ", descriptionEn: "stands poised with natural micro-movements" },
  { id: "walking", labelTh: "เดินไปข้างหน้า", descriptionEn: "walks steadily forward" },
  { id: "running", labelTh: "วิ่งอย่างคล่องตัว", descriptionEn: "runs forward with kinetic momentum" },
  { id: "turning", labelTh: "หันตัวมองกล้อง", descriptionEn: "turns gracefully toward the camera" },
  { id: "gesturing", labelTh: "แสดงท่าทางสื่อสาร", descriptionEn: "performs expressive natural gestures" },
  { id: "sitting-to-standing", labelTh: "ลุกขึ้นยืน", descriptionEn: "rises smoothly from a seated position" },
];

export const FACIAL_EXPRESSION_OPTIONS: SelectOption[] = [
  { id: "neutral", labelTh: "สีหน้าเรียบเฉย (Neutral)", descriptionEn: "a calm neutral expression" },
  { id: "focused", labelTh: "มุ่งมั่นมีสมาธิ (Focused)", descriptionEn: "a focused, composed expression" },
  { id: "subtle-smile", labelTh: "ยิ้มบางๆ (Subtle Smile)", descriptionEn: "a warm subtle smile" },
  { id: "surprised", labelTh: "ประหลาดใจ (Surprised)", descriptionEn: "a genuine expression of wonder and surprise" },
  { id: "determined", labelTh: "จริงจังแน่วแน่ (Determined)", descriptionEn: "a determined, confident gaze" },
  { id: "emotional", labelTh: "ซาบซึ้งอ่อนโยน (Emotional)", descriptionEn: "a deeply emotive, reflective expression" },
];

export const BODY_MOVEMENT_OPTIONS: SelectOption[] = [
  { id: "natural-breathing", labelTh: "การหายใจและท่าทางธรรมชาติ", descriptionEn: "subtle natural breathing and posture shifts" },
  { id: "head-turn", labelTh: "หันศีรษะช้าๆ", descriptionEn: "a gentle controlled head turn" },
  { id: "hand-gesture", labelTh: "ขยับมือประกอบ", descriptionEn: "fluid hand and arm gestures" },
  { id: "full-body-turn", labelTh: "หมุนตัวเต็มร่าง", descriptionEn: "a smooth full-body pivot" },
  { id: "leaning-forward", labelTh: "โน้มตัวไปข้างหน้า", descriptionEn: "a slight deliberate lean forward" },
];

export const OBJECT_MOVEMENT_OPTIONS: SelectOption[] = [
  { id: "none", labelTh: "ไม่มีการเคลื่อนไหววัตถุเสริม", descriptionEn: "" },
  { id: "floating", labelTh: "ลอยตัวช้าๆ (Floating)", descriptionEn: "nearby objects float gently in mid-air" },
  { id: "rotating", labelTh: "หมุนช้าๆ (Rotating)", descriptionEn: "featured objects rotate smoothly on their axis" },
  { id: "falling", labelTh: "ร่วงหล่นช้าๆ (Falling)", descriptionEn: "delicate elements drift downward in slow motion" },
  { id: "glowing-pulse", labelTh: "แสงกะพริบเป็นจังหวะ", descriptionEn: "luminous elements pulse with a soft rhythmic glow" },
  { id: "flowing-fabric", labelTh: "ผ้าพลิ้วไหวตามแรงลม", descriptionEn: "clothing and fabric ripple fluidly in motion" },
];

export const SUBJECT_POSITION_OPTIONS: SelectOption[] = [
  { id: "center", labelTh: "กึ่งกลางเฟรม (Center)", descriptionEn: "centered in the frame" },
  { id: "rule-of-thirds-left", labelTh: "กฎสามส่วนด้านซ้าย", descriptionEn: "positioned along the left rule-of-thirds line" },
  { id: "rule-of-thirds-right", labelTh: "กฎสามส่วนด้านขวา", descriptionEn: "positioned along the right rule-of-thirds line" },
  { id: "foreground", labelTh: "ระยะใกล้ด้านหน้า (Foreground)", descriptionEn: "prominently placed in the foreground" },
  { id: "midground", labelTh: "ระยะกลาง (Midground)", descriptionEn: "balanced naturally in the midground" },
  { id: "background", labelTh: "ระยะไกลฉากหลัง (Background)", descriptionEn: "framed deeper in the background for scale" },
];

export const WIND_OPTIONS: SelectOption<"none" | "breeze" | "strong">[] = [
  { id: "none", labelTh: "ไม่มีลม", descriptionEn: "" },
  { id: "breeze", labelTh: "ลมพัดอ่อนๆ", descriptionEn: "a gentle breeze stirs hair, fabric, and foliage" },
  { id: "strong", labelTh: "ลมแรง", descriptionEn: "strong cinematic gusts sweep through garments and trees" },
];

export const WATER_OPTIONS: SelectOption<"none" | "ripples" | "rain" | "waves">[] = [
  { id: "none", labelTh: "ไม่มีเอฟเฟกต์น้ำ", descriptionEn: "" },
  { id: "ripples", labelTh: "ผิวน้ำกระเพื่อม", descriptionEn: "soft ripples shimmer across reflective water surfaces" },
  { id: "rain", labelTh: "สายฝนโปรยปราย", descriptionEn: "fine rain streaks fall through the air with wet reflections" },
  { id: "waves", labelTh: "คลื่นน้ำเคลื่อนไหว", descriptionEn: "rolling water waves move naturally across the frame" },
];

export const SMOKE_OPTIONS: SelectOption<"none" | "light-mist" | "volumetric-smoke">[] = [
  { id: "none", labelTh: "ไม่มีควันหรือหมอก", descriptionEn: "" },
  { id: "light-mist", labelTh: "หมอกบางๆ", descriptionEn: "delicate wisps of mist drift low across the scene" },
  { id: "volumetric-smoke", labelTh: "ควันหนามีมิติ", descriptionEn: "volumetric smoke curls slowly through shafts of light" },
];

export const FIRE_OPTIONS: SelectOption<"none" | "flicker" | "embers-and-flames">[] = [
  { id: "none", labelTh: "ไม่มีเปลวไฟ", descriptionEn: "" },
  { id: "flicker", labelTh: "แสงไฟวูบวาบ", descriptionEn: "warm flickering firelight dances across nearby surfaces" },
  { id: "embers-and-flames", labelTh: "เปลวไฟและสะเก็ดไฟ", descriptionEn: "glowing embers rise gently from active cinematic flames" },
];

export const PARTICLES_OPTIONS: SelectOption<"none" | "dust-motes" | "sparks" | "snow-petals">[] = [
  { id: "none", labelTh: "ไม่มีอนุภาค", descriptionEn: "" },
  { id: "dust-motes", labelTh: "ละอองฝุ่นต้องแสง", descriptionEn: "fine golden dust motes float suspended in the air" },
  { id: "sparks", labelTh: "ประกายไฟลอย", descriptionEn: "luminous tiny sparks drift gently across the frame" },
  { id: "snow-petals", labelTh: "หิมะหรือกลีบดอกไม้ปลิว", descriptionEn: "delicate snow or petals drift lazily on air currents" },
];

export const CLOUDS_OPTIONS: SelectOption<"none" | "slow-drift" | "timelapse-clouds">[] = [
  { id: "none", labelTh: "เมฆนิ่ง/ไม่ระบุ", descriptionEn: "" },
  { id: "slow-drift", labelTh: "เมฆลอยช้าๆ", descriptionEn: "soft clouds drift slowly across the sky" },
  { id: "timelapse-clouds", labelTh: "เมฆเคลื่อนเร็วแบบไทม์แลปส์", descriptionEn: "dramatic clouds sweep across the sky in accelerated motion" },
];

export const BACKGROUND_MOVEMENT_OPTIONS: SelectOption<"static" | "subtle-parallax" | "busy-crowd-traffic">[] = [
  { id: "static", labelTh: "ฉากหลังนิ่ง", descriptionEn: "the background remains calm and undisturbed" },
  { id: "subtle-parallax", labelTh: "พารัลแลกซ์ฉากหลังนุ่มนวล", descriptionEn: "the background shifts with smooth cinematic parallax depth" },
  { id: "busy-crowd-traffic", labelTh: "ผู้คนและการจราจรเคลื่อนไหว", descriptionEn: "distant traffic and pedestrians move naturally in soft focus" },
];

export const LIGHTING_STYLE_OPTIONS: SelectOption[] = [
  { id: "golden-hour", labelTh: "แสงเย็นโกลเด้นอาวร์", descriptionEn: "warm golden-hour sunlight" },
  { id: "neon-night", labelTh: "แสงนีออนยามค่ำคืน", descriptionEn: "moody cyan and amber neon night lighting" },
  { id: "studio-soft", labelTh: "แสงสตูดิโอนุ่มนวล", descriptionEn: "balanced softbox studio lighting with crisp rim highlights" },
  { id: "dramatic-noir", labelTh: "แสงเงาเข้มแบบภาพยนตร์", descriptionEn: "high-contrast dramatic chiaroscuro film lighting" },
  { id: "overcast-natural", labelTh: "แสงธรรมชาติฟ้าครึ้ม", descriptionEn: "soft diffused natural overcast daylight" },
  { id: "backlit-rim", labelTh: "แสงย้อนขอบสว่าง (Backlit)", descriptionEn: "luminous backlit rim lighting separating the subject" },
];

export const SHADOW_INTENSITY_OPTIONS: SelectOption<"soft" | "balanced" | "deep">[] = [
  { id: "soft", labelTh: "เงานุ่มนวล (Soft)", descriptionEn: "soft forgiving shadows" },
  { id: "balanced", labelTh: "เงาสมดุล (Balanced)", descriptionEn: "balanced sculptural shadows" },
  { id: "deep", labelTh: "เงาเข้มจัด (Deep)", descriptionEn: "deep dramatic shadows" },
];

export const DEPTH_OF_FIELD_OPTIONS: SelectOption<"deep-focus" | "balanced" | "shallow-bokeh">[] = [
  { id: "deep-focus", labelTh: "ชัดลึกทั้งภาพ (Deep Focus)", descriptionEn: "crisp deep focus across foreground and background" },
  { id: "balanced", labelTh: "ชัดตื้นปานกลาง (Balanced)", descriptionEn: "natural cinematic depth of field" },
  { id: "shallow-bokeh", labelTh: "หน้าชัดหลังเบลอ (Shallow Bokeh)", descriptionEn: "shallow depth of field with creamy cinematic bokeh" },
];

export const MOTION_BLUR_OPTIONS: SelectOption<"none" | "subtle" | "cinematic">[] = [
  { id: "none", labelTh: "ไม่มี Motion Blur", descriptionEn: "crisp shutter clarity with minimal motion blur" },
  { id: "subtle", labelTh: "เบลอการเคลื่อนไหวบางๆ", descriptionEn: "subtle natural 180-degree shutter motion blur" },
  { id: "cinematic", labelTh: "เบลอการเคลื่อนไหวแบบภาพยนตร์", descriptionEn: "expressive cinematic motion blur enhancing speed" },
];

export const ATMOSPHERE_OPTIONS: SelectOption[] = [
  { id: "clean-air", labelTh: "อากาศโปร่งคมชัด", descriptionEn: "crisp clear air" },
  { id: "hazy-glow", labelTh: "หมอกแสงฟุ้งนุ่ม", descriptionEn: "subtle atmospheric haze catching soft light rays" },
  { id: "moody-rain", labelTh: "ชื้นเย็นหลังฝนตก", descriptionEn: "moody rain-washed atmospheric sheen" },
  { id: "dreamy-bloom", labelTh: "ฟุ้งฝันชวนหลงใหล", descriptionEn: "dreamy ethereal highlight bloom" },
  { id: "gritty-film", labelTh: "ดิบเข้มสไตล์ฟิล์ม", descriptionEn: "tactile gritty 35mm film grain atmosphere" },
];

export const COLOR_MOOD_OPTIONS: SelectOption[] = [
  { id: "natural", labelTh: "สีธรรมชาติสมจริง", descriptionEn: "true-to-life natural color grading" },
  { id: "teal-and-orange", labelTh: "โทนฟ้า-ส้มภาพยนตร์", descriptionEn: "cinematic teal-and-orange color grading" },
  { id: "cool-cyber-blue", labelTh: "โทนน้ำเงินเย็นไซไฟ", descriptionEn: "cool slate-blue futuristic color palette" },
  { id: "warm-amber", labelTh: "โทนอุ่นทองอำพัน", descriptionEn: "rich warm amber and golden tones" },
  { id: "monochrome-noir", labelTh: "ขาวดำคลาสสิก (Noir)", descriptionEn: "high-contrast monochrome noir color grade" },
];

export const TIME_OF_DAY_OPTIONS: SelectOption[] = [
  { id: "dawn", labelTh: "รุ่งอรุณ (Dawn)", descriptionEn: "at quiet early dawn" },
  { id: "morning", labelTh: "ยามเช้า (Morning)", descriptionEn: "in fresh morning daylight" },
  { id: "midday", labelTh: "กลางวัน (Midday)", descriptionEn: "under bright midday sun" },
  { id: "golden-hour", labelTh: "ช่วงเย็นแสงทอง (Golden Hour)", descriptionEn: "during late afternoon golden hour" },
  { id: "twilight", labelTh: "พลบค่ำ (Blue Hour / Twilight)", descriptionEn: "during moody blue-hour twilight" },
  { id: "night", labelTh: "กลางคืน (Night)", descriptionEn: "at night" },
];
