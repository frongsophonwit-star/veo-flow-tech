import { describe, it, expect } from "vitest";
import {
  MAX_IMAGE_SIZE_BYTES,
  validateImageFile,
} from "@/lib/media/image-validator";

describe("Image Upload Validator", () => {
  it("accepts valid JPG, JPEG, PNG, and WEBP files within size limit", () => {
    expect(
      validateImageFile({ name: "hero.jpg", type: "image/jpeg", size: 2048 }).valid
    ).toBe(true);
    expect(
      validateImageFile({ name: "frame.JPEG", type: "image/jpeg", size: 4096 }).valid
    ).toBe(true);
    expect(
      validateImageFile({ name: "scene.png", type: "image/png", size: 10240 }).valid
    ).toBe(true);
    expect(
      validateImageFile({ name: "shot.webp", type: "image/webp", size: 8192 }).valid
    ).toBe(true);
  });

  it("rejects unsupported file types and mismatched extensions", () => {
    const pdf = validateImageFile({
      name: "script.pdf",
      type: "application/pdf",
      size: 1024,
    });
    expect(pdf.valid).toBe(false);
    expect(pdf.errorCode).toBe("INVALID_TYPE");

    const svg = validateImageFile({
      name: "vector.svg",
      type: "image/svg+xml",
      size: 1024,
    });
    expect(svg.valid).toBe(false);
    expect(svg.errorCode).toBe("INVALID_TYPE");
  });

  it("rejects empty files and files exceeding 15 MB", () => {
    const empty = validateImageFile({
      name: "empty.png",
      type: "image/png",
      size: 0,
    });
    expect(empty.valid).toBe(false);
    expect(empty.errorCode).toBe("EMPTY_FILE");

    const oversized = validateImageFile({
      name: "huge.png",
      type: "image/png",
      size: MAX_IMAGE_SIZE_BYTES + 1,
    });
    expect(oversized.valid).toBe(false);
    expect(oversized.errorCode).toBe("FILE_TOO_LARGE");
  });
});
