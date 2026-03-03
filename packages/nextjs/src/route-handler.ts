import type { HatchmetricsClient } from "@hatchmetrics/core"

/**
 * Wrap a Next.js App Router Route Handler with automatic tracking and error capture.
 *
 * Tracks a `$route_handler` event with the route name, HTTP method, path,
 * status code, and duration. On error, also tracks a `$error` event with
 * error details, then re-throws so Next.js error handling works normally.
 *
 * The wrapper preserves the original handler's full signature — including
 * the `{ params }` context argument for dynamic routes.
 *
 * @param client - Hatchmetrics client instance (from `init().client`)
 * @param name - A descriptive name for the route (e.g., "GET /api/users")
 * @param handler - The route handler function
 * @returns A wrapped route handler with the same type signature
 *
 * @example
 * Static route:
 * ```ts
 * // app/api/users/route.ts
 * import { withRouteHandler } from "@hatchmetrics/nextjs"
 * import { client } from "@/instrumentation"
 *
 * export const GET = withRouteHandler(client, "GET /api/users", async (request) => {
 *   const users = await db.user.findMany()
 *   return Response.json(users)
 * })
 * ```
 *
 * @example
 * Dynamic route with params (Next.js 15+):
 * ```ts
 * // app/api/users/[id]/route.ts
 * export const GET = withRouteHandler(
 *   client,
 *   "GET /api/users/[id]",
 *   async (request, { params }: { params: Promise<{ id: string }> }) => {
 *     const { id } = await params
 *     const user = await db.user.findById(id)
 *     return Response.json(user)
 *   },
 * )
 * ```
 */
export function withRouteHandler<T extends (req: Request, ...args: any[]) => Promise<Response>>(
  client: HatchmetricsClient,
  name: string,
  handler: T,
): T {
  const wrapped = async (req: Request, ...args: any[]): Promise<Response> => {
    const start = Date.now()

    try {
      const response = await handler(req, ...args)
      const duration = Date.now() - start

      client.track("$route_handler", {
        name,
        method: req.method,
        path: new URL(req.url).pathname,
        status_code: response.status,
        duration,
      })

      return response
    } catch (error) {
      const duration = Date.now() - start

      client.track("$route_handler", {
        name,
        method: req.method,
        path: new URL(req.url).pathname,
        duration,
        status: "error",
        error_message: error instanceof Error ? error.message : String(error),
      })

      client.track("$error", {
        source: "route_handler",
        route: name,
        method: req.method,
        url: req.url,
        error_message: error instanceof Error ? error.message : String(error),
        error_name: error instanceof Error ? error.name : "Error",
        error_stack: error instanceof Error ? error.stack : undefined,
      })

      throw error
    } finally {
      await client.flush()
    }
  }

  return wrapped as unknown as T
}
