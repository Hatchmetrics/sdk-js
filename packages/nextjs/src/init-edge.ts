import type { HatchmetricsConfig } from "@hatchmetrics/core"
import { createClient, noopClient, type HatchmetricsClient } from "@hatchmetrics/core"
import { resolveConfig, isConfigValid } from "@hatchmetrics/core/internal"

// Re-export types so the edge entry has the same public API as the node entry.
export type { InitResult } from "./init"

/**
 * Edge-safe version of `init()`. Same API as the Node.js version but without
 * Node.js-specific APIs.
 *
 * Tracking and `onRequestError` capture work identically on both runtimes.
 */
export function init(
  config?: Partial<HatchmetricsConfig>,
): {
  register: () => Promise<void>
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
  client: HatchmetricsClient
} {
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
    // Edge runtime — no Node.js-specific setup needed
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
