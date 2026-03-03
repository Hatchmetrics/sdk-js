// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { setupClickCapture } from "../autocapture/clicks"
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

describe("setupClickCapture", () => {
  let cleanup: () => void

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    if (cleanup) cleanup()
    document.body.innerHTML = ""
    vi.useRealTimers()
  })

  it("captures click on <button> element", () => {
    const client = createMockClient()
    cleanup = setupClickCapture(client)

    const button = document.createElement("button")
    button.textContent = "Submit"
    document.body.appendChild(button)

    button.click()

    expect(client.track).toHaveBeenCalledTimes(1)
    expect(client.track).toHaveBeenCalledWith(
      "$click",
      expect.objectContaining({
        tag: "button",
        text: "Submit",
      }),
    )
  })

  it("captures click on <a> element with href", () => {
    const client = createMockClient()
    cleanup = setupClickCapture(client)

    const anchor = document.createElement("a")
    anchor.href = "https://example.com"
    anchor.textContent = "Visit"
    document.body.appendChild(anchor)

    anchor.click()

    expect(client.track).toHaveBeenCalledTimes(1)
    expect(client.track).toHaveBeenCalledWith(
      "$click",
      expect.objectContaining({
        tag: "a",
        text: "Visit",
        href: expect.stringContaining("example.com"),
      }),
    )
  })

  it("walks up DOM to find nearest clickable ancestor", () => {
    const client = createMockClient()
    cleanup = setupClickCapture(client)

    const button = document.createElement("button")
    const span = document.createElement("span")
    span.textContent = "Icon"
    button.appendChild(span)
    document.body.appendChild(button)

    // Click on the span — should walk up to find the button
    span.click()

    expect(client.track).toHaveBeenCalledTimes(1)
    expect(client.track).toHaveBeenCalledWith(
      "$click",
      expect.objectContaining({
        tag: "button",
      }),
    )
  })

  it("extracts element text, id, and href", () => {
    const client = createMockClient()
    cleanup = setupClickCapture(client)

    const anchor = document.createElement("a")
    anchor.id = "nav-link"
    anchor.href = "https://example.com/about"
    anchor.textContent = "About Us"
    document.body.appendChild(anchor)

    anchor.click()

    expect(client.track).toHaveBeenCalledWith(
      "$click",
      expect.objectContaining({
        tag: "a",
        text: "About Us",
        id: "nav-link",
        href: expect.stringContaining("example.com/about"),
      }),
    )
  })

  it("debounces rapid clicks on same element", () => {
    const client = createMockClient()
    cleanup = setupClickCapture(client)

    const button = document.createElement("button")
    button.textContent = "Click me"
    document.body.appendChild(button)

    // Rapid clicks
    button.click()
    button.click()
    button.click()

    // Only first click should be captured (rest debounced within 100ms)
    expect(client.track).toHaveBeenCalledTimes(1)
  })

  it("does not capture clicks on non-clickable elements", () => {
    const client = createMockClient()
    cleanup = setupClickCapture(client)

    const div = document.createElement("div")
    div.textContent = "Just text"
    document.body.appendChild(div)

    div.click()

    expect(client.track).not.toHaveBeenCalled()
  })
})
