import type { HatchmetricsClient } from "@hatchmetrics/core"

/**
 * Set up browser error capture for uncaught exceptions and unhandled promise rejections.
 *
 * - `window.error` events are tracked as `$error` with filename, line/col, and stack trace
 * - `unhandledrejection` events are tracked as `$error` with type `"unhandled_rejection"`
 *
 * All errors are tracked with event type `"error"`.
 *
 * @param client - Hatchmetrics client instance
 * @returns Cleanup function that removes the error listeners
 */
export function setupErrorCapture(client: HatchmetricsClient): () => void {
  if (typeof window === "undefined") return () => {}

  function handleError(event: ErrorEvent): void {
    try {
      const error = event.error
      const stack = error instanceof Error ? error.stack : undefined

      client.track("$error", {
        message: event.message || "Unknown error",
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        stack,
      })
    } catch {
      // Never crash
    }
  }

  function handleRejection(event: PromiseRejectionEvent): void {
    try {
      const reason = event.reason
      const isError = reason instanceof Error
      const message = isError ? reason.message : String(reason ?? "Unhandled rejection")
      const stack = isError ? reason.stack : undefined

      client.track("$error", {
        message,
        type: "unhandled_rejection",
        stack,
      })
    } catch {
      // Never crash
    }
  }

  window.addEventListener("error", handleError)
  window.addEventListener("unhandledrejection", handleRejection)

  return () => {
    try {
      window.removeEventListener("error", handleError)
      window.removeEventListener("unhandledrejection", handleRejection)
    } catch {
      // Never crash
    }
  }
}
