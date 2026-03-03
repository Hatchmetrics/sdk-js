import type { HatchmetricsClient } from "@hatchmetrics/core"

/**
 * Register global Node.js process error handlers that capture uncaught exceptions
 * and unhandled promise rejections as `$error` events.
 *
 * - `uncaughtException` → tracked with `fatal: true`, then the process exits
 *   naturally (the error is re-thrown after the flush attempt)
 * - `unhandledRejection` → tracked with `fatal: false`
 *
 * Both handlers call `client.flush()` immediately to maximise the chance of
 * delivery before the process exits or the runtime recycles the container.
 *
 * Called automatically by `init()`. Can also be called manually when using
 * `createClient()` directly.
 *
 * @param client - A HatchmetricsClient instance
 * @returns Cleanup function that removes the process listeners
 *
 * @example
 * ```ts
 * import { createClient, captureGlobalErrors } from "@hatchmetrics/node"
 *
 * const hatch = createClient({ apiKey: "dp_sk_xxx", host: "..." })
 * captureGlobalErrors(hatch)
 * ```
 */
export function captureGlobalErrors(client: HatchmetricsClient): () => void {
  async function handleUncaughtException(error: Error): Promise<void> {
    try {
      client.track("$error", {
        message: error?.message ?? "Unknown error",
        stack: error?.stack,
        error_type: "uncaught_exception",
        fatal: true,
      })
      // Flush immediately — we may be about to exit
      await client.flush()
    } catch {
      // Never interfere with the error reporting path
    }
    // Re-throw so Node.js can perform its default crash behaviour.
    // We must remove our listener first to avoid an infinite loop.
    process.removeListener("uncaughtException", handleUncaughtException)
    throw error
  }

  function handleUnhandledRejection(reason: unknown): void {
    try {
      const isError = reason instanceof Error
      const message = isError ? reason.message : String(reason ?? "Unhandled rejection")
      const stack = isError ? reason.stack : undefined

      client.track("$error", {
        message,
        stack,
        error_type: "unhandled_rejection",
        fatal: false,
      })

      // Fire-and-forget flush — don't await so we don't block the event loop
      client.flush().catch(() => {})
    } catch {
      // Never crash
    }
  }

  process.on("uncaughtException", handleUncaughtException)
  process.on("unhandledRejection", handleUnhandledRejection)

  return () => {
    process.removeListener("uncaughtException", handleUncaughtException)
    process.removeListener("unhandledRejection", handleUnhandledRejection)
  }
}
