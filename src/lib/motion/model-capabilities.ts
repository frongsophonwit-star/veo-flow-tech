import type {
  ControlSupportLevel,
  ModelMotionCapabilities,
} from "@/types/motion";

export const SUPPORT_LEVEL_META: Record<
  ControlSupportLevel,
  {
    labelTh: string;
    descriptionTh: string;
    badgeVariant: "success" | "warning" | "destructive";
  }
> = {
  "direct-parameter": {
    labelTh: "พารามิเตอร์ที่โมเดลรองรับโดยตรง",
    descriptionTh:
      "ส่งเป็นฟิลด์พารามิเตอร์แยกไปยัง API ของโมเดลโดยตรง (ยืนยันในระยะที่ 4)",
    badgeVariant: "success",
  },
  "prompt-guidance": {
    labelTh: "แนวทางพรอมต์เท่านั้น (Prompt Guidance)",
    descriptionTh:
      "แปลงเป็นคำสั่งภาษาอังกฤษในพรอมต์ ไม่ใช่การควบคุมมุมกล้องเชิงกายภาพแบบแม่นยำ 100%",
    badgeVariant: "warning",
  },
  unsupported: {
    labelTh: "ยังไม่รองรับโดยตรง",
    descriptionTh:
      "โมเดลนี้ไม่มีพารามิเตอร์ควบคุมระดับฮาร์ดแวร์/องศาแม่นยำโดยตรง",
    badgeVariant: "destructive",
  },
};

/**
 * Capability map prepared for Phase 4 provider verification.
 * Never claims prompt-based camera controls provide exact physical camera control.
 */
export const MODEL_MOTION_CAPABILITIES: Record<string, ModelMotionCapabilities> =
  {
    "fal-hailuo-candidate": {
      modelId: "fal-hailuo-candidate",
      modelNameTh: "Hailuo H3 Max Turbo (รุ่นเป้าหมาย — รอยืนยันระยะที่ 4)",
      verifiedWithProvider: false,
      controls: {
        cameraMovement: "prompt-guidance",
        cameraAnglesAndDegrees: "prompt-guidance",
        cameraSpeedAndZoom: "prompt-guidance",
        physicalCameraRigTelemetry: "unsupported",
        subjectMotion: "prompt-guidance",
        environmentMotion: "prompt-guidance",
        visualControls: "prompt-guidance",
        negativePrompt: "prompt-guidance",
      },
    },
    "fal-kling-candidate": {
      modelId: "fal-kling-candidate",
      modelNameTh: "Kling V3 (รุ่นเป้าหมาย — รอยืนยันระยะที่ 4)",
      verifiedWithProvider: false,
      controls: {
        cameraMovement: "prompt-guidance",
        cameraAnglesAndDegrees: "prompt-guidance",
        cameraSpeedAndZoom: "prompt-guidance",
        physicalCameraRigTelemetry: "unsupported",
        subjectMotion: "prompt-guidance",
        environmentMotion: "prompt-guidance",
        visualControls: "prompt-guidance",
        negativePrompt: "direct-parameter",
      },
    },
  };

export function getModelMotionCapabilities(
  modelId: string
): ModelMotionCapabilities {
  return (
    MODEL_MOTION_CAPABILITIES[modelId] ??
    MODEL_MOTION_CAPABILITIES["fal-hailuo-candidate"]
  );
}
