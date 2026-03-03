import type {
  HatchmetricsConfig,
  AnalyticsEvent,
  EventLevel,
  Breadcrumb,
  UserTraits,
  GroupTraits,
  BeforeSendEvent,
  ClientState,
  IdentityStore,
  SessionManager,
} from "./types"
import { EventBatcher } from "./batcher"
import { Transport } from "./transport"
import { MemoryIdentityStore } from "./identity"
import { CoreSessionManager } from "./session"
import { resolveConfig, isConfigValid, EVENT_LEVEL_ORDER } from "./config"
import { createClientState, cloneState, addBreadcrumbToState } from "./state"
import { parseTraceparent } from "./traceparent"
import { SDK_VERSION } from "./version"

/**
 * The main Hatchmetrics analytics client.
 *
 * Provides methods for tracking events, identifying users, managing sessions,
 * and controlling the SDK lifecycle. Designed to never crash the host
 * application — all internal errors are caught and logged as warnings.
 *
 * @example
 * ```ts
 * import { createClient } from "@hatchmetrics/core"
 *
 * const hatch = createClient({
 *   apiKey: "dp_sk_xxx",
 *   host: "https://app.hatchmetrics.com",
 * })
 *
 * hatch.identify("user_123", { email: "user@example.com", plan: "pro" })
 * hatch.track("feature_used", { feature: "export" })
 * ```
 */
export class HatchmetricsClient {
  private readonly batcher: EventBatcher
  private readonly transport: Transport
  private readonly identityStore: IdentityStore
  private readonly sessionManager: SessionManager
  private readonly resolvedConfig: ReturnType<typeof resolveConfig>
  private readonly isRoot: boolean
  private state: ClientState
  private readonly originalConfig: HatchmetricsConfig

  constructor(
    config: HatchmetricsConfig,
    options?: {
      identityStore?: IdentityStore
      sessionManager?: SessionManager
      state?: ClientState
      batcher?: EventBatcher
      transport?: Transport
    },
  ) {
    this.originalConfig = config
    this.resolvedConfig = resolveConfig(config)
    this.isRoot = !options?.batcher

    // Warn if config is missing (only for root instances)
    if (this.isRoot && !isConfigValid(this.resolvedConfig)) {
      const hasKey = !!this.resolvedConfig.apiKey
      const hasHost = !!this.resolvedConfig.host
      if (!hasKey && !hasHost) {
        console.warn(
          "[@hatchmetrics/core] No API key or host configured. Running in local-only mode " +
            "(tracking methods work, but events are not sent). " +
            "Set HATCHMETRICS_KEY and HATCHMETRICS_HOST to enable.",
        )
      } else if (!hasKey) {
        console.warn("[@hatchmetrics/core] No `apiKey` provided. Events will not be sent.")
      } else if (!hasHost) {
        console.warn("[@hatchmetrics/core] No `host` provided. Events will not be sent.")
      }
    }

    // Identity
    this.identityStore = options?.identityStore ?? new MemoryIdentityStore()

    // Session
    this.sessionManager =
      options?.sessionManager ?? new CoreSessionManager(this.resolvedConfig.sessionTimeoutMs)

    // State
    this.state =
      options?.state ??
      createClientState(this.identityStore.getAnonymousId(), this.sessionManager.getSessionId())

    // Transport
    this.transport =
      options?.transport ??
      new Transport({
        apiKey: this.resolvedConfig.apiKey,
        host: this.resolvedConfig.host,
        waitUntil: this.resolvedConfig.waitUntil,
      })

    // Batcher
    this.batcher =
      options?.batcher ??
      new EventBatcher(
        {
          batchSize: this.resolvedConfig.batchSize,
          flushIntervalMs: this.resolvedConfig.flushIntervalMs,
        },
        (events) => {
          this.transport.sendEvents(events)
        },
      )
  }

  // ---------------------------------------------------------------------------
  // Tracking (batched)
  // ---------------------------------------------------------------------------

