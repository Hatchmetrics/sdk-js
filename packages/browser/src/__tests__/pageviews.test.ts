// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { setupPageviewCapture } from "../autocapture/pageviews"
import type { HatchmetricsClient } from "@hatchmetrics/core"

function createMockClient(): HatchmetricsClient {
  return {
    track: vi.fn(),
    page: vi.fn(),
    identify: vi.fn(),
    group: vi.fn(),
    reset: vi.fn(),
    register: vi.fn(),
    unregister: vi.fn(),
    optOut: vi.fn(),
    optIn: vi.fn(),
    hasOptedOut: vi.fn().mockReturnValue(false),
    getAnonymousId: vi.fn().mockReturnValue("anon-1"),
    getSessionId: vi.fn().mockReturnValue("sess-1"),
    getUserId: vi.fn().mockReturnValue(null),
    flush: vi.fn().mockResolvedValue(undefined),
    destroy: vi.fn().mockResolvedValue(undefined),
    child: vi.fn(),
  } as unknown as HatchmetricsClient
}

describe("setupPageviewCapture", () => {
  let cleanup: () => void

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    if (cleanup) cleanup()
    vi.useRealTimers()
  })

  it("tracks initial pageview on setup", () => {
    const client = createMockClient()
    cleanup = setupPageviewCapture(client)

    expect(client.page).toHaveBeenCalledTimes(1)
  })

  it("tracks pageview on history.pushState call", () => {
    const client = createMockClient()
    cleanup = setupPageviewCapture(client)

    // Reset the initial call
    ;(client.page as ReturnType<typeof vi.fn>).mockClear()

    // Advance time to get past debounce
    vi.advanceTimersByTime(100)

    // Simulate SPA navigation
    history.pushState({}, "", "/new-page")

    expect(client.page).toHaveBeenCalledTimes(1)
  })

  it("tracks pageview on popstate event", () => {
    const client = createMockClient()
    cleanup = setupPageviewCapture(client)

    ;(client.page as ReturnType<typeof vi.fn>).mockClear()

    // Advance time past debounce
    vi.advanceTimersByTime(100)

    // Simulate browser back/forward
    window.dispatchEvent(new PopStateEvent("popstate"))

    expect(client.page).toHaveBeenCalledTimes(1)
  })

  it("debounces rapid pushState calls", () => {
    const client = createMockClient()
    cleanup = setupPageviewCapture(client)

    ;(client.page as ReturnType<typeof vi.fn>).mockClear()

    // Rapid pushState calls to the same URL — should be debounced
    history.pushState({}, "", "/same-page")
    history.pushState({}, "", "/same-page")
    history.pushState({}, "", "/same-page")

    // Should only count as 1 because same URL within debounce window
    expect(client.page).toHaveBeenCalledTimes(1)
  })
})
