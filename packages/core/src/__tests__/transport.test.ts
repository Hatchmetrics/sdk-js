import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { Transport } from "../transport"

function mockFetchOk() {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: "OK",
  })
}

function mockFetch500ThenOk() {
  let callCount = 0
  return vi.fn().mockImplementation(() => {
    callCount++
    if (callCount === 1) {
      return Promise.resolve({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
      })
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      statusText: "OK",
    })
  })
}

function mockFetch400() {
  return vi.fn().mockResolvedValue({
    ok: false,
    status: 400,
    statusText: "Bad Request",
  })
}

function mockFetch500Always() {
  return vi.fn().mockResolvedValue({
    ok: false,
    status: 500,
    statusText: "Internal Server Error",
  })
}

describe("Transport", () => {
  let originalFetch: typeof globalThis.fetch

  beforeEach(() => {
    originalFetch = globalThis.fetch
    vi.useFakeTimers()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.useRealTimers()
  })

  it("sends events to /api/v1/track/batch", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    await transport.sendEvents([{ event: "test", type: "custom" }])

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url] = fetchMock.mock.calls[0]
    expect(url).toBe("https://app.hatchmetrics.com/api/v1/track/batch")
  })

  it("sends identify to /api/v1/identify", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    await transport.sendIdentify({ userId: "user_1", anonymousId: "anon_1" })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url] = fetchMock.mock.calls[0]
    expect(url).toBe("https://app.hatchmetrics.com/api/v1/identify")
  })

  it("includes correct auth header", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_my_key",
      host: "https://app.hatchmetrics.com",
    })

    await transport.sendEvents([{ event: "test" }])

    const [, options] = fetchMock.mock.calls[0]
    expect(options.headers.Authorization).toBe("Bearer dp_sk_my_key")
  })

  it("includes SDK header", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    await transport.sendEvents([{ event: "test" }])

    const [, options] = fetchMock.mock.calls[0]
    expect(options.headers["x-hatchmetrics-sdk"]).toMatch(/^@hatchmetrics\/core\//)
  })

  it("retries on 5xx errors", async () => {
    const fetchMock = mockFetch500ThenOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    const sendPromise = transport.sendEvents([{ event: "test" }])
    // Advance past backoff delays with jitter
    await vi.advanceTimersByTimeAsync(10_000)
    await sendPromise

    // Should have retried: first call fails, second succeeds
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it("does NOT retry on 4xx errors", async () => {
    const fetchMock = mockFetch400()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await transport.sendEvents([{ event: "test" }])

    // Only called once — no retry
    expect(fetchMock).toHaveBeenCalledTimes(1)

    warnSpy.mockRestore()
  })

  it("respects max retries limit", async () => {
    const fetchMock = mockFetch500Always()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const sendPromise = transport.sendEvents([{ event: "test" }])
    // Advance past all backoff delays
    await vi.advanceTimersByTimeAsync(30_000)
    await sendPromise

    // 1 initial + 3 retries = 4 total calls
    expect(fetchMock).toHaveBeenCalledTimes(4)

    warnSpy.mockRestore()
  })

  it("drain() waits for in-flight requests", async () => {
    let resolveRequest: () => void
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<{ ok: boolean; status: number }>((resolve) => {
          resolveRequest = () => resolve({ ok: true, status: 200 })
        }),
    )
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
    })

    // Start a request
    transport.sendEvents([{ event: "test" }])

    // drain should wait
    let drained = false
    const drainPromise = transport.drain(5000).then(() => {
      drained = true
    })

    // Not drained yet
    expect(drained).toBe(false)

    // Resolve the in-flight request
    resolveRequest!()
    await drainPromise

    expect(drained).toBe(true)
  })

  it("disabled mode (no apiKey) does not send anything", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "",
      host: "https://app.hatchmetrics.com",
    })

    await transport.sendEvents([{ event: "test" }])
    await transport.sendIdentify({ userId: "u1" })

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("disabled mode (no host) does not send anything", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "",
    })

    await transport.sendEvents([{ event: "test" }])

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("waitUntil hook is called when set", async () => {
    const fetchMock = mockFetchOk()
    globalThis.fetch = fetchMock

    const waitUntil = vi.fn()

    const transport = new Transport({
      apiKey: "dp_sk_test",
      host: "https://app.hatchmetrics.com",
      waitUntil,
    })

    await transport.sendEvents([{ event: "test" }])

    expect(waitUntil).toHaveBeenCalledTimes(1)
    expect(waitUntil.mock.calls[0][0]).toBeInstanceOf(Promise)
  })
})
