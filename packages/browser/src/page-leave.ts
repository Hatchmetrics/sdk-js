import type { EventBatcher, Transport } from "@hatchmetrics/core/internal"

/**
 * Set up page-leave handling to ensure events are sent when the user navigates
 * away or closes the tab.
 *
 * Uses `pagehide` (preferred over `beforeunload`) and `visibilitychange` to
 * "hidden" as triggers. On trigger, flushes the batcher — the transport's
 * `keepalive: true` on fetch requests ensures they survive page unload.
 *
 * @param getBatcher - Getter for the event batcher (deferred to avoid circular deps)
 * @param _getTransport - Reserved for future sendBeacon fallback
 * @param _config - Reserved for future sendBeacon fallback (API host and key)
 * @returns Cleanup function that removes the page-leave listeners
 */
export function setupPageLeave(
  getBatcher: () => EventBatcher,
  _getTransport: () => Transport,
  _config: { host: string; apiKey: string },
): () => void {
  if (typeof window === "undefined") return () => {}

  let flushed = false

  function handleLeave(): void {
    try {
      if (flushed) return
      flushed = true

      // Primary: flush the batcher. The transport uses `keepalive: true`
      // on fetch requests, which survives page navigation.
      const batcher = getBatcher()
      batcher.flush()
    } catch {
      // Last resort: try flushing again
      try {
        getBatcher().flush()
      } catch {
        // Truly nothing we can do
      }
    }
  }

  function handleVisibilityChange(): void {
    try {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        handleLeave()
      }
    } catch {
      // Never crash
    }
  }

  // Reset flushed flag when page becomes visible again
  function handleVisible(): void {
    try {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        flushed = false
      }
    } catch {
      // Never crash
    }
  }

  window.addEventListener("pagehide", handleLeave)
  document.addEventListener("visibilitychange", handleVisibilityChange)
  document.addEventListener("visibilitychange", handleVisible)

  return () => {
    try {
      window.removeEventListener("pagehide", handleLeave)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      document.removeEventListener("visibilitychange", handleVisible)
    } catch {
      // Never crash
    }
  }
}
