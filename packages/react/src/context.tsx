import React, { type ReactNode } from "react"
import { init } from "@hatchmetrics/browser"
import type { HatchmetricsClient, HatchmetricsConfig, UserTraits } from "@hatchmetrics/core"

/**
 * React context holding the Hatchmetrics client instance.
 * Access it with the `useHatchmetrics()` hook.
 * @internal
 */
export const HatchmetricsContext = React.createContext<HatchmetricsClient | null>(null)

/**
 * Props for the HatchmetricsProvider component.
 *
 * Pass either an existing `client` instance, or config props (`apiKey`, `host`, etc.)
 * to create a new client internally.
 */
export interface HatchmetricsProviderProps extends Partial<HatchmetricsConfig> {
  /**
   * An existing HatchmetricsClient instance to share with child components.
   * When provided, the provider will NOT create or destroy a client.
   */
  client?: HatchmetricsClient
  /**
   * User ID to identify on mount. Calls `client.identify(userId, userTraits)`.
   */
  userId?: string
  /**
   * User traits to pass alongside `userId` on mount.
   */
  userTraits?: UserTraits
  /** Child components that will have access to the client via useHatchmetrics(). */
  children: ReactNode
}

/**
 * Provides a Hatchmetrics client to all child components via React context.
 *
 * The client is created once on mount and destroyed on unmount (only if created
 * internally — externally provided clients are not destroyed).
 *
 * @example
 * With config props:
 * ```tsx
 * import { HatchmetricsProvider } from "@hatchmetrics/react"
 *
 * export default function App({ children }) {
 *   return (
 *     <HatchmetricsProvider
 *       apiKey="dp_sk_..."
 *       host="https://app.hatchmetrics.com"
 *     >
 *       {children}
 *     </HatchmetricsProvider>
 *   )
 * }
 * ```
 *
 * @example
 * With external client:
 * ```tsx
 * import { init } from "@hatchmetrics/browser"
 * import { HatchmetricsProvider } from "@hatchmetrics/react"
 *
 * const client = init({ apiKey: "dp_sk_...", host: "..." })
 *
 * function App({ children }) {
 *   return (
 *     <HatchmetricsProvider client={client}>
 *       {children}
 *     </HatchmetricsProvider>
 *   )
 * }
 * ```
 */
export function HatchmetricsProvider({
  client: externalClient,
  userId,
  userTraits,
  children,
  ...config
}: HatchmetricsProviderProps) {
  // Whether this provider owns (created) the client and should destroy it
  const ownsClientRef = React.useRef(false)
  // Stable client reference — avoids re-renders on client creation
  const clientRef = React.useRef<HatchmetricsClient | null>(null)

  // Synchronously initialize the client on first render so it's available
  // immediately to child components (no flash of noop)
  if (clientRef.current === null) {
    if (externalClient) {
      clientRef.current = externalClient
      ownsClientRef.current = false
    } else {
      clientRef.current = init(config)
      ownsClientRef.current = true
    }
  }

  // Identify user on mount if userId is provided
  React.useEffect(() => {
    if (userId && clientRef.current) {
      clientRef.current.identify(userId, userTraits)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount — only destroy if we own the client
  React.useEffect(() => {
    return () => {
      if (ownsClientRef.current && clientRef.current) {
        clientRef.current.destroy().catch(() => {})
      }
    }
  }, [])

  return (
    <HatchmetricsContext.Provider value={clientRef.current}>
      {children}
    </HatchmetricsContext.Provider>
  )
}
