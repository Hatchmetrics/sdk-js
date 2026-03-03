import type { HatchmetricsConfig, HatchmetricsClient, AutocaptureConfig } from "@hatchmetrics/core"
import { noopClient } from "@hatchmetrics/core"
import { Transport, EventBatcher, resolveConfig } from "@hatchmetrics/core/internal"
import { HatchmetricsClient as HatchmetricsClientClass } from "@hatchmetrics/core"

import { BrowserIdentityStore } from "./identity-store"
import { BrowserSessionManager } from "./session-store"
import { isDoNotTrack, OptOutManager } from "./dnt"
import { setupPageviewCapture } from "./autocapture/pageviews"
import { setupClickCapture } from "./autocapture/clicks"
import { setupErrorCapture } from "./autocapture/errors"
import { setupWebVitalsCapture } from "./autocapture/web-vitals"
import { captureUtmParams } from "./autocapture/utm"
import { setupPageLeave } from "./page-leave"

/**
 * Browser-specific configuration.
 * Currently identical to {@link HatchmetricsConfig} — provided as a named type
 * so future browser-only options can be added without breaking changes.
 */
export type BrowserConfig = HatchmetricsConfig

/**
 * Initialize the Hatchmetrics browser SDK.
 *
 * This is the main entry point for browser usage. It:
 * 1. Resolves config from params + environment variables
 * 2. Checks DNT — returns a no-op client if DNT is active and `respectDnt` is true
 * 3. Creates browser identity store (cookie + localStorage)
 * 4. Creates browser session manager with visibility handling
 * 5. Creates the Hatchmetrics client with browser stores injected
 * 6. Sets up auto-capture (pageviews, clicks, errors, web vitals, UTM)
 * 7. Sets up page-leave handling for reliable event delivery
 * 8. Wraps `client.destroy()` to clean up all auto-capture listeners
 *
 * @param config - Optional browser configuration
 * @returns A fully configured HatchmetricsClient
 *
 * @example
 * ```ts
 * import { init } from "@hatchmetrics/browser"
 *
 * const hatch = init({
 *   apiKey: "dp_sk_xxx",
 *   host: "https://app.hatchmetrics.com",
 * })
 *
 * hatch.track("signup", { plan: "pro" })
 * ```
 */
export function init(config?: Partial<BrowserConfig>): HatchmetricsClient {
  const fullConfig: HatchmetricsConfig = { ...config }
  const resolved = resolveConfig(fullConfig)

  // Check DNT
  if (resolved.respectDnt && isDoNotTrack()) {
    return noopClient
  }

  // Check opt-out
  const optOutManager = new OptOutManager()
  if (optOutManager.hasOptedOut()) {
    return noopClient
  }

  // Create browser identity store
  const identityStore = new BrowserIdentityStore({
    cookieDomain: resolved.cookieDomain,
  })

  // Create browser session manager
  const sessionManager = new BrowserSessionManager(resolved.sessionTimeoutMs)

  // Create transport and batcher — we hold references for page-leave handling
  const transport = new Transport({
    apiKey: resolved.apiKey,
    host: resolved.host,
    waitUntil: resolved.waitUntil,
  })

  const batcher = new EventBatcher(
    {
      batchSize: resolved.batchSize,
      flushIntervalMs: resolved.flushIntervalMs,
    },
    (events) => {
      transport.sendEvents(events)
    },
  )

  // Create client with browser stores and our transport/batcher
  const client = new HatchmetricsClientClass(fullConfig, {
    identityStore,
    sessionManager,
    batcher,
    transport,
  })

  // ---------------------------------------------------------------------------
  // Auto-capture setup
  // ---------------------------------------------------------------------------
  const cleanups: (() => void)[] = []
  const autocapture = resolveAutocapture(resolved.autocapture)

  if (autocapture.pageviews) {
    cleanups.push(setupPageviewCapture(client))
  }

  if (autocapture.clicks) {
    cleanups.push(setupClickCapture(client))
  }

  if (autocapture.errors) {
    cleanups.push(setupErrorCapture(client))
  }

  if (autocapture.webVitals) {
    // Web vitals setup is async but we don't block on it
    setupWebVitalsCapture(client).then((cleanup) => {
      if (cleanup) cleanups.push(cleanup)
    })
  }

  if (autocapture.utmParams) {
    captureUtmParams(client)
  }

  // ---------------------------------------------------------------------------
  // Page-leave handling
  // ---------------------------------------------------------------------------
  const pageLeaveCleanup = setupPageLeave(
    () => batcher,
    () => transport,
    { host: resolved.host, apiKey: resolved.apiKey },
  )
  cleanups.push(pageLeaveCleanup)

  // ---------------------------------------------------------------------------
  // Wrap destroy to clean up auto-capture
  // ---------------------------------------------------------------------------
  const originalDestroy = client.destroy.bind(client)
  client.destroy = async (timeoutMs?: number) => {
    // Run all autocapture cleanups
    for (const cleanup of cleanups) {
      try {
        cleanup()
      } catch {
        // Never crash
      }
    }
    cleanups.length = 0

    // Call original destroy
    return originalDestroy(timeoutMs)
  }

  return client
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Resolve autocapture config to a normalized object with all flags. */
function resolveAutocapture(
  config: HatchmetricsConfig["autocapture"],
): Required<AutocaptureConfig> {
  // Default: all enabled
  if (config === undefined || config === true) {
    return {
      pageviews: true,
      clicks: true,
      errors: true,
      webVitals: true,
      utmParams: true,
    }
  }

  // Explicit false: all disabled
  if (config === false) {
    return {
      pageviews: false,
      clicks: false,
      errors: false,
      webVitals: false,
      utmParams: false,
    }
  }

  // Object config: defaults to true for unspecified flags
  return {
    pageviews: config.pageviews ?? true,
    clicks: config.clicks ?? true,
    errors: config.errors ?? true,
    webVitals: config.webVitals ?? true,
    utmParams: config.utmParams ?? true,
  }
}
