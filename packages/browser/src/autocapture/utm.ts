import type { HatchmetricsClient } from "@hatchmetrics/core"

const UTM_CAPTURED_KEY = "_hm_utm_captured"

/** Standard UTM parameters to capture. */
const UTM_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const

/** Additional tracking parameters to capture. */
const EXTRA_PARAMS = ["ref", "fbclid", "gclid", "msclkid"] as const

/**
 * Capture UTM and tracking parameters from the current URL.
 *
 * Parses `window.location.search` for UTM params (`utm_source`, `utm_medium`,
 * etc.) and common click IDs (`fbclid`, `gclid`, `msclkid`). Found params are
 * registered as super properties so they are attached to every subsequent event.
 *
 * Only processes once per session (tracks via `sessionStorage` flag).
 *
 * @param client - Hatchmetrics client instance
 */
export function captureUtmParams(client: HatchmetricsClient): void {
  try {
    if (typeof window === "undefined") return

    // Check if already captured this session
    if (hasSessionFlag()) return

    const params = new URLSearchParams(window.location.search)
    const captured: Record<string, string> = {}

    for (const key of UTM_PARAMS) {
      const value = params.get(key)
      if (value) captured[key] = value
    }

    for (const key of EXTRA_PARAMS) {
      const value = params.get(key)
      if (value) captured[key] = value
    }

    // Only register if we found any params
    if (Object.keys(captured).length > 0) {
      client.register(captured)
    }

    // Set flag regardless — don't re-process even if no params were found
    setSessionFlag()
  } catch {
    // Never crash
  }
}

function hasSessionFlag(): boolean {
  try {
    if (typeof sessionStorage === "undefined") return false
    return sessionStorage.getItem(UTM_CAPTURED_KEY) === "1"
  } catch {
    return false
  }
}

function setSessionFlag(): void {
  try {
    if (typeof sessionStorage === "undefined") return
    sessionStorage.setItem(UTM_CAPTURED_KEY, "1")
  } catch {
    // Never crash
  }
}