  /**
   * Track a custom analytics event. Events are batched and sent periodically.
   *
   * @param event - Event name (e.g., "signup", "button_click", "purchase")
   * @param properties - Optional properties to attach to the event
   *
   * @example
   * ```ts
   * hatch.track("feature_used", { feature: "dark_mode", plan: "pro" })
   * ```
   */
  track(event: string, properties?: Record<string, unknown>): void {
    try {
      if (this.state.optedOut) return

      this.touchSession()

      // Error events get "error" level so they always pass level filters
      const isErrorEvent = event === "$error" || event.startsWith("$error")
      const eventLevel: EventLevel = isErrorEvent ? "error" : "info"
      const eventType: AnalyticsEvent["type"] = isErrorEvent ? "error" : "custom"
      const analyticsEvent = this.buildEvent(event, eventType, properties, eventLevel)

      // Level filtering — drop events below the configured minimum
      if (!this.meetsLevel(analyticsEvent.level ?? "info")) return

      // Record breadcrumb for non-error events (errors use the breadcrumb trail, not add to it)
      if (eventLevel !== "error") {
        this.recordBreadcrumb({ type: "track", message: event, timestamp: analyticsEvent.timestamp! })
      }

      // Run beforeSend hook
      const hookResult = this.applyBeforeSend({ type: "track", data: analyticsEvent })
      if (hookResult === null) return

      this.batcher.add((hookResult as { type: "track"; data: AnalyticsEvent }).data)

      if (this.resolvedConfig.debug) {
        console.log("[@hatchmetrics/core] track:", analyticsEvent)
      }
    } catch {
      // Never crash the user's app
    }
  }

  /**
   * Track a page view event. Events are batched and sent periodically.
   *
   * @param name - Page name or URL. In browsers, defaults to `window.location.href`.
   * @param properties - Optional properties to attach to the event
   *
   * @example
   * ```ts
   * hatch.page("/dashboard", { section: "overview" })
   * ```
   */
  page(name?: string, properties?: Record<string, unknown>): void {
    try {
      if (this.state.optedOut) return

      this.touchSession()

      const pageName = name ?? this.getCurrentPage()
      const pageProperties = {
        ...properties,
        ...(pageName ? { page: pageName } : {}),
      }

      const analyticsEvent = this.buildEvent("$pageview", "pageview", pageProperties, "info")
      if (pageName) {
        analyticsEvent.page = pageName
      }

      if (!this.meetsLevel(analyticsEvent.level ?? "info")) return

      this.recordBreadcrumb({
        type: "navigation",
        message: pageName ?? "pageview",
        timestamp: analyticsEvent.timestamp!,
      })

      // Run beforeSend hook
      const hookResult = this.applyBeforeSend({ type: "track", data: analyticsEvent })
      if (hookResult === null) return

      this.batcher.add((hookResult as { type: "track"; data: AnalyticsEvent }).data)

      if (this.resolvedConfig.debug) {
        console.log("[@hatchmetrics/core] page:", analyticsEvent)
      }
    } catch {
      // Never crash the user's app
    }
  }

  // ---------------------------------------------------------------------------
  // Identity (batched via the event batcher)
  // ---------------------------------------------------------------------------

  /**
   * Identify the current user and optionally set user traits.
   * Queued in the event batcher and sent with the next batch flush.
   *
   * @param userId - Unique user identifier from your system
   * @param traits - Optional user traits (email, name, plan, etc.)
   *
   * @example
   * ```ts
   * hatch.identify("user_123", {
   *   email: "user@example.com",
   *   name: "Jane Doe",
   *   plan: "pro",
   * })
   * ```
   */
  identify(userId: string, traits?: UserTraits): void {
    try {
      if (this.state.optedOut) return

      // Update state
      this.state.userId = userId
      if (traits) {
        this.state.traits = { ...this.state.traits, ...traits }
      }

      // Update identity store
      this.identityStore.setUserId(userId)

      // Build identify payload
      const payload = {
        userId,
        anonymousId: this.state.anonymousId,
        traits: this.state.traits,
      }

      // Run beforeSend hook
      const hookResult = this.applyBeforeSend({ type: "identify", data: payload })
      if (hookResult === null) return

      const finalPayload = (
        hookResult as {
          type: "identify"
          data: { userId: string; anonymousId?: string; traits?: UserTraits }
        }
      ).data

      // Build as a system event so it travels through the batcher, not a
      // separate fire-and-forget request. The backend differentiates identify
      // calls by the "$identify" event name and "system" type.
      const identifyEvent = this.buildEvent("$identify", "system", {
        userId: finalPayload.userId,
        anonymousId: finalPayload.anonymousId,
        traits: finalPayload.traits,
      })

      this.batcher.add(identifyEvent)

      if (this.resolvedConfig.debug) {
        console.log("[@hatchmetrics/core] identify:", finalPayload)
      }
    } catch {
      // Never crash the user's app
    }
  }

