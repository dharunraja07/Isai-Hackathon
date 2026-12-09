export function formatAiErrorMessage(
  error,
  fallbackMessage = 'Unable to process your AI request right now.'
) {
  if (error?.response?.status === 429) {
    const retryAfter =
      error?.response?.data?.data?.retryAfterSeconds ||
      Number.parseInt(error?.response?.headers?.['retry-after'], 10);
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
      return `AI request limit reached. Please wait ${retryAfter} second${
        retryAfter === 1 ? '' : 's'
      } before trying again.`;
    }
    return (
      error?.response?.data?.message ||
      'AI request limit reached. Please wait a moment before trying again.'
    );
  }
  return error?.response?.data?.message || fallbackMessage;
}

