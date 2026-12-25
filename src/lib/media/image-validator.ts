export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
] as const;

export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface ImageValidationResult {
  valid: boolean;
  errorMessageTh?: string;
  errorCode?: "EMPTY_FILE" | "INVALID_TYPE" | "FILE_TOO_LARGE";
}

export function validateImageFile(file: {
  name: string;
  type: string;
  size: number;
}): ImageValidationResult {
  if (!file || file.size <= 0) {
    return {
      valid: false,
      errorCode: "EMPTY_FILE",
      errorMessageTh: "ไฟล์ภาพว่างเปล่า กรุณาเลือกไฟล์ภาพที่ถูกต้อง",
    };
  }

  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(
    file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
  );

  if (!hasValidMime || !hasValidExt) {
    return {
      valid: false,
      errorCode: "INVALID_TYPE",
      errorMessageTh:
        "รองรับเฉพาะไฟล์ภาพนามสกุล JPG, JPEG, PNG และ WEBP เท่านั้น",
    };
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      errorCode: "FILE_TOO_LARGE",
      errorMessageTh:
        "ขนาดไฟล์ภาพเกินขีดจำกัด 15 MB กรุณาลดขนาดไฟล์ก่อนอัปโหลด",
    };
  }

  return { valid: true };
}
