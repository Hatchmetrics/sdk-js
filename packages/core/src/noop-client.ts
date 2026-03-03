import type { HatchmetricsClient } from "./client"

const noop = () => {}

/**
 * A HatchmetricsClient-compatible object where every method is a silent no-op.
 *
 * Returned by higher-level packages when configuration is missing or when
 * the SDK is used in unsupported environments (e.g., SSR/SSG with no client).
 *
 * This ensures the SDK never crashes your app — if config is missing,
 * all tracking calls silently do nothing.
 *
 * - No timers, no Transport, no network requests, no console output
 * - `child()` returns the same `noopClient` (no allocation)
 * - `flush()` and `destroy()` resolve immediately
 * - `getAnonymousId()` returns a stable empty string
 * - `getSessionId()` returns a stable empty string
 * - `getUserId()` returns null
 * - `hasOptedOut()` returns false
 */
export const noopClient: HatchmetricsClient = {
  // Tracking — silent
  track: noop,
  page: noop,

  // Identity — silent
  identify: noop,
  group: noop,
  reset: noop,

  // State accessors — return safe defaults
  getAnonymousId: () => "",
  getSessionId: () => "",
  getUserId: () => null,

  // Super properties — silent
  register: noop,
  unregister: noop,

  // Opt-out — silent, reports not opted out
  optOut: noop,
  optIn: noop,
  hasOptedOut: () => false,

  // Lifecycle — resolve immediately
  flush: () => Promise.resolve(),
  destroy: () => Promise.resolve(),

  // Breadcrumbs — silent
  addBreadcrumb: noop,

  // Trace context — silent
  setTraceContext: noop,
  forRequest: () => noopClient,

  // Child — return self (no allocation)
  child: () => noopClient,
} as unknown as HatchmetricsClient
