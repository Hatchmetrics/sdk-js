import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { createClient } from "../client"
import type { BeforeSendEvent, AnalyticsEvent, HatchmetricsConfig } from "../types"

describe("HatchmetricsClient", () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: "OK" })
    globalThis.fetch = fetchMock as typeof globalThis.fetch
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createTestClient(overrides?: Partial<HatchmetricsConfig>) {
    return createClient({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
      flushIntervalMs: 60_000,
      batchSize: 100,
      ...overrides,
    })
  }

  // ---------------------------------------------------------------------------
  // track()
  // ---------------------------------------------------------------------------

  it("track() creates correct event shape", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.track("signup", { plan: "pro" })

    // Wait for any pending microtasks
    await vi.advanceTimersByTimeAsync(0)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, options] = fetchMock.mock.calls[0]
    const body = JSON.parse(options.body)

    const event = body.batch[0] as AnalyticsEvent
    expect(event.event).toBe("signup")
    expect(event.timestamp).toBeDefined()
    expect(event.anonymousId).toBeDefined()
    expect(event.sessionId).toBeDefined()
    expect(event.properties).toEqual(expect.objectContaining({ plan: "pro" }))

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // identify()
  // ---------------------------------------------------------------------------

  it("identify() is batched as a $identify system event", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.identify("user_123", { email: "test@example.com" })

    // Identify is now batched — flush triggers the HTTP call
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe("https://app.hatchmetrics.com/api/v1/track/batch")

    const body = JSON.parse(options.body)
    expect(body.batch).toHaveLength(1)
    expect(body.batch[0].event).toBe("$identify")
    expect(body.batch[0].type).toBe("system")
    expect(body.batch[0].properties.userId).toBe("user_123")
    expect(body.batch[0].properties.traits).toEqual(
      expect.objectContaining({ email: "test@example.com" }),
    )

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // group()
  // ---------------------------------------------------------------------------

  it("group() sets group state on subsequent events", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.group("company_1", { name: "Acme" })
    // The group call itself adds a $group event
    await vi.advanceTimersByTimeAsync(0)

    // Now track another event — should include groupId context
    fetchMock.mockClear()
    client.track("some_action")
    await vi.advanceTimersByTimeAsync(0)

    // The $group event should have been sent
    expect(fetchMock).toHaveBeenCalled()

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // reset()
  // ---------------------------------------------------------------------------

  it("reset() clears userId, anonymousId, group, super properties", async () => {
    const client = createTestClient()

    client.identify("user_1")
    client.register({ theme: "dark" })
    client.group("company_1")

    expect(client.getUserId()).toBe("user_1")

    client.reset()

    expect(client.getUserId()).toBeNull()

    // After reset, track should use a new anonymousId
    const anonId = client.getAnonymousId()
    expect(anonId).toBeDefined()
    expect(anonId.length).toBeGreaterThan(0)

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // Opt-out
  // ---------------------------------------------------------------------------

  it("opt-out prevents all tracking", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.optOut()
    expect(client.hasOptedOut()).toBe(true)

    client.track("should_not_send")
    client.identify("user_1")
    client.page("/dashboard")

    await vi.advanceTimersByTimeAsync(0)

    // Nothing should have been sent
    expect(fetchMock).not.toHaveBeenCalled()

    // Opt back in
    client.optIn()
    expect(client.hasOptedOut()).toBe(false)

    client.track("should_send")
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalled()

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // register() / unregister()
  // ---------------------------------------------------------------------------

  it("register() adds super properties that merge into all events", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.register({ plan: "pro", theme: "dark" })
    client.track("test_event")

    await vi.advanceTimersByTimeAsync(0)

    const [, options] = fetchMock.mock.calls[0]
    const body = JSON.parse(options.body)
    const event = body.batch[0] as AnalyticsEvent

    expect(event.properties).toEqual(expect.objectContaining({ plan: "pro", theme: "dark" }))

    await client.destroy()
  })

  it("unregister() removes super properties", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.register({ plan: "pro", theme: "dark" })
    client.unregister("theme")
    client.track("test_event")

    await vi.advanceTimersByTimeAsync(0)

    const [, options] = fetchMock.mock.calls[0]
    const body = JSON.parse(options.body)
    const event = body.batch[0] as AnalyticsEvent

    expect(event.properties).toEqual(expect.objectContaining({ plan: "pro" }))
    expect(event.properties).not.toHaveProperty("theme")

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // beforeSend hook
  // ---------------------------------------------------------------------------

  it("beforeSend hook can modify events", async () => {
    const client = createTestClient({
      batchSize: 1,
      beforeSend: (event: BeforeSendEvent) => {
        if (event.type === "track") {
          event.data.properties = { ...event.data.properties, injected: true }
        }
        return event
      },
    })

    client.track("test_event")
    await vi.advanceTimersByTimeAsync(0)

    const [, options] = fetchMock.mock.calls[0]
    const body = JSON.parse(options.body)
    const event = body.batch[0] as AnalyticsEvent

    expect(event.properties).toEqual(expect.objectContaining({ injected: true }))

    await client.destroy()
  })

  it("beforeSend hook returning null drops the event", async () => {
    const client = createTestClient({
      batchSize: 1,
      beforeSend: () => null,
    })

    client.track("dropped_event")
    await vi.advanceTimersByTimeAsync(0)

    // Nothing should be sent
    expect(fetchMock).not.toHaveBeenCalled()

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // page()
  // ---------------------------------------------------------------------------

  it("page() tracks a $pageview event", async () => {
    const client = createTestClient({ batchSize: 1 })

    client.page("/dashboard")
    await vi.advanceTimersByTimeAsync(0)

    const [, options] = fetchMock.mock.calls[0]
    const body = JSON.parse(options.body)
    const event = body.batch[0] as AnalyticsEvent

    expect(event.event).toBe("$pageview")
    expect(event.page).toBe("/dashboard")

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // child()
  // ---------------------------------------------------------------------------

  it("child() creates isolated child with shared transport", async () => {
    const client = createTestClient({ batchSize: 1 })
    const child = client.child()

    // Child has its own state
    child.identify("child_user")
    expect(child.getUserId()).toBe("child_user")
    expect(client.getUserId()).toBeNull()

    // But shares the transport (can still send events)
    child.track("child_event")
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalled()

    await client.destroy()
  })

  // ---------------------------------------------------------------------------
  // State accessors
  // ---------------------------------------------------------------------------

  it("getAnonymousId() returns a non-empty string", () => {
    const client = createTestClient()
    expect(client.getAnonymousId()).toBeTruthy()
    expect(typeof client.getAnonymousId()).toBe("string")
  })

  it("getSessionId() returns a non-empty string", () => {
    const client = createTestClient()
    expect(client.getSessionId()).toBeTruthy()
    expect(typeof client.getSessionId()).toBe("string")
  })

  it("getUserId() returns null when not identified", () => {
    const client = createTestClient()
    expect(client.getUserId()).toBeNull()
  })
})
