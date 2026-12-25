import { BUILTIN_SOUND_CATALOG } from "./sound-catalog";
import {
  encodePcmToWavBlob,
  getOrSynthesizeSoundBlob,
} from "./sound-synthesizer";

export { encodePcmToWavBlob };

export interface BuiltinSfxItem {
  id: string;
  nameTh: string;
  descriptionTh: string;
  durationSec: number;
  createBlob: () => Blob;
}

const STARTER_IDS = [
  "cine-whoosh",
  "cine-impact-boom",
  "cine-scifi-glitch",
  "cine-tension-riser",
  "creator-ding",
];

/**
 * Backward-compatible 5 starter SFX items backed by the Phase 1.7 catalog & synthesizer.
 */
export const BUILTIN_SFX_ITEMS: BuiltinSfxItem[] = STARTER_IDS.map((id) => {
  const match = BUILTIN_SOUND_CATALOG.find((item) => item.id === id)!;
  return {
    id: match.id,
    nameTh: match.nameTh,
    descriptionTh: match.descriptionTh,
    durationSec: match.durationSec,
    createBlob: () => getOrSynthesizeSoundBlob(match.id, match.durationSec),
  };
});
