import {
  CAMERA_ANGLES,
  CAMERA_MOVEMENTS,
  ENVIRONMENT_MOTIONS,
  LIGHTING_ATMOSPHERES,
} from "@/config/studio-config";
import {
  ATMOSPHERE_OPTIONS,
  BACKGROUND_MOVEMENT_OPTIONS,
  BODY_MOVEMENT_OPTIONS,
  CAMERA_ANGLE_OPTIONS,
  CAMERA_DIRECTION_OPTIONS,
  CAMERA_MOVEMENT_OPTIONS,
  CHARACTER_MOVEMENT_OPTIONS,
  CLOUDS_OPTIONS,
  COLOR_MOOD_OPTIONS,
  DEPTH_OF_FIELD_OPTIONS,
  FACIAL_EXPRESSION_OPTIONS,
  FIRE_OPTIONS,
  LIGHTING_STYLE_OPTIONS,
  MOTION_BLUR_OPTIONS,
  OBJECT_MOVEMENT_OPTIONS,
  PARTICLES_OPTIONS,
  SHADOW_INTENSITY_OPTIONS,
  SMOKE_OPTIONS,
  SPEED_OPTIONS,
  SUBJECT_POSITION_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  WATER_OPTIONS,
  WIND_OPTIONS,
  type SelectOption,
} from "@/config/motion-config";
import type { MotionLabSettings } from "@/types/motion";

export interface MotionGuidanceInput {
  cameraMovementId: string;
  cameraAngleId: string;
  subjectMovementEn: string;
  environmentMotionId: string;
  lightingAtmosphereId: string;
  negativePromptEn: string;
}

export interface CompiledMotionGuidance {
  promptInstructionEn: string;
  negativePromptEn: string;
}

/**
 * Legacy Phase 1 helper preserved for compatibility.
 */
export function compileMotionGuidance(
  input: MotionGuidanceInput
): CompiledMotionGuidance {
  const parts: string[] = [];

  const cameraMove = CAMERA_MOVEMENTS.find(
    (item) => item.id === input.cameraMovementId
  );
  if (cameraMove?.instructionEn) {
    parts.push(cameraMove.instructionEn);
  }

  const cameraAngle = CAMERA_ANGLES.find(
    (item) => item.id === input.cameraAngleId
  );
  if (cameraAngle?.instructionEn) {
    parts.push(cameraAngle.instructionEn);
  }

  if (input.subjectMovementEn.trim()) {
    parts.push(`subject motion: ${input.subjectMovementEn.trim()}`);
  }

  const envMotion = ENVIRONMENT_MOTIONS.find(
    (item) => item.id === input.environmentMotionId
  );
  if (envMotion?.instructionEn) {
    parts.push(envMotion.instructionEn);
  }

  const lighting = LIGHTING_ATMOSPHERES.find(
    (item) => item.id === input.lightingAtmosphereId
  );
  if (lighting?.instructionEn) {
    parts.push(lighting.instructionEn);
  }

  return {
    promptInstructionEn: parts.join(", "),
    negativePromptEn: input.negativePromptEn.trim(),
  };
}

function findDesc<T extends string>(
  options: SelectOption<T>[],
  id: T
): string {
  return options.find((item) => item.id === id)?.descriptionEn ?? "";
}

export interface CompiledMotionLabPrompt {
  originalThaiPrompt: string;
  cameraInstructionEn: string;
  subjectInstructionEn: string;
  environmentInstructionEn: string;
  visualInstructionEn: string;
  enhancedEnglishPrompt: string;
  negativePromptEn: string;
}

/**
 * Converts Motion Lab controls into natural, professional English video
 * generation instructions while preserving each section separately.
 */
