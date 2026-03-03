import type { HatchmetricsConfig } from "@hatchmetrics/core"
import { createClient, noopClient } from "@hatchmetrics/core"
import { resolveConfig, isConfigValid } from "@hatchmetrics/core/internal"
import { captureGlobalErrors } from "./global-errors"

/**
 * Initialize the Hatchmetrics Node.js SDK.
 *
 * Resolves configuration from params and environment variables:
 * - `HATCHMETRICS_KEY` — API key
 * - `HATCHMETRICS_HOST` — ingestion API host
 *
 * If `apiKey` or `host` is missing, returns a **no-op client** — all methods
 * are safe to call but do nothing. This ensures `init()` never throws,
 * so your server starts even without config.
 *
 * @param config - Optional configuration (overrides env vars)
 * @returns A fully configured HatchmetricsClient, or noopClient if config is missing
 *
 * @example
 * Zero-config (reads from env vars):
 * ```ts
 * import { init } from "@hatchmetrics/node"
 * const hatch = init()
 * ```
 *
 * @example
 * Explicit config:
 * ```ts
 * import { init } from "@hatchmetrics/node"
 * const hatch = init({
 *   apiKey: "dp_sk_xxx",
 *   host: "https://app.hatchmetrics.com",
 * })
 * ```
 */
export function init(config?: Partial<HatchmetricsConfig>): ReturnType<typeof createClient> {
  const fullConfig: HatchmetricsConfig = { ...config }
  const resolved = resolveConfig(fullConfig)

  if (!isConfigValid(resolved)) {
    return noopClient
  }

  const client = createClient(fullConfig)
  captureGlobalErrors(client)
  return client
}
