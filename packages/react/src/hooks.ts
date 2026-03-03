import React from "react"
import type { HatchmetricsClient, UserTraits, GroupTraits } from "@hatchmetrics/core"
import { noopClient } from "@hatchmetrics/core"
import { HatchmetricsContext } from "./context"

/**
 * Access the Hatchmetrics client from React context.
 *
 * Returns a no-op client (safe to call, does nothing) when:
 * - Called during SSR/SSG (no browser client available)
 * - No `<HatchmetricsProvider>` is in the component tree
 *
 * This ensures the SDK never throws — graceful degradation in all environments.
 *
 * @returns The HatchmetricsClient from the nearest provider, or a no-op fallback
 *
 * @example
 * ```tsx
 * import { useHatchmetrics } from "@hatchmetrics/react"
 *
 * function MyComponent() {
 *   const hatch = useHatchmetrics()
 *   hatch.track("button_clicked", { component: "MyComponent" })
 * }
 * ```
 */
export function useHatchmetrics(): HatchmetricsClient {
  const client = React.useContext(HatchmetricsContext)
  return client ?? noopClient
}

/**
 * Returns a stable `track(event, properties?)` function.
 *
 * The returned function identity is stable across renders (memoized),
 * making it safe to use in dependency arrays.
 *
 * @returns A memoized track function
 *
 * @example
 * ```tsx
 * import { useTrack } from "@hatchmetrics/react"
 *
 * function SignupButton() {
 *   const track = useTrack()
 *   return <button onClick={() => track("signup_clicked")}>Sign Up</button>
 * }
 * ```
 */
export function useTrack(): (event: string, properties?: Record<string, unknown>) => void {
  const client = useHatchmetrics()
  return React.useCallback(
    (event: string, properties?: Record<string, unknown>) => {
      client.track(event, properties)
    },
    [client],
  )
}

/**
 * Returns a stable `identify(userId, traits?)` function.
 *
 * @returns A memoized identify function
 *
 * @example
 * ```tsx
 * import { useIdentify } from "@hatchmetrics/react"
 *
 * function LoginHandler() {
 *   const identify = useIdentify()
 *
 *   async function handleLogin(user) {
 *     await loginApi(user)
 *     identify(user.id, { email: user.email, plan: user.plan })
 *   }
 * }
 * ```
 */
export function useIdentify(): (userId: string, traits?: UserTraits) => void {
  const client = useHatchmetrics()
  return React.useCallback(
    (userId: string, traits?: UserTraits) => {
      client.identify(userId, traits)
    },
    [client],
  )
}

/**
 * Returns a stable `group(groupId, traits?)` function.
 *
 * @returns A memoized group function
 *
 * @example
 * ```tsx
 * import { useGroup } from "@hatchmetrics/react"
 *
 * function TeamSelector({ teamId, teamName }) {
 *   const group = useGroup()
 *
 *   useEffect(() => {
 *     group(teamId, { name: teamName })
 *   }, [teamId, teamName, group])
 * }
 * ```
 */
export function useGroup(): (groupId: string, traits?: GroupTraits) => void {
  const client = useHatchmetrics()
  return React.useCallback(
    (groupId: string, traits?: GroupTraits) => {
      client.group(groupId, traits)
    },
    [client],
  )
}

/**
 * Returns a stable `page(properties?)` function.
 *
 * When called with no arguments, also auto-tracks a page view on mount.
 *
 * @returns A memoized page function
 *
 * @example
 * Auto-track on mount:
 * ```tsx
 * import { usePage } from "@hatchmetrics/react"
 *
 * function DashboardPage() {
 *   usePage() // tracks a page view when this component mounts
 *   return <div>Dashboard</div>
 * }
 * ```
 *
 * @example
 * Manual tracking:
 * ```tsx
 * function TabView() {
 *   const page = usePage()
 *   return <button onClick={() => page({ tab: "settings" })}>Settings</button>
 * }
 * ```
 */
export function usePage(): (properties?: Record<string, unknown>) => void {
  const client = useHatchmetrics()

  const pageFn = React.useCallback(
    (properties?: Record<string, unknown>) => {
      client.page(undefined, properties)
    },
    [client],
  )

  // Auto-track page view on mount (no-args pattern)
  React.useEffect(() => {
    client.page()
  }, [client])

  return pageFn
}
