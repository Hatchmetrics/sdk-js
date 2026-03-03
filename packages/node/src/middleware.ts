import type { HatchmetricsClient } from "@hatchmetrics/core"

// ---------------------------------------------------------------------------
// Minimal request/response types — no dependency on express or hono
// ---------------------------------------------------------------------------

/** Minimal Express-like request object. */
interface ExpressRequest {
  method: string
  path: string
  url: string
  [key: string]: unknown
}

/** Minimal Express-like response object with event emitter. */
interface ExpressResponse {
  statusCode: number
  on(event: string, listener: (...args: unknown[]) => void): void
  [key: string]: unknown
}

/** Options for Express middleware. */
export interface ExpressMiddlewareOptions {
  /**
   * Filter which requests to track. Return `false` to skip tracking for a request.
   * By default, all requests are tracked.
   */
  trackRequest?: (req: ExpressRequest) => boolean
  /**
   * Extract a user ID from the request to associate with the event.
   * Return `undefined` if no user is identified.
   */
  getUserId?: (req: ExpressRequest) => string | undefined
}

/** Minimal Hono-like context object. */
interface HonoContext {
  req: {
    method: string
    path: string
    [key: string]: unknown
  }
  res: {
    status: number
    [key: string]: unknown
  }
  [key: string]: unknown
}

/** Options for Hono middleware. */
export interface HonoMiddlewareOptions {
  /**
   * Filter which requests to track. Return `false` to skip tracking for a request.
   * By default, all requests are tracked.
   */
  trackRequest?: (req: HonoContext["req"]) => boolean
  /**
   * Extract a user ID from the request to associate with the event.
   * Return `undefined` if no user is identified.
   */
  getUserId?: (req: HonoContext["req"]) => string | undefined
}

// ---------------------------------------------------------------------------
// Express middleware
// ---------------------------------------------------------------------------

/**
 * Create Express-compatible middleware that tracks HTTP requests as
 * `$request` events in Hatchmetrics.
 *
 * Tracked properties: `method`, `path`, `statusCode`, `duration` (ms).
 *
 * @param client - A HatchmetricsClient instance (from `init()` or `createClient()`)
 * @param opts - Optional middleware configuration
 * @returns Express middleware function
 *
 * @example
 * ```ts
 * import express from "express"
 * import { init, expressMiddleware } from "@hatchmetrics/node"
 *
 * const hatch = init()
 * const app = express()
 * app.use(expressMiddleware(hatch))
 * ```
 */
export function expressMiddleware(
  client: HatchmetricsClient,
  opts?: ExpressMiddlewareOptions,
): (req: ExpressRequest, res: ExpressResponse, next: () => void) => void {
  return (req, res, next) => {
    try {
      if (opts?.trackRequest && !opts.trackRequest(req)) {
        return next()
      }

      const start = Date.now()

      // Create a request-scoped child with traceparent extracted from headers.
      // Express stores headers on req.headers as a plain object.
      const reqHeaders = (req as unknown as { headers?: Record<string, string | string[] | undefined> }).headers ?? {}
      const child = client.forRequest(reqHeaders)
      const userId = opts?.getUserId?.(req)
      if (userId) child.identify(userId)

      res.on("finish", () => {
        try {
          const duration = Date.now() - start

          child.track("$request", {
            method: req.method,
            path: req.path || req.url,
            statusCode: res.statusCode,
            duration,
          })
        } catch {
          // Never crash the user's app
        }
      })

      next()
    } catch {
      // Never crash the user's app
      next()
    }
  }
}

// ---------------------------------------------------------------------------
// Hono middleware
// ---------------------------------------------------------------------------

/**
 * Create Hono-compatible middleware that tracks HTTP requests as
 * `$request` events in Hatchmetrics.
 *
 * Tracked properties: `method`, `path`, `statusCode`, `duration` (ms).
 *
 * @param client - A HatchmetricsClient instance (from `init()` or `createClient()`)
 * @param opts - Optional middleware configuration
 * @returns Hono middleware function
 *
 * @example
 * ```ts
 * import { Hono } from "hono"
 * import { init, honoMiddleware } from "@hatchmetrics/node"
 *
 * const hatch = init()
 * const app = new Hono()
 * app.use(honoMiddleware(hatch))
 * ```
 */
export function honoMiddleware(
  client: HatchmetricsClient,
  opts?: HonoMiddlewareOptions,
): (c: HonoContext, next: () => Promise<void>) => Promise<void> {
  return async (c, next) => {
    try {
      if (opts?.trackRequest && !opts.trackRequest(c.req)) {
        return next()
      }

      const start = Date.now()

      // Create a request-scoped child with traceparent extracted from headers.
      // Hono exposes headers via c.req.raw (a standard Request object).
      const rawHeaders = (c.req as unknown as { raw?: Request }).raw?.headers
      const child = rawHeaders ? client.forRequest(rawHeaders) : client.child()
      const userId = opts?.getUserId?.(c.req)
      if (userId) child.identify(userId)

      await next()

      const duration = Date.now() - start
      child.track("$request", {
        method: c.req.method,
        path: c.req.path,
        statusCode: c.res.status,
        duration,
      })
    } catch {
      // Never crash the user's app — but still call next() if we haven't yet
    }
  }
}
