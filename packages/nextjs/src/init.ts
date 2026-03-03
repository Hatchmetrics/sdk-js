import type { HatchmetricsConfig } from "@hatchmetrics/core"
import { createClient, noopClient, type HatchmetricsClient } from "@hatchmetrics/core"
import { resolveConfig, isConfigValid } from "@hatchmetrics/core/internal"

/**
 * Return type of `init()`. Destructure `register`, `onRequestError`, and `client`
 * to re-export them from your `instrumentation.ts` file.
 */
export interface InitResult {
  /**
   * Called by Next.js when the server starts.
   * Sets up the `waitUntil` hook on Vercel so in-flight analytics requests
   * complete before the serverless function is frozen.
   * Re-export this from your `instrumentation.ts`.
   *
   * @example
   * ```ts
   * // instrumentation.ts
   * export const { register, onRequestError } = hatch
   * ```
   */
  register: () => Promise<void>
  /**
   * Called by Next.js on every server-side error (Server Components,
   * Route Handlers, Middleware). Tracks a `$request_error` event with
   * error details, route, and method.
   * Re-export this as `onRequestError` from your `instrumentation.ts`.
   */
  onRequestError: (
    error: { digest?: string } & Error,
    request: { path: string; method: string; headers: Record<string, string> },
    context: {
      routerKind: string
      routePath: string
      routeType: string
      renderSource?: string
      revalidateReason?: string
    },
  ) => Promise<void>
  /**
   * The Hatchmetrics client instance. Use this for manual tracking,
   * or pass to `withServerAction` / `withRouteHandler`.
   *
   * @example
   * ```ts
   * const hatch = init()
   * export const { register, onRequestError } = hatch
   * export const client = hatch.client
   * ```
   */
  client: HatchmetricsClient
}

/**
 * Initialize Hatchmetrics for Next.js. Returns `register`, `onRequestError`,
 * and `client` to be re-exported from your `instrumentation.ts` file.
 *
 * All config fields are optional — reads from environment variables:
 * - `HATCHMETRICS_KEY` — API key
 * - `HATCHMETRICS_HOST` — ingestion API host
 * - `NEXT_PUBLIC_HATCHMETRICS_KEY` — API key (client-side)
 * - `NEXT_PUBLIC_HATCHMETRICS_HOST` — API host (client-side)
 *
 * Explicit config values override environment variables.
 *
 * If `apiKey` or `host` is missing (no env vars, no explicit config),
 * returns **no-op stubs** — `register` and `onRequestError` do nothing,
 * `client` is a silent no-op. This ensures `init()` never throws, so
 * `next build` succeeds even without Hatchmetrics env vars in CI.
 *
 * @param config - Optional configuration (overrides env vars)
 * @returns Object with `register`, `onRequestError`, and `client` (no-op if config missing)
 *
 * @example
 * Zero-config — the entire `instrumentation.ts` file:
 * ```ts
 * import { init } from "@hatchmetrics/nextjs"
 * export const { register, onRequestError, client } = init()
 * ```
 *
 * @example
 * Explicit config:
 * ```ts
 * import { init } from "@hatchmetrics/nextjs"
 *
 * export const { register, onRequestError } = init({
 *   apiKey: process.env.HATCHMETRICS_KEY!,
 *   host: "https://app.hatchmetrics.com",
 * })
 * ```
 */
export function init(config?: Partial<HatchmetricsConfig>): InitResult {
  const fullConfig: HatchmetricsConfig = { ...config }
  const resolved = resolveConfig(fullConfig)

  if (!isConfigValid(resolved)) {
    console.warn(
      "[@hatchmetrics/nextjs] Missing API key or host. Client is disabled. " +
        "Set HATCHMETRICS_KEY and HATCHMETRICS_HOST env vars, or pass apiKey and host to init().",
    )
    return {
      register: async () => {},
      onRequestError: async () => {},
      client: noopClient,
    }
  }

  const client = createClient(fullConfig)

  async function register(): Promise<void> {
    // Auto-wire Vercel waitUntil so events written after the HTTP response
    // (e.g., from webhook processing or deferred work) are not dropped
    // when Vercel freezes the function execution context.
    if (typeof process !== "undefined" && process.env.VERCEL) {
      try {
        const { waitUntil } = await import("@vercel/functions")
        fullConfig.waitUntil = waitUntil
      } catch {
        // @vercel/functions not installed — falls back to timer-based flushing.
      }
    }
  }

  async function onRequestError(
    error: { digest?: string } & Error,
    request: { path: string; method: string; headers: Record<string, string> },
    context: {
      routerKind: string
      routePath: string
      routeType: string
      renderSource?: string
      revalidateReason?: string
    },
  ): Promise<void> {
    client.track("$request_error", {
      error_message: error.message,
      error_name: error.name,
      error_digest: error.digest,
      error_stack: error.stack,
      method: request.method,
      path: request.path,
      router_kind: context.routerKind,
      route_path: context.routePath,
      route_type: context.routeType,
      render_source: context.renderSource,
      revalidate_reason: context.revalidateReason,
    })

    await client.flush()
  }

  return { register, onRequestError, client }
}
