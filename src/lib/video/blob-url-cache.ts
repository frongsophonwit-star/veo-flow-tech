"use client";

const blobUrlMap = new WeakMap<Blob, string>();

/**
 * Returns a stable `blob:` Object URL for the given Blob reference.
 * Reusing the same URL across React Strict Mode double-effects, Fast Refresh,
 * and shot switching prevents premature `ERR_FILE_NOT_FOUND` errors.
 */
export function getStableBlobUrl(blob: Blob): string {
  const existing = blobUrlMap.get(blob);
  if (existing) return existing;
  const created = URL.createObjectURL(blob);
  blobUrlMap.set(blob, created);
  return created;
}

/**
 * Explicitly revokes a Blob's cached Object URL when an asset or shot is permanently deleted.
 */
export function revokeStableBlobUrl(blob: Blob | undefined | null): void {
  if (!blob) return;
  const existing = blobUrlMap.get(blob);
  if (existing) {
    URL.revokeObjectURL(existing);
    blobUrlMap.delete(blob);
  }
}
