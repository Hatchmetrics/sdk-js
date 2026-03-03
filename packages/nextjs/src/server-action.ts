import type { HatchmetricsClient } from "@hatchmetrics/core"

/**
 * Wrap a Next.js Server Action with automatic tracking and error capture.
 *
 * Tracks a `$server_action` event with the action name, duration, and
 * success/error status. On error, also tracks a `$error` event with
 * error details, then re-throws so Next.js error handling works normally.
 *
 * @param client - Hatchmetrics client instance (from `init().client`)
 * @param name - A descriptive name for the action (e.g., "createUser")
 * @param fn - The async server action function to wrap
 * @returns A wrapped function with the same signature
 *
 * @example
 * ```ts
 * "use server"
 * import { withServerAction } from "@hatchmetrics/nextjs"
 * import { client } from "@/instrumentation"
 *
 * export async function createUser(formData: FormData) {
 *   return withServerAction(client, "createUser", async () => {
 *     const name = formData.get("name") as string
 *     return await db.user.create({ data: { name } })
 *   })
 * }
 * ```
 */
export async function withServerAction<T>(
  client: HatchmetricsClient,
  name: string,
  fn: () => Promise<T>,
): Promise<T> {
  const start = Date.now()

  try {
    const result = await fn()

    client.track("$server_action", {
      name,
      duration: Date.now() - start,
      status: "success",
    })

    return result
  } catch (error) {
    const duration = Date.now() - start

    client.track("$server_action", {
      name,
      duration,
      status: "error",
      error_message: error instanceof Error ? error.message : String(error),
    })

    client.track("$error", {
      source: "server_action",
      action: name,
      error_message: error instanceof Error ? error.message : String(error),
      error_name: error instanceof Error ? error.name : "Error",
      error_stack: error instanceof Error ? error.stack : undefined,
    })

    throw error
  } finally {
    await client.flush()
  }
}
