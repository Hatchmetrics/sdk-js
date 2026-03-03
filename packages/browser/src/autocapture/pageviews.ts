import type { HatchmetricsClient } from "@hatchmetrics/core"

/** Symbol guard to prevent double-registration of history wrappers (HMR-safe). */
const REGISTERED = Symbol.for("hm.pageview.registered")

/**
 * Set up SPA-aware pageview tracking.
 *
 * Tracks:
 * - The initial pageview on setup
 * - `history.pushState` and `history.replaceState` calls (SPA navigations)
 * - `popstate` events (browser back/forward)
 *
 * Debounces duplicate pageviews within 50ms (some frameworks fire multiple
 * navigation events for a single route change).
 *
 * @param client - Hatchmetrics client instance
 * @returns Cleanup function that restores original history methods and removes listeners
 */
export function setupPageviewCapture(client: HatchmetricsClient): () => void {
  if (typeof window === "undefined") return () => {}

  // Guard against double-registration (e.g., HMR, multiple init calls)
  const win = window as unknown as Record<symbol, boolean>
  if (win[REGISTERED]) return () => {}
  win[REGISTERED] = true

  let lastUrl = ""
  let lastTime = 0
  const DEBOUNCE_MS = 50

  function trackPageview(): void {
    try {
      const now = Date.now()
      const url = window.location.href
      if (url === lastUrl && now - lastTime < DEBOUNCE_MS) return
      lastUrl = url
      lastTime = now
      client.page()
    } catch {
      // Never crash
    }
  }

  // Track initial pageview
  trackPageview()

  // Wrap history.pushState
  const originalPushState = history.pushState.bind(history)
  history.pushState = function (...args: Parameters<typeof history.pushState>) {
    originalPushState(...args)
    trackPageview()
  }

  // Wrap history.replaceState
  const originalReplaceState = history.replaceState.bind(history)
  history.replaceState = function (...args: Parameters<typeof history.replaceState>) {
    originalReplaceState(...args)
    trackPageview()
  }

  // Listen for popstate (back/forward)
  const popstateHandler = () => trackPageview()
  window.addEventListener("popstate", popstateHandler)

  // Return cleanup function
  return () => {
    try {
      history.pushState = originalPushState
      history.replaceState = originalReplaceState
      window.removeEventListener("popstate", popstateHandler)
      delete win[REGISTERED]
    } catch {
      // Never crash
    }
  }
}
