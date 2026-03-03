/**
 * Hatchmetrics CDN bundle entry point.
 *
 * This file is the single entry point for the CDN/UMD build. It:
 * 1. Reads configuration from the `<script>` tag's data attributes
 * 2. Initializes the browser SDK via `@hatchmetrics/browser`
 * 3. Exposes `window.hatchmetrics` with the client API
 * 4. Drains any pre-init command queue (async loading pattern)
 * 5. Exposes the SDK version on the global
 *
 * @module @hatchmetrics/cdn
 */

import { init } from "@hatchmetrics/browser"
import { SDK_VERSION } from "@hatchmetrics/core"
import type { HatchmetricsClient } from "@hatchmetrics/core"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Methods exposed on the window.hatchmetrics global. */
type ExposedMethod = "track" | "identify" | "page" | "group" | "reset" | "optOut" | "optIn" | "flush"

/** Shape of the pre-init command queue stub. */
interface CommandQueueStub {
  _queue: [string, ...unknown[]][]
}

/** Augment the global Window interface for TypeScript. */
declare global {
  interface Window {
    hatchmetrics:
      | (Pick<HatchmetricsClient, ExposedMethod> & { version: string })
      | CommandQueueStub
      | undefined
  }
}

// ---------------------------------------------------------------------------
// Script tag detection
// ---------------------------------------------------------------------------

/**
 * Find the current `<script>` tag so we can read data attributes.
 * Prefers `document.currentScript` (works for synchronous scripts),
 * falls back to finding a script with `data-project-key`.
 */
function findScriptTag(): HTMLScriptElement | null {
  if (document.currentScript instanceof HTMLScriptElement) {
    return document.currentScript
  }
  return document.querySelector<HTMLScriptElement>("script[data-project-key]")
}

// ---------------------------------------------------------------------------
// Read configuration from data attributes
// ---------------------------------------------------------------------------

const scriptTag = findScriptTag()

const apiKey = scriptTag?.getAttribute("data-project-key") ?? undefined
const host = scriptTag?.getAttribute("data-host") ?? "https://app.hatchmetrics.com"
const autocaptureAttr = scriptTag?.getAttribute("data-autocapture")
const autocapture = autocaptureAttr !== "false"

// ---------------------------------------------------------------------------
// Initialize the browser SDK
// ---------------------------------------------------------------------------

const client = init({ apiKey, host, autocapture })

// ---------------------------------------------------------------------------
// Process pre-init command queue
// ---------------------------------------------------------------------------

const METHODS: ExposedMethod[] = [
  "track",
  "identify",
  "page",
  "group",
  "reset",
  "optOut",
  "optIn",
  "flush",
]

const existingGlobal = window.hatchmetrics as CommandQueueStub | undefined

if (existingGlobal && Array.isArray(existingGlobal._queue)) {
  for (const command of existingGlobal._queue) {
    const [methodName, ...args] = command
    if (METHODS.includes(methodName as ExposedMethod)) {
      const method = client[methodName as ExposedMethod] as (...a: unknown[]) => unknown
      try {
        method.apply(client, args)
      } catch {
        // Never crash the host page
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Expose window.hatchmetrics global
// ---------------------------------------------------------------------------

const hatchmetrics: Record<string, unknown> = {}

for (const method of METHODS) {
  hatchmetrics[method] = (client[method] as (...a: unknown[]) => unknown).bind(client)
}

hatchmetrics.version = SDK_VERSION

window.hatchmetrics = hatchmetrics as Window["hatchmetrics"]
