// Re-export everything from browser so React users only need @hatchmetrics/react
export * from "@hatchmetrics/browser"

// Provider
export { HatchmetricsProvider, HatchmetricsContext } from "./context"
export type { HatchmetricsProviderProps } from "./context"

// Hooks
export { useHatchmetrics, useTrack, useIdentify, useGroup, usePage } from "./hooks"

// Error boundary
export {
  HatchmetricsErrorBoundary,
  HatchmetricsErrorPage,
  useHatchmetricsErrorReporter,
} from "./error-boundary"
export type {
  HatchmetricsErrorBoundaryProps,
  HatchmetricsErrorPageProps,
} from "./error-boundary"