  /**
   * Associate the current user with a group (company, team, organization).
   * Sends a group event via the track batch endpoint.
   *
   * @param groupId - Unique group identifier
   * @param traits - Optional group traits (name, plan, etc.)
   *
   * @example
   * ```ts
   * hatch.group("company_456", { name: "Acme Inc.", plan: "enterprise" })
   * ```
   */
  group(groupId: string, traits?: GroupTraits): void {
    try {
      if (this.state.optedOut) return

      // Update state
      this.state.groupId = groupId
      if (traits) {
        this.state.groupTraits = { ...this.state.groupTraits, ...traits }
      }

      // Run beforeSend hook
      const hookResult = this.applyBeforeSend({
        type: "group",
        data: { groupId, traits: this.state.groupTraits },
      })
      if (hookResult === null) return

      // Track as a system event
      this.touchSession()
      const event = this.buildEvent("$group", "system", {
        groupId,
        ...this.state.groupTraits,
      })
      this.batcher.add(event)

      if (this.resolvedConfig.debug) {
        console.log("[@hatchmetrics/core] group:", { groupId, traits: this.state.groupTraits })
      }
    } catch {
      // Never crash the user's app
    }
  }

  /**
   * Reset all identity state: clear user, group, traits, super properties,
   * rotate the session, and clear identity stores.
   *
   * Typically called on user logout.
   *
   * @example
   * ```ts
   * hatch.reset() // clear user data on logout
   * ```
   */
  reset(): void {
    try {
      this.state.userId = null
      this.state.traits = {}
      this.state.groupId = null
      this.state.groupTraits = {}
      this.state.superProperties = {}

      this.identityStore.clear()
      this.state.anonymousId = this.identityStore.getAnonymousId()

      this.sessionManager.rotate()
      this.state.sessionId = this.sessionManager.getSessionId()

      if (this.resolvedConfig.debug) {
        console.log("[@hatchmetrics/core] reset: identity cleared, session rotated")
      }
    } catch {
      // Never crash the user's app
    }
  }

  // ---------------------------------------------------------------------------
  // State accessors
  // ---------------------------------------------------------------------------

  /** Get the current anonymous visitor ID. */
  getAnonymousId(): string {
    return this.state.anonymousId
  }

  /** Get the current session ID. */
  getSessionId(): string {
    return this.state.sessionId
  }

  /** Get the current identified user ID, or null if not identified. */
  getUserId(): string | null {
    return this.state.userId
  }

  // ---------------------------------------------------------------------------
  // Super properties
  // ---------------------------------------------------------------------------

  /**
   * Register super properties that are merged into every `track()` event.
   *
   * @param properties - Key-value pairs to merge into all future events
   *
   * @example
   * ```ts
   * hatch.register({ plan: "pro", theme: "dark" })
   * ```
   */
  register(properties: Record<string, unknown>): void {
    Object.assign(this.state.superProperties, properties)
  }

  /**
   * Remove a super property by key.
   *
   * @param key - The property key to remove
   */
  unregister(key: string): void {
    delete this.state.superProperties[key]
  }

  // ---------------------------------------------------------------------------
  // Breadcrumbs
  // ---------------------------------------------------------------------------

  /**
   * Manually add a breadcrumb to the trail.
   * Breadcrumbs are attached to `$error` events to provide context about
   * what happened leading up to the error.
   *
   * @param crumb - Breadcrumb data to record
   *
   * @example
   * ```ts
   * hatch.addBreadcrumb({ type: "ui", message: "clicked checkout button" })
   * ```
   */
  addBreadcrumb(crumb: Omit<Breadcrumb, "timestamp"> & { timestamp?: string }): void {
    try {
      addBreadcrumbToState(
        this.state,
        { ...crumb, timestamp: crumb.timestamp ?? new Date().toISOString() },
        this.resolvedConfig.maxBreadcrumbs,
      )
    } catch {
      // Never crash the user's app
    }
  }

  // ---------------------------------------------------------------------------
  // Trace context (request scoping)
  // ---------------------------------------------------------------------------

