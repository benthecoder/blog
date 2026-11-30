import {
  RETRY_COUNT_MAX,
  RETRY_DELAY_MS_INITIAL,
  RETRY_ATTEMPT_TIMEOUT_MS,
} from "@/config/constants";

export async function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const RETRIABLE_ERROR_CODES = [
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "ECONNREFUSED",
];
const RETRIABLE_ERROR_MESSAGES = ["timeout", "network", "rate limit"];

function isRetriableError(error: unknown): boolean {
  const fields = error as {
    status?: unknown;
    statusCode?: unknown;
    response?: { status?: unknown };
    code?: unknown;
    message?: unknown;
  } | null;
  const status =
    fields?.statusCode ?? fields?.status ?? fields?.response?.status;
  if (
    status === 429 ||
    (typeof status === "number" && status >= 500 && status < 600)
  )
    return true;
  if (
    typeof fields?.code === "string" &&
    RETRIABLE_ERROR_CODES.includes(fields.code)
  )
    return true;
  const message =
    typeof fields?.message === "string" ? fields.message.toLowerCase() : "";
  return RETRIABLE_ERROR_MESSAGES.some((part) => message.includes(part));
}

interface RetryOptions {
  retryCountMax?: number;
  delayMsInitial?: number;
  /** Deadline for each attempt, not the whole retry loop. */
  attemptTimeoutMs?: number;
  shouldRetry?: (error: unknown) => boolean;
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
}

export async function withRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    retryCountMax = RETRY_COUNT_MAX,
    delayMsInitial = RETRY_DELAY_MS_INITIAL,
    attemptTimeoutMs = RETRY_ATTEMPT_TIMEOUT_MS,
    shouldRetry = isRetriableError,
    onRetry,
  } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retryCountMax; attempt++) {
    try {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            const error = Object.assign(new Error("Request timed out"), {
              code: "ETIMEDOUT",
            });
            controller.abort(error);
            reject(error);
          }, attemptTimeoutMs);
        });
        return await Promise.race([
          operation(controller.signal),
          timeoutPromise,
        ]);
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      lastError = error;
      if (attempt >= retryCountMax || !shouldRetry(error)) throw error;
      const delayMs = delayMsInitial * Math.pow(2, attempt);
      if (onRetry) {
        onRetry(error, attempt + 1, delayMs);
      } else {
        const message = error instanceof Error ? error.message : String(error);
        // attempt counts from 0; there are retryCountMax + 1 attempts in all.
        console.log(
          `Attempt ${attempt + 1}/${retryCountMax + 1} failed: ${message}. Retrying in ${delayMs}ms...`
        );
      }
      await wait(delayMs);
    }
  }

  throw lastError;
}

export async function withEmbeddingRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  return withRetry(operation, {
    onRetry: (error, attempt, delayMs) => {
      const status = (error as { response?: { status?: number } })?.response
        ?.status;
      if (status === 429) {
        console.log(
          `Rate limited. Waiting ${delayMs}ms before retry ${attempt}/${RETRY_COUNT_MAX}`
        );
      } else {
        const message = error instanceof Error ? error.message : String(error);
        console.log(
          `Request failed with error: ${message}. Waiting ${delayMs}ms before retry ${attempt}/${RETRY_COUNT_MAX}`
        );
      }
    },
  });
}
