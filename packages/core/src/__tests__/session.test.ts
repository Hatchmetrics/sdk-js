import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { CoreSessionManager } from "../session"

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

describe("CoreSessionManager", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("creates a session with a valid ID", () => {
    const session = new CoreSessionManager()
    expect(session.getSessionId()).toMatch(UUID_V4_REGEX)
    session.destroy()
  })

  it("touch() resets the inactivity timer", () => {
    const timeoutMs = 1000
    const session = new CoreSessionManager(timeoutMs)
    const initialId = session.getSessionId()

    // Advance almost to timeout
    vi.advanceTimersByTime(800)
    session.touch()

    // Advance another 800ms (would be expired without touch)
    vi.advanceTimersByTime(800)
    expect(session.isExpired()).toBe(false)
    expect(session.getSessionId()).toBe(initialId)

    session.destroy()
  })

  it("session expires after timeout", () => {
    const timeoutMs = 1000
    const session = new CoreSessionManager(timeoutMs)
    const initialId = session.getSessionId()

    // Advance past timeout
    vi.advanceTimersByTime(1001)
    expect(session.isExpired()).toBe(true)

    // Getting session ID after expiry should rotate
    const newId = session.getSessionId()
    expect(newId).not.toBe(initialId)
    expect(newId).toMatch(UUID_V4_REGEX)

    session.destroy()
  })

  it("rotate() creates a new session ID", () => {
    const session = new CoreSessionManager()
    const initialId = session.getSessionId()

    const newId = session.rotate()
    expect(newId).not.toBe(initialId)
    expect(newId).toMatch(UUID_V4_REGEX)
    expect(session.getSessionId()).toBe(newId)

    session.destroy()
  })

  it("onSessionStart callback fires on rotate", () => {
    const onStart = vi.fn()
    const session = new CoreSessionManager()
    session.onSessionStart = onStart

    const newId = session.rotate()
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onStart).toHaveBeenCalledWith(newId)

    session.destroy()
  })

  it("onSessionEnd callback fires on rotate with duration", () => {
    const onEnd = vi.fn()
    const session = new CoreSessionManager()
    session.onSessionEnd = onEnd

    const oldId = session.getSessionId()

    // Advance 5 seconds before rotating
    vi.advanceTimersByTime(5000)
    session.rotate()

    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(onEnd).toHaveBeenCalledWith(oldId, expect.any(Number))
    // Duration should be approximately 5000ms
    const durationMs = onEnd.mock.calls[0][1]
    expect(durationMs).toBeGreaterThanOrEqual(5000)

    session.destroy()
  })

  it("touch() rotates session if it has expired", () => {
    const timeoutMs = 1000
    const session = new CoreSessionManager(timeoutMs)
    const initialId = session.getSessionId()

    vi.advanceTimersByTime(1500)
    session.touch()

    // Should have rotated
    expect(session.getSessionId()).not.toBe(initialId)

    session.destroy()
  })

  it("accepts initial session ID", () => {
    const session = new CoreSessionManager(undefined, "my-session-id")
    expect(session.getSessionId()).toBe("my-session-id")
    session.destroy()
  })
})
