import React, { type ReactNode, type ErrorInfo } from "react"
import type { HatchmetricsClient } from "@hatchmetrics/core"
import { HatchmetricsContext } from "./context"
import { useHatchmetrics } from "./hooks"

// ---------------------------------------------------------------------------
// Class-based error boundary
// ---------------------------------------------------------------------------

/**
 * Props for the HatchmetricsErrorBoundary component.
 */
export interface HatchmetricsErrorBoundaryProps {
  /** Content to render when an error occurs. Static ReactNode or render function. */
  fallback?: ReactNode | ((props: { error: Error; resetError: () => void }) => ReactNode)
  /** Child components to protect with the error boundary. */
  children: ReactNode
  /** Called when an error is caught, after reporting to Hatchmetrics. */
  onError?: (error: Error, errorInfo: ErrorInfo) => void
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

/**
 * Error boundary component that catches React rendering errors in child
 * components and automatically reports them to Hatchmetrics via
 * `client.track("$error", ...)`.
 *
 * Uses the nearest `<HatchmetricsProvider>` from context.
 *
 * @example
 * ```tsx
 * import { HatchmetricsErrorBoundary } from "@hatchmetrics/react"
 *
 * function App() {
 *   return (
 *     <HatchmetricsErrorBoundary fallback={<div>Something went wrong</div>}>
 *       <MyComponent />
 *     </HatchmetricsErrorBoundary>
 *   )
 * }
 * ```
 *
 * @example
 * With render function fallback:
 * ```tsx
 * <HatchmetricsErrorBoundary
 *   fallback={({ error, resetError }) => (
 *     <div>
 *       <p>Error: {error.message}</p>
 *       <button onClick={resetError}>Retry</button>
 *     </div>
 *   )}
 * >
 *   <MyComponent />
 * </HatchmetricsErrorBoundary>
 * ```
 */
export class HatchmetricsErrorBoundary extends React.Component<
  HatchmetricsErrorBoundaryProps,
  ErrorBoundaryState
> {
  static contextType = HatchmetricsContext
  declare context: HatchmetricsClient | null

  constructor(props: HatchmetricsErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const client = this.context
    if (client) {
      client.track("$error", {
        message: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack ?? undefined,
      })
    }
    this.props.onError?.(error, errorInfo)
  }

  resetError = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError && this.state.error) {
      const { fallback } = this.props
      if (typeof fallback === "function") {
        return (fallback as (props: { error: Error; resetError: () => void }) => ReactNode)({
          error: this.state.error,
          resetError: this.resetError,
        })
      }
      if (fallback) {
        return fallback
      }
      // No fallback provided — render children (allow recovery)
      return this.props.children
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Next.js error.tsx compatible component
// ---------------------------------------------------------------------------

/**
 * Props for the HatchmetricsErrorPage component.
 * Matches the Next.js `error.tsx` page contract.
 */
export interface HatchmetricsErrorPageProps {
  /** The error that was thrown. */
  error: Error & { digest?: string }
  /** Function to reset the error boundary and retry rendering. */
  reset: () => void
  /** Optional fallback UI. If not provided, renders a default error UI. */
  fallback?: ReactNode
  /** Optional children to render instead of default UI. */
  children?: ReactNode
}

/**
 * Drop-in error page component for Next.js `error.tsx` or `global-error.tsx`.
 *
 * Automatically reports the error to Hatchmetrics when a `<HatchmetricsProvider>`
 * is present in the component tree. If no provider is found, the error is
 * silently ignored (graceful degradation).
 *
 * @example
 * One-line setup for `app/error.tsx`:
 * ```tsx
 * "use client"
 * export { HatchmetricsErrorPage as default } from "@hatchmetrics/react"
 * ```
 *
 * @example
 * Custom UI:
 * ```tsx
 * "use client"
 * import { HatchmetricsErrorPage } from "@hatchmetrics/react"
 *
 * export default function ErrorPage({ error, reset }) {
 *   return (
 *     <HatchmetricsErrorPage error={error} reset={reset}>
 *       <div>Custom error UI</div>
 *     </HatchmetricsErrorPage>
 *   )
 * }
 * ```
 */
export function HatchmetricsErrorPage({
  error,
  reset,
  fallback,
  children,
}: HatchmetricsErrorPageProps) {
  const client = useHatchmetrics()

  React.useEffect(() => {
    client.track("$error", {
      message: error.message,
      stack: error.stack,
      digest: (error as Error & { digest?: string }).digest,
    })
  }, [error, client])

  if (children) {
    return <>{children}</>
  }

  if (fallback) {
    return <>{fallback}</>
  }

  return (
    <div style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h2 style={{ marginBottom: "1rem" }}>Something went wrong</h2>
      <p style={{ color: "#666", marginBottom: "1.5rem" }}>
        {error.message || "An unexpected error occurred."}
      </p>
      <button
        onClick={reset}
        style={{
          padding: "0.5rem 1rem",
          borderRadius: "0.375rem",
          border: "1px solid #ccc",
          background: "#fff",
          cursor: "pointer",
          fontSize: "0.875rem",
        }}
      >
        Try again
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Hook for manual error reporting
// ---------------------------------------------------------------------------

/**
 * Hook that reports an error to Hatchmetrics on mount.
 * Use in custom `error.tsx` pages when you want your own UI
 * but still want automatic error reporting.
 *
 * @param error - The error to report
 * @param digest - Optional error digest (from Next.js)
 *
 * @example
 * ```tsx
 * // app/error.tsx
 * "use client"
 * import { useHatchmetricsErrorReporter } from "@hatchmetrics/react"
 *
 * export default function ErrorPage({ error, reset }) {
 *   useHatchmetricsErrorReporter(error, error.digest)
 *   return <div>Custom error UI <button onClick={reset}>Retry</button></div>
 * }
 * ```
 */
export function useHatchmetricsErrorReporter(error: Error, digest?: string): void {
  const client = useHatchmetrics()

  React.useEffect(() => {
    client.track("$error", {
      message: error.message,
      stack: error.stack,
      digest,
    })
  }, [error, digest, client])
}
