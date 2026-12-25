export interface FormattedStudioError {
  userMessageTh: string;
  technicalError: string;
  context: string;
}

/**
 * Logs the original English technical error for developers while returning
 * a clear Thai explanation for the user interface.
 */
export function logAndFormatError(
  context: string,
  error: unknown,
  userMessageTh: string
): FormattedStudioError {
  const technicalError =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "Unknown technical error";

  console.error(`[VEO_FLOW_TECH:${context}]`, error);

  return {
    userMessageTh,
    technicalError,
    context,
  };
}
