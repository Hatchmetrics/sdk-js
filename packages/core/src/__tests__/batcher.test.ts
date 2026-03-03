import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { EventBatcher } from "../batcher"
import type { AnalyticsEvent } from "../types"

function makeEvent(name = "test_event"): AnalyticsEvent {
  return {
    event: name,
    type: "custom",
    anonymousId: "anon-1",
    sessionId: "sess-1",
    timestamp: new Date().toISOString(),
  }
}

describe("EventBatcher", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("flushes when batch size threshold is reached", () => {
    const onFlush = vi.fn()
    const batcher = new EventBatcher({ batchSize: 3, flushIntervalMs: 60_000 }, onFlush)

    batcher.add(makeEvent("a"))
    batcher.add(makeEvent("b"))
    expect(onFlush).not.toHaveBeenCalled()

    batcher.add(makeEvent("c"))
    expect(onFlush).toHaveBeenCalledTimes(1)
    expect(onFlush.mock.calls[0][0]).toHaveLength(3)

    batcher.destroy()
  })

  it("flushes on interval", () => {
    const onFlush = vi.fn()
    const batcher = new EventBatcher({ batchSize: 100, flushIntervalMs: 5000 }, onFlush)

    batcher.add(makeEvent())
    expect(onFlush).not.toHaveBeenCalled()

    vi.advanceTimersByTime(5000)
    expect(onFlush).toHaveBeenCalledTimes(1)
    expect(onFlush.mock.calls[0][0]).toHaveLength(1)

    batcher.destroy()
  })

  it("manual flush() sends buffered events immediately", () => {
    const onFlush = vi.fn()
    const batcher = new EventBatcher({ batchSize: 100, flushIntervalMs: 60_000 }, onFlush)

    batcher.add(makeEvent("x"))
    batcher.add(makeEvent("y"))
    expect(onFlush).not.toHaveBeenCalled()

    batcher.flush()
    expect(onFlush).toHaveBeenCalledTimes(1)
    expect(onFlush.mock.calls[0][0]).toHaveLength(2)

    batcher.destroy()
  })

  it("empty buffer flush is a no-op", () => {
    const onFlush = vi.fn()
    const batcher = new EventBatcher({ batchSize: 100, flushIntervalMs: 60_000 }, onFlush)

    batcher.flush()
    expect(onFlush).not.toHaveBeenCalled()

    batcher.destroy()
  })

  it("destroy() drains remaining events", async () => {
    const onFlush = vi.fn()
    const batcher = new EventBatcher({ batchSize: 100, flushIntervalMs: 60_000 }, onFlush)

    batcher.add(makeEvent("remaining"))
    await batcher.destroy()

    expect(onFlush).toHaveBeenCalledTimes(1)
    expect(onFlush.mock.calls[0][0][0].event).toBe("remaining")
  })

  it("uses shorter flush interval in serverless environment", () => {
    // Simulate Vercel environment
    const original = process.env.VERCEL
    process.env.VERCEL = "1"

    const onFlush = vi.fn()
    // Do not pass flushIntervalMs — let it auto-detect
    const batcher = new EventBatcher({ batchSize: 100 }, onFlush)

    batcher.add(makeEvent())

    // Should flush at 200ms (serverless detection), not 5000ms
    vi.advanceTimersByTime(200)
    expect(onFlush).toHaveBeenCalledTimes(1)

    batcher.destroy()

    // Restore env
    if (original === undefined) {
      delete process.env.VERCEL
    } else {
      process.env.VERCEL = original
    }
  })

  it("defaults to batch size of 20", () => {
    const onFlush = vi.fn()
    const batcher = new EventBatcher({ flushIntervalMs: 60_000 }, onFlush)

    // Add 19 events — should not flush
    for (let i = 0; i < 19; i++) {
      batcher.add(makeEvent())
    }
    expect(onFlush).not.toHaveBeenCalled()

    // 20th event triggers flush
    batcher.add(makeEvent())
    expect(onFlush).toHaveBeenCalledTimes(1)
    expect(onFlush.mock.calls[0][0]).toHaveLength(20)

    batcher.destroy()
  })
})
