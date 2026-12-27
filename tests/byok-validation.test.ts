import { describe, it, expect } from "vitest";
import {
  sanitizeApiKeyInput,
  validateGeminiApiKey,
} from "@/lib/ai/byok-validation";

describe("BYOK Gemini API Key Format Validation", () => {
  it("accepts a valid AIza key (including surrounding spaces/newlines) and returns trimmed cleaned value", () => {
    const validKey = "AIzaSyD4x9_ExampleKey-1234567890abcdefG";
    const result = validateGeminiApiKey(`  \n  ${validKey} \r\n `);

    expect(result.valid).toBe(true);
    expect(result.cleaned).toBe(validKey);
    expect(result.messageThai).toBe("รูปแบบ Gemini API Key ถูกต้องพร้อมใช้งาน");
  });

  it("rejects keys not starting with AIza, keys with internal spaces, or too-short strings with a clear Thai message", () => {
    const expectedMsg =
      "รูปแบบคีย์ไม่ถูกต้อง (คีย์ Gemini ต้องขึ้นต้นด้วย AIza และไม่มีเว้นวรรค)";

    const wrongPrefix = validateGeminiApiKey(
      "sk-1234567890abcdefghijklmnopqrstuvwxyz1234"
    );
    expect(wrongPrefix.valid).toBe(false);
    expect(wrongPrefix.messageThai).toBe(expectedMsg);

    const internalSpace = validateGeminiApiKey(
      "AIzaSyD4x9 ExampleKey-1234567890abcdefG"
    );
    expect(internalSpace.valid).toBe(false);
    expect(internalSpace.messageThai).toBe(expectedMsg);

    const tooShort = validateGeminiApiKey("AIza12345");
    expect(tooShort.valid).toBe(false);
    expect(tooShort.cleaned).toBe("AIza12345");
    expect(tooShort.messageThai).toBe(expectedMsg);
  });

  it("returns neutral state for empty or whitespace-only input", () => {
    expect(validateGeminiApiKey("")).toEqual({
      valid: false,
      cleaned: "",
      messageThai: "",
    });
    expect(validateGeminiApiKey("   \n\t  ")).toEqual({
      valid: false,
      cleaned: "",
      messageThai: "",
    });
  });

  it("trims whitespace and newlines for optional fal.ai key inputs", () => {
    expect(sanitizeApiKeyInput("  fal_test_key_123 \n ")).toBe(
      "fal_test_key_123"
    );
  });
});
