/**
 * Core type definitions for the Hatchmetrics SDK.
 *
 * These types define the shape of events, configuration, identity,
 * sessions, and client state used across all Hatchmetrics packages.
 *
 * @module
 */

// ---------------------------------------------------------------------------
// Event types
// ---------------------------------------------------------------------------

/** Supported event types for analytics tracking. */
export type EventType = "pageview" | "click" | "custom" | "error" | "system"

/**
 * Minimum severity level for events to be sent.
 * Events below this level are silently dropped before batching.
 *
 * Order (least → most severe): `"debug"` < `"info"` < `"warn"` < `"error"`
 *
 * - `"debug"` — send everything (development)
 * - `"info"` — skip debug events (default)
 * - `"warn"` — only warnings and errors
 * - `"error"` — only error events (production noise reduction)
 */
export type EventLevel = "debug" | "info" | "warn" | "error"

/** Indicates which SDK layer originated the event. */
export type SdkSource = "client_sdk" | "server_sdk" | "api"

/**
 * A single analytics event sent to the Hatchmetrics ingestion API.
 *
 * At minimum, the `event` field (event name) is required. All other fields
 * are filled in by the SDK when not explicitly provided.
 */
export interface AnalyticsEvent {
  /** Event name (e.g., "signup", "$pageview", "button_click"). Required. */
  event: string
  /** Event category. Defaults to `"custom"`. */
  type?: EventType
  /** Identified user ID (set via `identify()`). */
  userId?: string | null
  /** Anonymous visitor ID (auto-generated, persisted across sessions). */
  anonymousId?: string
  /** Session ID (auto-managed, rotates on inactivity timeout). */
  sessionId?: string
  /** ISO 8601 timestamp. Defaults to `new Date().toISOString()`. */
  timestamp?: string
  /** Page URL or screen name. */
  page?: string | null
  /** Referrer URL. */
  referrer?: string | null
  /** Arbitrary event properties. */
  properties?: Record<string, unknown>
  /** SDK source layer. */
  sdkSource?: SdkSource
  /** SDK version string (e.g., "0.1.0"). */
  sdkVersion?: string
  /** Traffic source label. */
  source?: string | null
  /** Severity level of this event. Used for level-based filtering. Default: `"info"`. */
  level?: EventLevel
  /** W3C trace ID from the originating request (if set via `forRequest()` or `setTraceContext()`). */
  traceId?: string
  /** W3C span ID from the originating request (if set via `forRequest()` or `setTraceContext()`). */
  spanId?: string
  /** Arbitrary request ID (e.g., from X-Request-Id header). */
  requestId?: string
}

// ---------------------------------------------------------------------------
// User & group traits
// ---------------------------------------------------------------------------

/**
 * User traits sent with `identify()` calls.
 * Known fields are typed; arbitrary custom traits are allowed via index signature.
 */
export interface UserTraits {
  email?: string
  name?: string
  plan?: string
  avatar?: string
  source?: string
  country?: string
  device?: string
  browser?: string
  [key: string]: unknown
}

/**
 * Group traits sent with `group()` calls.
 * Known fields are typed; arbitrary custom traits are allowed via index signature.
 */
