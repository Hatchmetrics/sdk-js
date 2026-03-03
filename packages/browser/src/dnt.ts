const OPT_OUT_KEY = "_hm_opt_out"

/**
 * Check if the browser has Do Not Track or Global Privacy Control enabled.
 *
 * Checks (in order):
 * 1. `navigator.doNotTrack` (standard)
 * 2. `window.doNotTrack` (legacy IE/Safari)
 * 3. `navigator.globalPrivacyControl` (GPC)
 *
 * @returns `true` if any DNT/GPC signal is active
 */
export function isDoNotTrack(): boolean {
  try {
    if (typeof navigator === "undefined") return false

    // Standard DNT header
    if (navigator.doNotTrack === "1") return true

    // Legacy window.doNotTrack (IE/old Safari)
    if (typeof window !== "undefined" && (window as WindowWithDNT).doNotTrack === "1") {
      return true
    }

    // Global Privacy Control
    if ((navigator as NavigatorWithGPC).globalPrivacyControl === true) {
      return true
    }
  } catch {
    // Never crash
  }

  return false
}

/**
 * Manages user opt-out state via localStorage.
 *
 * When a user opts out, a flag is persisted so the decision survives page
 * reloads and browser restarts. The SDK checks this on init to skip all
 * tracking for opted-out users.
 */
export class OptOutManager {
  private readonly key: string

  constructor(key?: string) {
    this.key = key ?? OPT_OUT_KEY
  }

  /** Set the opt-out flag in localStorage. */
  optOut(): void {
    try {
      if (typeof localStorage === "undefined") return
      localStorage.setItem(this.key, "1")
    } catch {
      // Never crash
    }
  }

  /** Remove the opt-out flag from localStorage. */
  optIn(): void {
    try {
      if (typeof localStorage === "undefined") return
      localStorage.removeItem(this.key)
    } catch {
      // Never crash
    }
  }

  /** Check if the user has opted out. */
  hasOptedOut(): boolean {
    try {
      if (typeof localStorage === "undefined") return false
      return localStorage.getItem(this.key) === "1"
    } catch {
      return false
    }
  }
}

// ---------------------------------------------------------------------------
// Augmented type declarations for non-standard browser APIs
// ---------------------------------------------------------------------------

interface WindowWithDNT {
  doNotTrack?: string
}

interface NavigatorWithGPC {
  globalPrivacyControl?: boolean
}
