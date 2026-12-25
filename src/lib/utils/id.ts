/**
 * Generates an RFC4122 v4 UUID safely in ALL browser contexts, including
 * non-HTTPS LAN URLs (e.g. http://192.168.x.x:3000) where `crypto.randomUUID`
 * is disabled by browsers in insecure contexts.
 */
export function createSafeId(): string {
  const cryptoObj = globalThis.crypto;

  if (typeof cryptoObj?.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }

  if (typeof cryptoObj?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10

    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
      ""
    );
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
      12,
      16
    )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  // Fallback for environments without Web Crypto
  const nowHex = Date.now().toString(16).padStart(12, "0").slice(-12);
  const randHex = () =>
    Math.floor(Math.random() * 0x10000)
      .toString(16)
      .padStart(4, "0");
  return `${randHex()}${randHex()}-${randHex()}-4${randHex().slice(1)}-${(
    8 + Math.floor(Math.random() * 4)
  ).toString(16)}${randHex().slice(1)}-${nowHex}`;
}
