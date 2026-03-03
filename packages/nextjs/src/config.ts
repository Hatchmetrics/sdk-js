/**
 * Wraps your Next.js config to add `@hatchmetrics/node` to
 * `serverExternalPackages`, preventing Next.js from bundling it
 * into client-side or edge chunks.
 *
 * @param nextConfig - Your existing Next.js config (default: `{}`)
 * @returns The same config with Hatchmetrics modifications merged in
 *
 * @example
 * ```ts
 * // next.config.ts
 * import { withHatchmetrics } from "@hatchmetrics/nextjs/config"
 *
 * export default withHatchmetrics({
 *   // your existing Next.js config
 * })
 * ```
 *
 * @example
 * Composing with other wrappers:
 * ```ts
 * import { withHatchmetrics } from "@hatchmetrics/nextjs/config"
 *
 * export default withHatchmetrics(withSomeOtherPlugin({ reactStrictMode: true }))
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withHatchmetrics(nextConfig: Record<string, any> = {}): Record<string, any> {
  const existing: string[] = nextConfig.serverExternalPackages ?? []

  const packages = ["@hatchmetrics/node"]

  return {
    ...nextConfig,
    serverExternalPackages: [
      ...existing,
      ...packages.filter((p) => !existing.includes(p)),
    ],
  }
}
