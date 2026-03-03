import type { EventLevel, HatchmetricsConfig } from "./types"

/** Default session inactivity timeout: 30 minutes. */
const DEFAULT_SESSION_TIMEOUT_MS = 30 * 60 * 1000

/** Default event level: send info and above. */
const DEFAULT_EVENT_LEVEL: EventLevel = "info"

/** Default maximum breadcrumbs kept in the ring buffer. */
const DEFAULT_MAX_BREADCRUMBS = 20

/** Ordered event levels for numeric comparison. */
export const EVENT_LEVEL_ORDER: EventLevel[] = ["debug", "info", "warn", "error"]

/** Default flush interval: 5 seconds. */
const DEFAULT_FLUSH_INTERVAL_MS = 5000

/** Serverless flush interval: 200ms (flush fast before function freezes). */
const SERVERLESS_FLUSH_INTERVAL_MS = 200

/** Default batch size for browser environments. */
const DEFAULT_BROWSER_BATCH_SIZE = 20

/** Default batch size for server environments. */
const DEFAULT_SERVER_BATCH_SIZE = 50

/**
 * Resolved configuration with all defaults applied.
 * Every field is guaranteed to be present after resolution.
 */
export interface ResolvedConfig {
  apiKey: string
  host: string
  batchSize: number
  flushIntervalMs: number
  debug: boolean
  respectDnt: boolean
  sessionTimeoutMs: number
  persistence: "cookie+localStorage" | "localStorage" | "cookie" | "memory"
  cookieDomain?: string
  autocapture: HatchmetricsConfig["autocapture"]
  beforeSend?: HatchmetricsConfig["beforeSend"]
  waitUntil?: HatchmetricsConfig["waitUntil"]
  level: EventLevel
  maxBreadcrumbs: number
}

/**
 * Safely read an environment variable.
 * Returns `undefined` in environments where `process` is not available.
 */
function getEnv(name: string): string | undefined {
  try {
    if (typeof process !== "undefined" && process.env) {
      return process.env[name] || undefined
    }
  } catch {
    // process may be defined but throw on property access (e.g., some bundlers)
  }
  return undefined
}

/** Detect if running in a browser environment. */
function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined"
}

/** Detect if running in a serverless environment (Vercel, AWS Lambda). */
function isServerless(): boolean {
  return !!(getEnv("VERCEL") || getEnv("AWS_LAMBDA_FUNCTION_NAME"))
}

/**
 * Resolve API key from config or environment variables.
 *
 * Priority:
 * 1. Explicit `config.apiKey`
 * 2. `HATCHMETRICS_KEY` (server-side)
 * 3. `NEXT_PUBLIC_HATCHMETRICS_KEY` (client-side / Next.js)
 */
function resolveApiKey(config: HatchmetricsConfig): string {
  if (config.apiKey) return config.apiKey
  return getEnv("HATCHMETRICS_KEY") || getEnv("NEXT_PUBLIC_HATCHMETRICS_KEY") || ""
}

/**
 * Resolve API host from config or environment variables.
 *
 * Priority:
 * 1. Explicit `config.host`
 * 2. `HATCHMETRICS_HOST` (server-side)
 * 3. `NEXT_PUBLIC_HATCHMETRICS_HOST` (client-side / Next.js)
 */
function resolveHost(config: HatchmetricsConfig): string {
  if (config.host) return config.host
  return getEnv("HATCHMETRICS_HOST") || getEnv("NEXT_PUBLIC_HATCHMETRICS_HOST") || ""
}

/**
 * Resolve event level from config or environment variables.
 *
 * Priority:
 * 1. Explicit `config.level`
 * 2. `HATCHMETRICS_LEVEL` env var
 * 3. Default: `"info"`
 */
function resolveLevel(config: HatchmetricsConfig): EventLevel {
  if (config.level && EVENT_LEVEL_ORDER.includes(config.level)) return config.level
  const fromEnv = getEnv("HATCHMETRICS_LEVEL") as EventLevel | undefined
  if (fromEnv && EVENT_LEVEL_ORDER.includes(fromEnv)) return fromEnv
  return DEFAULT_EVENT_LEVEL
}

/**
 * Resolve a complete configuration from a partial config and environment variables.
 * Applies sensible defaults for all unset values.
 *
 * @param config - Partial configuration from the user
 * @returns Fully resolved configuration with all defaults applied
 */
export function resolveConfig(config: HatchmetricsConfig): ResolvedConfig {
  const browser = isBrowser()
  const serverless = isServerless()

  const defaultBatchSize = browser ? DEFAULT_BROWSER_BATCH_SIZE : DEFAULT_SERVER_BATCH_SIZE
  const defaultFlushInterval = serverless ? SERVERLESS_FLUSH_INTERVAL_MS : DEFAULT_FLUSH_INTERVAL_MS

  return {
    apiKey: resolveApiKey(config),
    host: resolveHost(config).replace(/\/+$/, ""), // strip trailing slashes
    batchSize: config.batchSize ?? defaultBatchSize,
    flushIntervalMs: config.flushIntervalMs ?? defaultFlushInterval,
    debug: config.debug ?? false,
    respectDnt: config.respectDnt ?? true,
    sessionTimeoutMs: config.sessionTimeoutMs ?? DEFAULT_SESSION_TIMEOUT_MS,
    persistence: config.persistence ?? "memory",
    cookieDomain: config.cookieDomain,
    autocapture: config.autocapture,
    beforeSend: config.beforeSend,
    waitUntil: config.waitUntil,
    level: resolveLevel(config),
    maxBreadcrumbs: config.maxBreadcrumbs ?? DEFAULT_MAX_BREADCRUMBS,
  }
}

/**
 * Check whether the resolved config has enough information to send events.
 * Returns `true` if both `apiKey` and `host` are non-empty strings.
 *
 * @param config - Resolved configuration to validate
 */
export function isConfigValid(config: Pick<ResolvedConfig, "apiKey" | "host">): boolean {
  return config.apiKey.length > 0 && config.host.length > 0
}
