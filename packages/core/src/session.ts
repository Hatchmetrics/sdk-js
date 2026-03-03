import type { SessionManager } from "./types"
import { generateAnonymousId } from "./identity"

/**
 * Core session manager with inactivity-based timeout.
 *
 * Sessions are identified by a UUID and rotate when the inactivity timeout
 * expires (default: 30 minutes). Each user interaction should call `touch()`
 * to reset the timer.
 *
 * Lifecycle callbacks (`onSessionStart`, `onSessionEnd`) fire when sessions
 * rotate, allowing downstream code to send session summary events.
 */
export class CoreSessionManager implements SessionManager {
  private sessionId: string
  private lastActivityMs: number
  private sessionStartMs: number
  private readonly timeoutMs: number

  /** Called when a new session starts. */
  onSessionStart?: (sessionId: string) => void

  /** Called when a session ends. Receives the duration in milliseconds. */
  onSessionEnd?: (sessionId: string, durationMs: number) => void

  /**
   * @param timeoutMs - Inactivity timeout in milliseconds. Default: 30 minutes.
   * @param initialSessionId - Optional initial session ID. If not provided, a new one is generated.
   */
  constructor(timeoutMs?: number, initialSessionId?: string) {
    this.timeoutMs = timeoutMs ?? 30 * 60 * 1000
    this.sessionId = initialSessionId ?? generateSessionId()
    this.lastActivityMs = Date.now()
    this.sessionStartMs = Date.now()
  }

  /** Get the current session ID. If the session has expired, rotates first. */
  getSessionId(): string {
    if (this.isExpired()) {
      this.rotate()
    }
    return this.sessionId
  }

  /** Reset the inactivity timer. Call on every user interaction. */
  touch(): void {
    if (this.isExpired()) {
      this.rotate()
    }
    this.lastActivityMs = Date.now()
  }

  /** Check if the session has expired due to inactivity. */
  isExpired(): boolean {
    return Date.now() - this.lastActivityMs > this.timeoutMs
  }

  /**
   * End the current session and start a new one.
   * Fires `onSessionEnd` for the old session and `onSessionStart` for the new one.
   *
   * @returns The new session ID.
   */
  rotate(): string {
    const oldSessionId = this.sessionId
    const durationMs = Date.now() - this.sessionStartMs

    // Fire end callback for the old session
    try {
      this.onSessionEnd?.(oldSessionId, durationMs)
    } catch {
      // Never crash the user's app
    }

    // Start new session
    this.sessionId = generateSessionId()
    this.lastActivityMs = Date.now()
    this.sessionStartMs = Date.now()

    // Fire start callback for the new session
    try {
      this.onSessionStart?.(this.sessionId)
    } catch {
      // Never crash the user's app
    }

    return this.sessionId
  }

  /** Clean up resources. No-op for the core session manager (no timers). */
  destroy(): void {
    // Core session manager doesn't use timers.
    // Browser session manager may override this to clean up interval timers.
  }
}

/**
 * Generate a session ID using `crypto.randomUUID()`.
 * Falls back to the custom UUID generator if `randomUUID` is unavailable.
 */
function generateSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return generateAnonymousId()
}
