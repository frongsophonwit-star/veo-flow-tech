import "server-only";
import { falVideoAdapter } from "./fal-adapter";
import { geminiPromptAdapter } from "./gemini-adapter";
import type { PromptProviderAdapter, VideoProviderAdapter } from "./types";

export interface ServerProviders {
  video: VideoProviderAdapter;
  prompt: PromptProviderAdapter;
}

let activeProviders: ServerProviders = {
  video: falVideoAdapter,
  prompt: geminiPromptAdapter,
};

export function getServerProviders(): ServerProviders {
  return activeProviders;
}

/**
 * Allows automated tests to inject mocked provider adapters without spending
 * real API credits. Never called in production routes.
 */
export function setServerProvidersForTests(
  overrides: Partial<ServerProviders>
): void {
  activeProviders = {
    video: overrides.video ?? falVideoAdapter,
    prompt: overrides.prompt ?? geminiPromptAdapter,
  };
}

export function resetServerProvidersForTests(): void {
  activeProviders = {
    video: falVideoAdapter,
    prompt: geminiPromptAdapter,
  };
}
