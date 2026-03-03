// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { BrowserIdentityStore } from "../identity-store"

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

describe("BrowserIdentityStore", () => {
  beforeEach(() => {
    localStorage.clear()
    // Clear cookies
    document.cookie.split(";").forEach((cookie) => {
      const [name] = cookie.split("=")
      document.cookie = `${name.trim()}=; max-age=0; path=/`
    })
  })

  afterEach(() => {
    localStorage.clear()
    document.cookie.split(";").forEach((cookie) => {
      const [name] = cookie.split("=")
      document.cookie = `${name.trim()}=; max-age=0; path=/`
    })
  })

  it("stores and retrieves anonymousId from localStorage", () => {
    const store = new BrowserIdentityStore()

    // Getting anonymousId should generate one if none exists
    const anonId = store.getAnonymousId()
    expect(anonId).toMatch(UUID_V4_REGEX)

    // Should be persisted in localStorage
    expect(localStorage.getItem("_hm_anon")).toBe(anonId)

    // Creating a new store should find the same ID
    const store2 = new BrowserIdentityStore()
    expect(store2.getAnonymousId()).toBe(anonId)
  })

  it("stores and retrieves userId from localStorage", () => {
    const store = new BrowserIdentityStore()

    // Initially null
    expect(store.getUserId()).toBeNull()

    // Set user ID
    store.setUserId("user_123")
    expect(store.getUserId()).toBe("user_123")

    // Should be persisted
    expect(localStorage.getItem("_hm_uid")).toBe("user_123")

    // New store reads the same value
    const store2 = new BrowserIdentityStore()
    expect(store2.getUserId()).toBe("user_123")
  })

  it("falls back gracefully when localStorage is unavailable", () => {
    // Mock localStorage to throw
    const originalSetItem = localStorage.setItem.bind(localStorage)
    const originalGetItem = localStorage.getItem.bind(localStorage)
    const originalRemoveItem = localStorage.removeItem.bind(localStorage)

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("localStorage disabled")
    })
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("localStorage disabled")
    })
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("localStorage disabled")
    })

    const store = new BrowserIdentityStore()

    // Should still work (falls back gracefully)
    expect(() => {
      const id = store.getAnonymousId()
      expect(id).toBeTruthy()
    }).not.toThrow()

    expect(() => store.setUserId("user_1")).not.toThrow()
    expect(() => store.clear()).not.toThrow()

    vi.restoreAllMocks()
  })

  it("clear() removes all stored values", () => {
    const store = new BrowserIdentityStore()

    // Set values
    store.getAnonymousId() // generates and persists
    store.setUserId("user_123")

    expect(localStorage.getItem("_hm_anon")).toBeTruthy()
    expect(localStorage.getItem("_hm_uid")).toBeTruthy()

    // Clear
    store.clear()

    expect(localStorage.getItem("_hm_anon")).toBeNull()
    expect(localStorage.getItem("_hm_uid")).toBeNull()
  })

  it("setAnonymousId() persists to storage", () => {
    const store = new BrowserIdentityStore()

    store.setAnonymousId("custom-anon-id")
    expect(store.getAnonymousId()).toBe("custom-anon-id")
    expect(localStorage.getItem("_hm_anon")).toBe("custom-anon-id")
  })

  it("setUserId(null) removes the user ID", () => {
    const store = new BrowserIdentityStore()
    store.setUserId("user_456")
    expect(store.getUserId()).toBe("user_456")

    store.setUserId(null)
    expect(store.getUserId()).toBeNull()
    expect(localStorage.getItem("_hm_uid")).toBeNull()
  })
})
