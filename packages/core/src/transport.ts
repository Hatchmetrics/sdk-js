import type { AnalyticsEvent, UserTraits } from "./types"
import { SDK_VERSION, SDK_NAME } from "./version"

/**
 * Configuration subset required by the Transport.
 */
interface TransportConfig {
  apiKey: string
  host: string
  waitUntil?: (promise: Promise<unknown>) => void
}

/**
 * HTTP transport for sending analytics data to the Hatchmetrics ingestion API.
 *
 * Features:
 * - Automatic retry with exponential backoff (3 retries, 1s/2s/4s + jitter)
 * - Only retries on network errors and 5xx (not 4xx client errors)
 * - SDK version header on every request (`x-hatchmetrics-sdk: @hatchmetrics/core/0.1.0`)
 * - In-flight request tracking for graceful shutdown via `drain()`
 * - Silent no-op when no API key or host is configured
 * - Warn-once per failure type (no console spam)
 * - `keepalive: true` in browser environments
 * - `waitUntil` hook for serverless environments
 */
export class Transport {
  private inFlightRequests = new Set<Promise<void>>()

  /**
   * When true, all send methods become silent no-ops.
   * Set automatically when no API key or no host is configured.
   */
  private readonly disabled: boolean

  /**
   * Tracks which send types have already logged a failure warning.
   * After the first failure for a given type, subsequent failures are
   * silently dropped to prevent console spam.
   */
  private warnedLabels = new Set<string>()

  constructor(private config: TransportConfig) {
    this.disabled = !config.apiKey || !config.host
  }

  /**
   * Send a batch of analytics events to the ingestion API.
   *
   * @param events - Array of analytics events to send
   */
  async sendEvents(events: AnalyticsEvent[]): Promise<void> {
    const p = this.sendWithRetry(
      `${this.config.host}/api/v1/track/batch`,
      { batch: events },
      "events",
    )
    this.track(p)
    return p
  }

  /**
   * Send an identify call to the identification API.
   *
   * @deprecated Identify calls are now batched via `sendEvents()` as `$identify`
   * system events. This method is kept for direct usage outside the client.
   *
   * @param payload - Identify payload with userId, anonymousId, and traits
   */
  async sendIdentify(payload: {
    userId: string
    anonymousId?: string
    traits?: UserTraits
  }): Promise<void> {
    const p = this.sendWithRetry(`${this.config.host}/api/v1/identify`, payload, "identify")
    this.track(p)
    return p
  }

  /**
   * Wait for all in-flight requests to complete, with a timeout.
   * Used by `client.destroy()` to ensure data is sent before process exit.
   *
   * @param timeoutMs - Maximum time to wait. Default: 2000ms.
   */
  async drain(timeoutMs = 2000): Promise<void> {
    if (this.inFlightRequests.size === 0) return
    const allDone = Promise.all(this.inFlightRequests).then(() => {})
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))
    await Promise.race([allDone, timeout])
  }

  /**
   * Send a request with automatic retry and exponential backoff.
   *
   * Retries up to `maxRetries` times on network errors and 5xx responses.
   * Does NOT retry on 4xx (client errors — bad payload, auth failure, etc.).
   */
  private async sendWithRetry(
    url: string,
    body: unknown,
    label: string,
    maxRetries = 3,
  ): Promise<void> {
    if (this.disabled) return

    const baseDelays = [1000, 2000, 4000]

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.apiKey}`,
            "x-hatchmetrics-sdk": `${SDK_NAME}/${SDK_VERSION}`,
          },
          body: JSON.stringify(body),
          // Keep the request alive if the browser tab closes or navigates away.
          // Node.js (undici) silently ignores this flag.
          keepalive: typeof window !== "undefined",
        })

        if (res.ok) {
          // Successful send — clear any previous warning for this label
          // so future failures will warn again (endpoint recovered).
          this.warnedLabels.delete(label)
          return
        }

        // 4xx: client error, do not retry
        if (res.status >= 400 && res.status < 500) {
          if (!this.warnedLabels.has(label)) {
            this.warnedLabels.add(label)
            console.warn(
              `[@hatchmetrics/core] Failed to send ${label}: ${res.status} ${res.statusText}`,
            )
          }
          return
        }

        // 5xx: server error, retry if attempts remain
        if (attempt < maxRetries) {
          await this.sleep(this.jitter(baseDelays[attempt]))
          continue
        }

        if (!this.warnedLabels.has(label)) {
          this.warnedLabels.add(label)
          console.warn(
            `[@hatchmetrics/core] Failed to send ${label}: ${res.status} ${res.statusText} (exhausted ${maxRetries} retries). Suppressing further warnings.`,
          )
        }
      } catch {
        // Network error, retry if attempts remain
        if (attempt < maxRetries) {
          await this.sleep(this.jitter(baseDelays[attempt]))
          continue
        }
        if (!this.warnedLabels.has(label)) {
          this.warnedLabels.add(label)
          console.warn(
            `[@hatchmetrics/core] Failed to send ${label} (exhausted ${maxRetries} retries). Suppressing further warnings.`,
          )
        }
      }
    }
  }

  /** Add +/- 20% jitter to a delay to prevent thundering herd. */
  private jitter(ms: number): number {
    const factor = 0.8 + Math.random() * 0.4
    return Math.round(ms * factor)
  }

  /** Sleep for the given number of milliseconds. */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  /** Track an in-flight request and remove it when done. */
  private track(promise: Promise<void>): void {
    this.inFlightRequests.add(promise)
    promise.finally(() => this.inFlightRequests.delete(promise))
    // Tell the serverless runtime to keep the function alive until this
    // fetch completes.
    this.config.waitUntil?.(promise)
  }
}