export interface GroupTraits {
  name?: string
  plan?: string
  [key: string]: unknown
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration for creating a Hatchmetrics client instance.
 *
 * All fields are optional when environment variables are set.
 * Server packages read `HATCHMETRICS_KEY` / `HATCHMETRICS_HOST`.
 * Client packages read `NEXT_PUBLIC_HATCHMETRICS_KEY` / `NEXT_PUBLIC_HATCHMETRICS_HOST`.
 */
export interface HatchmetricsConfig {
  /** Hatchmetrics API key. Set via `HATCHMETRICS_KEY` or `NEXT_PUBLIC_HATCHMETRICS_KEY`. */
  apiKey?: string
  /** API host URL (e.g., "https://app.hatchmetrics.com"). Auto-detected or explicit. */
  host?: string
  /** Events to buffer before flushing. Default: 20 (browser), 50 (server). */
  batchSize?: number
  /** Milliseconds between automatic flushes. Default: 5000 (200ms in serverless). */
  flushIntervalMs?: number
  /** Enable debug console output for all SDK operations. */
  debug?: boolean
  /**
   * Minimum event level to send. Events below this level are silently dropped.
   * Set via `HATCHMETRICS_LEVEL` env var. Default: `"info"`.
   *
   * @example
   * ```ts
   * // In production: only send warnings and errors
   * createClient({ level: "warn" })
   * ```
   */
  level?: EventLevel
  /**
   * Maximum number of breadcrumbs to keep in the ring buffer.
   * Oldest breadcrumbs are evicted when the buffer is full. Default: 20.
   */
  maxBreadcrumbs?: number
  /** Enable automatic event capture. `true` enables all, or pass a config object. */
  autocapture?: boolean | AutocaptureConfig
  /** Respect the browser's Do Not Track setting. Default: `true`. */
  respectDnt?: boolean
  /** Identity persistence strategy. Default: `"cookie+localStorage"`. */
  persistence?: "cookie+localStorage" | "localStorage" | "cookie" | "memory"
  /** Cookie domain for cross-subdomain tracking. */
  cookieDomain?: string
  /** Session inactivity timeout in milliseconds. Default: 30 minutes. */
  sessionTimeoutMs?: number
  /**
   * Hook to inspect, modify, or drop events before they are sent.
   * Return the event (possibly modified) to send it, or return `null` to drop it.
   */
  beforeSend?: (event: BeforeSendEvent) => BeforeSendEvent | null
  /**
   * Called with each outgoing HTTP request promise.
   * Use this to keep a serverless function alive until in-flight requests complete.
   *
   * On Vercel, wired up automatically by `@hatchmetrics/nextjs`.
   * On Cloudflare Workers, pass `ctx.waitUntil.bind(ctx)`.
   */
  waitUntil?: (promise: Promise<unknown>) => void
}

/** Fine-grained configuration for automatic event capture (browser only). */
export interface AutocaptureConfig {
  /** Track page views on navigation. */
  pageviews?: boolean
  /** Track click events on interactive elements. */
  clicks?: boolean
  /** Capture unhandled errors and promise rejections. */
  errors?: boolean
  /** Collect Web Vitals (LCP, FID, CLS, etc.). */
  webVitals?: boolean
  /** Extract and track UTM parameters from the URL. */
  utmParams?: boolean
}

// ---------------------------------------------------------------------------
// beforeSend hook types
// ---------------------------------------------------------------------------

/**
 * Discriminated union for the `beforeSend` hook.
 * Wraps every outgoing event type so the hook can inspect and modify events.
 */
export type BeforeSendEvent =
  | { type: "track"; data: AnalyticsEvent }
  | { type: "identify"; data: { userId: string; anonymousId?: string; traits?: UserTraits } }
  | { type: "group"; data: { groupId: string; traits?: GroupTraits } }

// ---------------------------------------------------------------------------
// Breadcrumbs
// ---------------------------------------------------------------------------

/**
 * A single breadcrumb entry recording a prior user action or event.
 * Breadcrumbs are attached to `$error` events to provide context
 * about what happened before the error occurred.
 */
export interface Breadcrumb {
  /** Category of activity (e.g., "track", "navigation", "ui"). */
  type: string
  /** Human-readable description of the activity. */
  message: string
  /** ISO 8601 timestamp of when this breadcrumb was recorded. */
  timestamp: string
  /** Optional additional data for this breadcrumb. */
  metadata?: Record<string, unknown>
}

// ---------------------------------------------------------------------------
// Client state
// ---------------------------------------------------------------------------

/**
 * Mutable state for a HatchmetricsClient instance.
 * Root clients create this; `child()` clones it for independent mutation.
 */
export interface ClientState {
  /** Identified user ID (set via `identify()`). */
  userId: string | null
  /** Anonymous visitor ID (auto-generated). */
  anonymousId: string
  /** Current session ID. */
  sessionId: string
  /** User traits from the last `identify()` call. */
  traits: UserTraits
  /** Current group ID (set via `group()`). */
  groupId: string | null
  /** Group traits from the last `group()` call. */
  groupTraits: GroupTraits
  /** Properties merged into every `track()` event. */
  superProperties: Record<string, unknown>
  /** When true, all tracking methods become silent no-ops. */
  optedOut: boolean
  /** Ring buffer of recent breadcrumbs (capped at `maxBreadcrumbs`). */
  breadcrumbs: Breadcrumb[]
  /** W3C traceparent trace ID for the current request scope, if set. */
  traceId?: string
  /** W3C traceparent span ID for the current request scope, if set. */
  spanId?: string
  /** Arbitrary request ID (e.g., from X-Request-Id header). */
  requestId?: string
}

// ---------------------------------------------------------------------------
// Identity store
// ---------------------------------------------------------------------------

/**
 * Storage interface for anonymous and user identity.
 *
 * The core package provides `MemoryIdentityStore` (in-memory, no persistence).
 * The browser package overrides this with cookie + localStorage persistence.
 */
export interface IdentityStore {
  /** Get the current anonymous ID. */
  getAnonymousId(): string
  /** Set (persist) the anonymous ID. */
  setAnonymousId(id: string): void
  /** Get the current identified user ID, or null. */
  getUserId(): string | null
  /** Set (persist) the user ID. Pass null to clear. */
  setUserId(id: string | null): void
  /** Clear all stored identity data. */
  clear(): void
}

// ---------------------------------------------------------------------------
// Session manager
// ---------------------------------------------------------------------------

/**
 * Session lifecycle manager.
 *
 * Sessions have an inactivity timeout (default 30 minutes). Each user
 * interaction calls `touch()` to reset the timer. When the timeout expires,
 * the session rotates automatically on the next interaction.
 */
export interface SessionManager {
  /** Get the current session ID. */
  getSessionId(): string
  /** Reset the inactivity timer (called on every user interaction). */
  touch(): void
  /** Check if the session has expired due to inactivity. */
  isExpired(): boolean
  /** End the current session and start a new one. Returns the new session ID. */
  rotate(): string
  /** Called when a new session starts. */
  onSessionStart?: (sessionId: string) => void
  /** Called when a session ends. Receives the duration in milliseconds. */
  onSessionEnd?: (sessionId: string, durationMs: number) => void
  /** Clean up timers and resources. */
  destroy(): void
}
