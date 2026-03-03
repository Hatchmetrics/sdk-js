import type { AnalyticsEvent } from "./types"

/**
 * Batches analytics events and flushes them periodically or when the buffer
 * reaches `batchSize`.
 *
 * Features:
 * - Configurable batch size and flush interval
 * - Adaptive: detects serverless environments and uses shorter flush intervals
 * - `destroy()` stops the timer and performs a final flush
 *
 * @example
 * ```ts
 * const batcher = new EventBatcher(
 *   { batchSize: 20, flushIntervalMs: 5000 },
 *   (events) => transport.sendEvents(events),
 * )
 * batcher.add(event)
 * await batcher.destroy() // final flush
 * ```
 */
export class EventBatcher {
  private buffer: AnalyticsEvent[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private readonly batchSize: number
  private readonly flushIntervalMs: number

  /**
   * @param config - Batch size and flush interval configuration
   * @param onFlush - Callback invoked with the batch of events when flushing
   */
  constructor(
    config: { batchSize?: number; flushIntervalMs?: number },
    private onFlush: (events: AnalyticsEvent[]) => void,
  ) {
    this.batchSize = config.batchSize ?? 20
    this.flushIntervalMs = config.flushIntervalMs ?? this.detectFlushInterval()
    this.startTimer()
  }

  /**
   * Add an event to the buffer. If the buffer reaches `batchSize`, flushes immediately.
   *
   * @param event - The analytics event to buffer
   */
  add(event: AnalyticsEvent): void {
    this.buffer.push(event)
    if (this.buffer.length >= this.batchSize) {
      this.flush()
    }
  }

  /**
   * Flush all buffered events immediately.
   * No-op if the buffer is empty.
   */
  flush(): void {
    if (this.buffer.length === 0) return
    const events = [...this.buffer]
    this.buffer = []
    try {
      this.onFlush(events)
    } catch {
      // Never crash the user's app — silently drop the batch
    }
  }

  /**
   * Stop the flush timer and perform a final flush.
   * Call this during shutdown to ensure no events are lost.
   */
  async destroy(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.flush()
  }

  /** Start the periodic flush timer. */
  private startTimer(): void {
    this.timer = setInterval(() => this.flush(), this.flushIntervalMs)
    // Allow Node.js to exit even if the timer is still running
    if (typeof this.timer === "object" && "unref" in this.timer) {
      this.timer.unref()
    }
  }

  /**
   * Detect the appropriate flush interval based on environment.
   * Serverless environments (Vercel, AWS Lambda) use 200ms to flush
   * before the function freezes.
   */
  private detectFlushInterval(): number {
    try {
      if (typeof process !== "undefined" && process.env) {
        if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
          return 200
        }
      }
    } catch {
      // process may not be accessible
    }
    return 5000
  }
}
