import { describe, it, expect } from "vitest"
import { generateAnonymousId, MemoryIdentityStore } from "../identity"

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

describe("generateAnonymousId", () => {
  it("returns a valid UUID v4 format", () => {
    const id = generateAnonymousId()
    expect(id).toMatch(UUID_V4_REGEX)
  })

  it("returns unique values each call", () => {
    const ids = new Set<string>()
    for (let i = 0; i < 100; i++) {
      ids.add(generateAnonymousId())
    }
    expect(ids.size).toBe(100)
  })
})

describe("MemoryIdentityStore", () => {
  it("get/set/clear for anonymousId", () => {
    const store = new MemoryIdentityStore()

    // Should have an initial anonymous ID
    const initial = store.getAnonymousId()
    expect(initial).toMatch(UUID_V4_REGEX)

    // Set a new one
    store.setAnonymousId("custom-anon-id")
    expect(store.getAnonymousId()).toBe("custom-anon-id")

    // Clear generates a new one
    store.clear()
    const afterClear = store.getAnonymousId()
    expect(afterClear).not.toBe("custom-anon-id")
    expect(afterClear).toMatch(UUID_V4_REGEX)
  })

  it("get/set/clear for userId", () => {
    const store = new MemoryIdentityStore()

    // Initially null
    expect(store.getUserId()).toBeNull()

    // Set userId
    store.setUserId("user_123")
    expect(store.getUserId()).toBe("user_123")

    // Set to null
    store.setUserId(null)
    expect(store.getUserId()).toBeNull()

    // Set again and clear
    store.setUserId("user_456")
    store.clear()
    expect(store.getUserId()).toBeNull()
  })

  it("accepts initial anonymousId in constructor", () => {
    const store = new MemoryIdentityStore("my-initial-id")
    expect(store.getAnonymousId()).toBe("my-initial-id")
  })
})