  /**
   * Set W3C trace context (traceId + spanId) on this client instance.
   * All subsequent events from this client will include these IDs.
   *
   * Typically called by middleware after extracting a `traceparent` header.
   *
   * @param traceId - 32-char hex trace ID
   * @param spanId - 16-char hex span ID
   * @param requestId - Optional arbitrary request ID (e.g. from X-Request-Id)
   *
   * @example
   * ```ts
   * const ctx = parseTraceparent(req.headers["traceparent"])
   * if (ctx) child.setTraceContext(ctx.traceId, ctx.spanId)
   * ```
   */
  setTraceContext(traceId: string, spanId: string, requestId?: string): void {
    if (traceId) this.state.traceId = traceId
    if (spanId) this.state.spanId = spanId
    if (requestId !== undefined) this.state.requestId = requestId
  }

  // ---------------------------------------------------------------------------
  // Opt-out
  // ---------------------------------------------------------------------------

  /**
   * Opt out of all tracking. All `track()`, `page()`, `identify()`, and `group()`
   * calls become silent no-ops until `optIn()` is called.
   */
  optOut(): void {
    this.state.optedOut = true
  }

  /**
   * Opt back in to tracking after a previous `optOut()` call.
   */
  optIn(): void {
    this.state.optedOut = false
  }

  /**
   * Check whether the client has opted out of tracking.
   *
   * @returns `true` if opted out, `false` otherwise
   */
  hasOptedOut(): boolean {
    return this.state.optedOut
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  /**
   * Flush all buffered events and wait for in-flight requests to complete.
   *
   * @returns Promise that resolves when all pending events have been sent.
   *
   * @example
   * ```ts
   * await hatch.flush() // ensure events are sent before response
   * ```
   */
  async flush(): Promise<void> {
    this.batcher.flush()
    await this.transport.drain()
  }

  /**
   * Stop the batch timer, flush remaining events, clean up sessions,
   * and wait for in-flight requests to complete.
   *
   * @param timeoutMs - Max time to wait for in-flight requests. Default: 2000ms.
   * @returns Promise that resolves when all data is sent or timeout is reached.
   *
   * @example
   * ```ts
   * await hatch.destroy()
   * process.exit(0) // safe — data is confirmed sent
   * ```
   */
  async destroy(timeoutMs?: number): Promise<void> {
    if (!this.isRoot) {
      // Child clients share the parent's batcher and transport.
      // Destroying a child must not stop the shared timer or drain the shared
      // transport — only clean up local session state.
      this.sessionManager.destroy()
      return
    }
    await this.batcher.destroy()
    this.sessionManager.destroy()
    await this.transport.drain(timeoutMs)
  }

  /**
   * Create a child client that shares the transport and batcher with the parent
   * but has its own independent state.
   *
   * Useful for request-scoped tracking in server environments where each
   * request needs its own user context.
   *
   * @param overrides - Optional config overrides for the child
   * @returns A new HatchmetricsClient with cloned state
   *
   * @example
   * ```ts
   * const requestClient = hatch.child()
   * requestClient.identify("user_456")
   * ```
   */
  child(overrides?: Partial<HatchmetricsConfig>): HatchmetricsClient {
    const childConfig = overrides ? { ...this.originalConfig, ...overrides } : this.originalConfig

    return new HatchmetricsClient(childConfig, {
      identityStore: this.identityStore,
      sessionManager: this.sessionManager,
      // cloneState deep-copies breadcrumbs and copies trace context —
      // child mutations (identify, register, breadcrumbs, traceContext)
      // are fully isolated from the parent.
      state: cloneState(this.state),
      batcher: this.batcher,
      transport: this.transport,
    })
  }

  /**
   * Create a request-scoped child client with trace context extracted from
   * an incoming request's `traceparent` header.
   *
   * @param headers - Object or Headers instance with request headers
   * @returns A child client with traceId / spanId set from the traceparent header
   *
   * @example
   * ```ts
   * // Express
   * const requestClient = hatch.forRequest(req.headers)
   * // Hono
   * const requestClient = hatch.forRequest(c.req.raw.headers)
   * ```
   */
  forRequest(
    headers: Record<string, string | string[] | undefined> | Headers,
  ): HatchmetricsClient {
    const child = this.child()

    // Extract traceparent from headers (supports both plain objects and Headers API)
    let traceparentValue: string | null = null
    let requestIdValue: string | null = null

    if (headers instanceof Headers) {
      traceparentValue = headers.get("traceparent")
      requestIdValue = headers.get("x-request-id")
    } else {
      const raw = headers["traceparent"]
      traceparentValue = Array.isArray(raw) ? (raw[0] ?? null) : (raw ?? null)
      const rawReqId = headers["x-request-id"]
      requestIdValue = Array.isArray(rawReqId) ? (rawReqId[0] ?? null) : (rawReqId ?? null)
    }

    const ctx = parseTraceparent(traceparentValue)
    if (ctx) {
      child.setTraceContext(ctx.traceId, ctx.spanId, requestIdValue ?? undefined)
    } else if (requestIdValue) {
      child.setTraceContext("", "", requestIdValue)
    }

    return child
  }

  // ---------------------------------------------------------------------------
  // Internal helpers
  // ---------------------------------------------------------------------------

  /** Touch the session manager and sync the session ID to state. */
  private touchSession(): void {
    this.sessionManager.touch()
    const currentSessionId = this.sessionManager.getSessionId()
    if (currentSessionId !== this.state.sessionId) {
      this.state.sessionId = currentSessionId
    }
  }

  /**
   * Build an AnalyticsEvent with all enrichments applied:
   * super properties, identity, session, timestamps, SDK metadata,
   * trace context, and (for error events) the current breadcrumb trail.
   */
  private buildEvent(
    event: string,
    type: AnalyticsEvent["type"],
    properties?: Record<string, unknown>,
    level: EventLevel = "info",
  ): AnalyticsEvent {
    const isError = type === "error" || event === "$error"

    const built: AnalyticsEvent = {
      event,
      type,
      level,
      properties: {
        ...this.state.superProperties,
        ...properties,
        // Attach the breadcrumb trail to error events so recipients have
        // full context about what happened before the error.
        ...(isError && this.state.breadcrumbs.length > 0
          ? { breadcrumbs: [...this.state.breadcrumbs] }
          : {}),
      },
      userId: this.state.userId,
      anonymousId: this.state.anonymousId,
      sessionId: this.state.sessionId,
      timestamp: new Date().toISOString(),
      sdkVersion: SDK_VERSION,
      sdkSource: this.detectSdkSource(),
    }

    // Attach trace context if set on this client
    if (this.state.traceId) built.traceId = this.state.traceId
    if (this.state.spanId) built.spanId = this.state.spanId
    if (this.state.requestId) built.requestId = this.state.requestId

    return built
  }

  /** Detect the current page URL if in a browser environment. */
  private getCurrentPage(): string | undefined {
    try {
      if (typeof window !== "undefined" && window.location) {
        return window.location.href
      }
    } catch {
      // Not in a browser
    }
    return undefined
  }

  /** Detect whether we're in a browser or server environment. */
  private detectSdkSource(): AnalyticsEvent["sdkSource"] {
    if (typeof window !== "undefined" && typeof document !== "undefined") {
      return "client_sdk"
    }
    return "server_sdk"
  }

  /** Run the beforeSend hook. If the hook throws, pass the event through. */
  private applyBeforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
    if (!this.resolvedConfig.beforeSend) return event
    try {
      return this.resolvedConfig.beforeSend(event)
    } catch {
      return event
    }
  }

