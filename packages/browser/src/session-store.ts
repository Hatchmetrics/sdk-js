import { CoreSessionManager } from "@hatchmetrics/core/internal"

const SESSION_KEY = "_hm_sid"
const LAST_ACTIVITY_KEY = "_hm_last_activity"

/**
 * Browser session manager that extends the core session manager with:
 * - Session persistence in `sessionStorage` (survives page reload, not tab close)
 * - Visibility change handling (rotates session if expired while tab was hidden)
 */
export class BrowserSessionManager extends CoreSessionManager {
  private visibilityHandler: (() => void) | null = null
  private hiddenAtMs: number | null = null

  constructor(timeoutMs?: number) {
    // Try to restore session from sessionStorage
    const existingSessionId = getSessionStorage(SESSION_KEY)
    const lastActivityStr = getSessionStorage(LAST_ACTIVITY_KEY)
    const lastActivityMs = lastActivityStr ? parseInt(lastActivityStr, 10) : NaN

    super(timeoutMs, existingSessionId ?? undefined)

    // If we restored a session, check if it's expired based on persisted last activity
    if (existingSessionId && !isNaN(lastActivityMs)) {
      const effectiveTimeout = timeoutMs ?? 30 * 60 * 1000
      if (Date.now() - lastActivityMs > effectiveTimeout) {
        this.rotate()
      }
    }

    // Persist the initial session
    this.persistSession()

    // Set up visibility change listener
    this.setupVisibilityListener()
  }

  /** Reset the inactivity timer and persist to sessionStorage. */
  override touch(): void {
    super.touch()
    this.persistSession()
  }

  /** Rotate the session and persist the new one. */
  override rotate(): string {
    const newId = super.rotate()
    this.persistSession()
    return newId
  }

  /** Clean up the visibility listener and call super.destroy(). */
  override destroy(): void {
    this.removeVisibilityListener()
    super.destroy()
  }

  // ---------------------------------------------------------------------------
  // Visibility handling
  // ---------------------------------------------------------------------------

  private setupVisibilityListener(): void {
    try {
      if (typeof document === "undefined") return

      this.visibilityHandler = () => {
        try {
          if (document.visibilityState === "hidden") {
            this.hiddenAtMs = Date.now()
          } else if (document.visibilityState === "visible") {
            // Tab became visible again — check if session expired while hidden
            if (this.hiddenAtMs !== null && this.isExpired()) {
              this.rotate()
            }
            this.hiddenAtMs = null
          }
        } catch {
          // Never crash
        }
      }

      document.addEventListener("visibilitychange", this.visibilityHandler)
    } catch {
      // Never crash
    }
  }

  private removeVisibilityListener(): void {
    try {
      if (typeof document === "undefined" || this.visibilityHandler === null) {
        return
      }
      document.removeEventListener("visibilitychange", this.visibilityHandler)
      this.visibilityHandler = null
    } catch {
      // Never crash
    }
  }

  // ---------------------------------------------------------------------------
  // Persistence helpers
  // ---------------------------------------------------------------------------

  private persistSession(): void {
    setSessionStorage(SESSION_KEY, this.getSessionId())
    setSessionStorage(LAST_ACTIVITY_KEY, String(Date.now()))
  }
}

// ---------------------------------------------------------------------------
// sessionStorage helpers (module-level, all guarded)
// ---------------------------------------------------------------------------

function getSessionStorage(key: string): string | null {
  try {
    if (typeof sessionStorage === "undefined") return null
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function setSessionStorage(key: string, value: string): void {
  try {
    if (typeof sessionStorage === "undefined") return
    sessionStorage.setItem(key, value)
  } catch {
    // Never crash
  }
}
