export type CameraMovementType =
  | "static"
  | "pan"
  | "tilt"
  | "zoom"
  | "dolly"
  | "orbit"
  | "tracking"
  | "crane";

export type CameraDirection =
  | "none"
  | "left"
  | "right"
  | "up"
  | "down"
  | "in"
  | "out"
  | "clockwise"
  | "counter-clockwise";

export type SpeedLevel = "very-slow" | "slow" | "medium" | "fast";

export interface CameraControlsState {
  movement: CameraMovementType;
  angle: string;
  tiltDegrees: number;
  rollDegrees: number;
  orbitDegrees: number;
  speed: SpeedLevel;
  zoomLevel: number;
  direction: CameraDirection;
}

export interface SubjectMotionState {
  characterMovement: string;
  facialExpression: string;
  bodyMovement: string;
  objectMovement: string;
  subjectPosition: string;
  subjectSpeed: SpeedLevel;
}

export interface EnvironmentMotionState {
  wind: "none" | "breeze" | "strong";
  water: "none" | "ripples" | "rain" | "waves";
  smoke: "none" | "light-mist" | "volumetric-smoke";
  fire: "none" | "flicker" | "embers-and-flames";
  particles: "none" | "dust-motes" | "sparks" | "snow-petals";
  clouds: "none" | "slow-drift" | "timelapse-clouds";
  backgroundMovement: "static" | "subtle-parallax" | "busy-crowd-traffic";
}

export interface VisualControlsState {
  lightingStyle: string;
  shadowIntensity: "soft" | "balanced" | "deep";
  depthOfField: "deep-focus" | "balanced" | "shallow-bokeh";
  motionBlur: "none" | "subtle" | "cinematic";
  cinematicAtmosphere: string;
  colorMood: string;
  timeOfDay: string;
}

export interface MotionLabSettings {
  camera: CameraControlsState;
  subject: SubjectMotionState;
  environment: EnvironmentMotionState;
  visual: VisualControlsState;
  originalThaiPrompt: string;
  customEditedPromptEn?: string;
  negativePromptEn: string;
}

export interface MotionPresetRecord {
  id: string;
  name: string;
  description: string;
  settings: MotionLabSettings;
  createdAt: number;
  updatedAt: number;
}

export type ControlSupportLevel =
  | "direct-parameter"
  | "prompt-guidance"
  | "unsupported";

export interface ModelMotionCapabilities {
  modelId: string;
  modelNameTh: string;
  verifiedWithProvider: boolean;
  controls: {
    cameraMovement: ControlSupportLevel;
    cameraAnglesAndDegrees: ControlSupportLevel;
    cameraSpeedAndZoom: ControlSupportLevel;
    physicalCameraRigTelemetry: ControlSupportLevel;
    subjectMotion: ControlSupportLevel;
    environmentMotion: ControlSupportLevel;
    visualControls: ControlSupportLevel;
    negativePrompt: ControlSupportLevel;
  };
}
