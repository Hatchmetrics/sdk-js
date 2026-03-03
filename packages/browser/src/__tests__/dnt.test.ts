// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { isDoNotTrack, OptOutManager } from "../dnt"

describe("isDoNotTrack", () => {
  let originalDoNotTrack: string | null

  beforeEach(() => {
    originalDoNotTrack = navigator.doNotTrack
  })

  afterEach(() => {
    Object.defineProperty(navigator, "doNotTrack", {
      value: originalDoNotTrack,
      writable: true,
      configurable: true,
    })
    // Clean up globalPrivacyControl
    Object.defineProperty(navigator, "globalPrivacyControl", {
      value: undefined,
      writable: true,
      configurable: true,
    })
  })

  it("detects navigator.doNotTrack === '1'", () => {
    Object.defineProperty(navigator, "doNotTrack", {
      value: "1",
      writable: true,
      configurable: true,
    })

    expect(isDoNotTrack()).toBe(true)
  })

  it("detects navigator.globalPrivacyControl === true", () => {
    Object.defineProperty(navigator, "doNotTrack", {
      value: null,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(navigator, "globalPrivacyControl", {
      value: true,
      writable: true,
      configurable: true,
    })

    expect(isDoNotTrack()).toBe(true)
  })

  it("returns false when neither is set", () => {
    Object.defineProperty(navigator, "doNotTrack", {
      value: null,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(navigator, "globalPrivacyControl", {
      value: undefined,
      writable: true,
      configurable: true,
    })

    expect(isDoNotTrack()).toBe(false)
  })
})

describe("OptOutManager", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it("saves opt-out state to localStorage", () => {
    const manager = new OptOutManager()

    expect(manager.hasOptedOut()).toBe(false)

    manager.optOut()
    expect(manager.hasOptedOut()).toBe(true)
    expect(localStorage.getItem("_hm_opt_out")).toBe("1")
  })

  it("loads opt-out state from localStorage", () => {
    localStorage.setItem("_hm_opt_out", "1")
    const manager = new OptOutManager()

    expect(manager.hasOptedOut()).toBe(true)
  })

  it("optIn() removes the flag", () => {
    const manager = new OptOutManager()
    manager.optOut()
    expect(manager.hasOptedOut()).toBe(true)

    manager.optIn()
    expect(manager.hasOptedOut()).toBe(false)
    expect(localStorage.getItem("_hm_opt_out")).toBeNull()
  })

  it("supports custom key", () => {
    const manager = new OptOutManager("custom_opt_out")
    manager.optOut()

    expect(localStorage.getItem("custom_opt_out")).toBe("1")
    expect(manager.hasOptedOut()).toBe(true)
  })
})
