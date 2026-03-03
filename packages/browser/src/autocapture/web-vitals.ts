import type { HatchmetricsClient } from "@hatchmetrics/core"

/** Shape of the web-vitals metric callback argument. */
interface WebVitalMetric {
  value: number
  rating: string
}

/** Shape of the web-vitals module API (subset we use). */
interface WebVitalsModule {
  onCLS?: (cb: (metric: WebVitalMetric) => void) => void
  onFID?: (cb: (metric: WebVitalMetric) => void) => void
  onLCP?: (cb: (metric: WebVitalMetric) => void) => void
  onINP?: (cb: (metric: WebVitalMetric) => void) => void
  onTTFB?: (cb: (metric: WebVitalMetric) => void) => void
}

/**
 * Dynamically import web-vitals using a variable to prevent TypeScript
 * from statically resolving the module (it's an optional peer dep).
 */
async function loadWebVitals(): Promise<WebVitalsModule | null> {
  try {
    // Use a variable to prevent static analysis from resolving the module
    const moduleName = "web-vitals"
    return (await import(/* webpackIgnore: true */ moduleName)) as WebVitalsModule
  } catch {
    return null
  }
}

/**
 * Set up Web Vitals tracking via the optional `web-vitals` peer dependency.
 *
 * Dynamically imports `web-vitals` — if the package is not installed, returns
 * `null` gracefully (no error). Each metric (CLS, FID, LCP, INP, TTFB) is
 * tracked as a `$web_vital` event with the metric name, value, and rating.
 *
 * @param client - Hatchmetrics client instance
 * @returns Cleanup function, or `null` if web-vitals is not available
 */
export async function setupWebVitalsCapture(
  client: HatchmetricsClient,
): Promise<(() => void) | null> {
  try {
    const webVitals = await loadWebVitals()
    if (!webVitals) return null

    // Track each metric. The web-vitals library calls the callback once per
    // metric (or on visibility change for CLS).
    const trackMetric = (metric: string) => (entry: WebVitalMetric) => {
      try {
        client.track("$web_vital", {
          metric,
          value: entry.value,
          rating: entry.rating,
        })
      } catch {
        // Never crash
      }
    }

    if (webVitals.onCLS) webVitals.onCLS(trackMetric("CLS"))
    if (webVitals.onFID) webVitals.onFID(trackMetric("FID"))
    if (webVitals.onLCP) webVitals.onLCP(trackMetric("LCP"))
    if (webVitals.onINP) webVitals.onINP(trackMetric("INP"))
    if (webVitals.onTTFB) webVitals.onTTFB(trackMetric("TTFB"))

    // web-vitals v3+ does not provide an unsubscribe mechanism.
    // Return a no-op cleanup for consistency.
    return () => {}
  } catch {
    // web-vitals not installed or failed to load — graceful degradation
    return null
  }
}