  /**
   * Return true if the given level meets or exceeds the configured minimum.
   * Events below the minimum are dropped before batching.
   */
  private meetsLevel(eventLevel: EventLevel): boolean {
    const configIdx = EVENT_LEVEL_ORDER.indexOf(this.resolvedConfig.level)
    const eventIdx = EVENT_LEVEL_ORDER.indexOf(eventLevel)
    return eventIdx >= configIdx
  }

  /**
   * Append a breadcrumb to the state's ring buffer.
   * Internal helper — public API is `addBreadcrumb()`.
   */
  private recordBreadcrumb(crumb: Breadcrumb): void {
    addBreadcrumbToState(this.state, crumb, this.resolvedConfig.maxBreadcrumbs)
  }
}

/**
 * Create a new Hatchmetrics analytics client.
 *
 * @param config - Configuration options (API key, host, etc.)
 * @returns A configured HatchmetricsClient instance
 *
 * @example
 * ```ts
 * import { createClient } from "@hatchmetrics/core"
 *
 * const hatch = createClient({
 *   apiKey: "dp_sk_xxx",
 *   host: "https://app.hatchmetrics.com",
 * })
 * ```
 */
export function createClient(config: HatchmetricsConfig): HatchmetricsClient {
  return new HatchmetricsClient(config)
}