export function compileMotionLabPrompt(
  settings: MotionLabSettings
): CompiledMotionLabPrompt {
  const { camera, subject, environment, visual } = settings;

  // 1. Camera instruction (natural professional sentence)
  const speedText = findDesc(SPEED_OPTIONS, camera.speed);
  const angleText = findDesc(CAMERA_ANGLE_OPTIONS, camera.angle);
  const directionText = findDesc(CAMERA_DIRECTION_OPTIONS, camera.direction);
  const moveBase = findDesc(CAMERA_MOVEMENT_OPTIONS, camera.movement);

  let cameraCore = "";
  if (camera.movement === "orbit") {
    const degPart =
      camera.orbitDegrees > 0
        ? ` through a smooth ${camera.orbitDegrees}-degree arc`
        : "";
    const dirPart = directionText ? ` (${directionText})` : "";
    cameraCore = `The camera ${speedText} orbits around the subject${degPart}${dirPart}, maintaining consistent framing and cinematic depth`;
  } else if (camera.movement === "static") {
    cameraCore = `The camera ${moveBase}, preserving clean composition`;
  } else {
    const dirPart = directionText ? ` ${directionText}` : "";
    cameraCore = `The camera ${speedText} ${moveBase}${dirPart}`;
  }

  const cameraDetails: string[] = [];
  if (angleText) cameraDetails.push(`shot ${angleText}`);
  if (camera.tiltDegrees !== 0) {
    const tiltDir = camera.tiltDegrees > 0 ? "upward" : "downward";
    cameraDetails.push(
      `with a ${Math.abs(camera.tiltDegrees)}-degree ${tiltDir} tilt`
    );
  }
  if (camera.rollDegrees !== 0) {
    const rollDir = camera.rollDegrees > 0 ? "clockwise" : "counter-clockwise";
    cameraDetails.push(
      `with a subtle ${Math.abs(camera.rollDegrees)}-degree ${rollDir} roll`
    );
  }
  if (camera.zoomLevel !== 1) {
    const zoomPhrase =
      camera.zoomLevel > 1
        ? `zooming in to ${camera.zoomLevel.toFixed(1)}x magnification`
        : `widening out to ${camera.zoomLevel.toFixed(1)}x field of view`;
    cameraDetails.push(zoomPhrase);
  }

  const cameraInstructionEn =
    cameraDetails.length > 0
      ? `${cameraCore}, ${cameraDetails.join(", ")}.`
      : `${cameraCore}.`;

  // 2. Subject movement instruction
  const charMove = findDesc(CHARACTER_MOVEMENT_OPTIONS, subject.characterMovement);
  const facial = findDesc(FACIAL_EXPRESSION_OPTIONS, subject.facialExpression);
  const body = findDesc(BODY_MOVEMENT_OPTIONS, subject.bodyMovement);
  const objMove = findDesc(OBJECT_MOVEMENT_OPTIONS, subject.objectMovement);
  const position = findDesc(SUBJECT_POSITION_OPTIONS, subject.subjectPosition);
  const subjectSpeed = findDesc(SPEED_OPTIONS, subject.subjectSpeed);

  const subjectClauses: string[] = [];
  if (charMove) {
    subjectClauses.push(
      `The subject ${position ? `is ${position} and ` : ""}${charMove} ${subjectSpeed}`
    );
  }
  if (facial) {
    subjectClauses.push(`showing ${facial}`);
  }
  if (body) {
    subjectClauses.push(`with ${body}`);
  }
  if (objMove) {
    subjectClauses.push(`while ${objMove}`);
  }

  const subjectInstructionEn =
    subjectClauses.length > 0 ? `${subjectClauses.join(", ")}.` : "";

  // 3. Environment motion instruction
  const envClauses = [
    findDesc(WIND_OPTIONS, environment.wind),
    findDesc(WATER_OPTIONS, environment.water),
    findDesc(SMOKE_OPTIONS, environment.smoke),
    findDesc(FIRE_OPTIONS, environment.fire),
    findDesc(PARTICLES_OPTIONS, environment.particles),
    findDesc(CLOUDS_OPTIONS, environment.clouds),
    findDesc(BACKGROUND_MOVEMENT_OPTIONS, environment.backgroundMovement),
  ].filter(Boolean);

  const environmentInstructionEn =
    envClauses.length > 0
      ? `In the environment, ${envClauses.join("; ")}.`
      : "";

  // 4. Visual controls instruction
  const lighting = findDesc(LIGHTING_STYLE_OPTIONS, visual.lightingStyle);
  const shadows = findDesc(SHADOW_INTENSITY_OPTIONS, visual.shadowIntensity);
  const dof = findDesc(DEPTH_OF_FIELD_OPTIONS, visual.depthOfField);
  const blur = findDesc(MOTION_BLUR_OPTIONS, visual.motionBlur);
  const atmosphere = findDesc(ATMOSPHERE_OPTIONS, visual.cinematicAtmosphere);
  const colorMood = findDesc(COLOR_MOOD_OPTIONS, visual.colorMood);
  const timeOfDay = findDesc(TIME_OF_DAY_OPTIONS, visual.timeOfDay);

  const visualClauses = [
    lighting ? `Illuminated by ${lighting}${timeOfDay ? ` ${timeOfDay}` : ""}` : "",
    shadows ? `with ${shadows}` : "",
    dof,
    blur,
    atmosphere,
    colorMood,
  ].filter(Boolean);

  const visualInstructionEn =
    visualClauses.length > 0 ? `${visualClauses.join(", ")}.` : "";

  const generatedCombined = [
    cameraInstructionEn,
    subjectInstructionEn,
    environmentInstructionEn,
    visualInstructionEn,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    originalThaiPrompt: settings.originalThaiPrompt.trim(),
    cameraInstructionEn,
    subjectInstructionEn,
    environmentInstructionEn,
    visualInstructionEn,
    enhancedEnglishPrompt:
      settings.customEditedPromptEn?.trim() || generatedCombined,
    negativePromptEn: settings.negativePromptEn.trim(),
  };
}
