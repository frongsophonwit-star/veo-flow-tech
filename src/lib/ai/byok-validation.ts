export interface GeminiKeyValidationResult {
  valid: boolean;
  cleaned: string;
  messageThai: string;
}

export const GEMINI_AI_STUDIO_APIKEY_URL =
  "https://aistudio.google.com/app/apikey";

const GEMINI_API_KEY_PATTERN = /^AIza[0-9A-Za-z\-_]{30,50}$/;

/**
 * Trims leading/trailing whitespace and newlines from an API key input.
 */
export function sanitizeApiKeyInput(raw: string): string {
  return raw.trim();
}

/**
 * Validates a Google Gemini API key format client-side without network calls.
 * - Empty input returns a neutral state (valid: false, messageThai: "").
 * - Valid Gemini keys start with "AIza", contain no whitespace, and match 34-54 total chars.
 */
export function validateGeminiApiKey(raw: string): GeminiKeyValidationResult {
  const cleaned = sanitizeApiKeyInput(raw);

  if (!cleaned) {
    return {
      valid: false,
      cleaned: "",
      messageThai: "",
    };
  }

  if (GEMINI_API_KEY_PATTERN.test(cleaned)) {
    return {
      valid: true,
      cleaned,
      messageThai: "รูปแบบ Gemini API Key ถูกต้องพร้อมใช้งาน",
    };
  }

  return {
    valid: false,
    cleaned,
    messageThai:
      "รูปแบบคีย์ไม่ถูกต้อง (คีย์ Gemini ต้องขึ้นต้นด้วย AIza และไม่มีเว้นวรรค)",
  };
}
