import { describe, it, expect } from "vitest"
import { noopClient } from "../noop-client"

describe("noopClient", () => {
  it("track() is callable without throwing", () => {
    expect(() => noopClient.track("test")).not.toThrow()
  })

  it("page() is callable without throwing", () => {
    expect(() => noopClient.page("/home")).not.toThrow()
  })

  it("identify() is callable without throwing", () => {
    expect(() => noopClient.identify("user_1", { email: "t@t.com" })).not.toThrow()
  })

  it("group() is callable without throwing", () => {
    expect(() => noopClient.group("group_1", { name: "Acme" })).not.toThrow()
  })

  it("reset() is callable without throwing", () => {
    expect(() => noopClient.reset()).not.toThrow()
  })

  it("register() is callable without throwing", () => {
    expect(() => noopClient.register({ key: "val" })).not.toThrow()
  })

  it("unregister() is callable without throwing", () => {
    expect(() => noopClient.unregister("key")).not.toThrow()
  })

  it("optOut() is callable without throwing", () => {
    expect(() => noopClient.optOut()).not.toThrow()
  })

  it("optIn() is callable without throwing", () => {
    expect(() => noopClient.optIn()).not.toThrow()
  })

  it("flush() returns a promise that resolves", async () => {
    const result = noopClient.flush()
    expect(result).toBeInstanceOf(Promise)
    await expect(result).resolves.toBeUndefined()
  })

  it("destroy() returns a promise that resolves", async () => {
    const result = noopClient.destroy()
    expect(result).toBeInstanceOf(Promise)
    await expect(result).resolves.toBeUndefined()
  })

  it("child() returns the same noopClient", () => {
    const child = noopClient.child()
    expect(child).toBe(noopClient)
  })

  it("getAnonymousId() returns empty string", () => {
    expect(noopClient.getAnonymousId()).toBe("")
  })

  it("getSessionId() returns empty string", () => {
    expect(noopClient.getSessionId()).toBe("")
  })

  it("getUserId() returns null", () => {
    expect(noopClient.getUserId()).toBeNull()
  })

  it("hasOptedOut() returns false", () => {
    expect(noopClient.hasOptedOut()).toBe(false)
  })
})
