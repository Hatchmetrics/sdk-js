// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { captureUtmParams } from "../autocapture/utm"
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

function setUrl(search: string) {
  Object.defineProperty(window, "location", {
    value: { ...window.location, search, href: `http://localhost${search}` },
    writable: true,
    configurable: true,
  })
}

describe("captureUtmParams", () => {
  beforeEach(() => {
    // Clear sessionStorage flag before each test
    sessionStorage.clear()
  })

  afterEach(() => {
    sessionStorage.clear()
    // Restore window.location
    Object.defineProperty(window, "location", {
      value: new URL("http://localhost"),
      writable: true,
      configurable: true,
    })
  })

  it("parses utm_source, utm_medium, utm_campaign from URL", () => {
    setUrl("?utm_source=google&utm_medium=cpc&utm_campaign=spring_sale")
    const client = createMockClient()

    captureUtmParams(client)

    expect(client.register).toHaveBeenCalledWith(
      expect.objectContaining({
        utm_source: "google",
        utm_medium: "cpc",
        utm_campaign: "spring_sale",
      }),
    )
  })

  it("parses utm_term and utm_content", () => {
    setUrl("?utm_term=analytics+sdk&utm_content=banner_ad")
    const client = createMockClient()

    captureUtmParams(client)

    expect(client.register).toHaveBeenCalledWith(
      expect.objectContaining({
        utm_term: "analytics sdk",
        utm_content: "banner_ad",
      }),
    )
  })

  it("parses fbclid, gclid, ref", () => {
    setUrl("?fbclid=fb123&gclid=gc456&ref=partner_site")
    const client = createMockClient()

    captureUtmParams(client)

    expect(client.register).toHaveBeenCalledWith(
      expect.objectContaining({
        fbclid: "fb123",
        gclid: "gc456",
        ref: "partner_site",
      }),
    )
  })

  it("returns empty object for URL with no UTM params", () => {
    setUrl("?page=1&sort=desc")
    const client = createMockClient()

    captureUtmParams(client)

    // register should NOT be called when no UTM params are found
    expect(client.register).not.toHaveBeenCalled()
  })

  it("does not re-process UTM params in the same session", () => {
    setUrl("?utm_source=google")
    const client = createMockClient()

    captureUtmParams(client)
    captureUtmParams(client)

    // Should only register once
    expect(client.register).toHaveBeenCalledTimes(1)
  })
})
