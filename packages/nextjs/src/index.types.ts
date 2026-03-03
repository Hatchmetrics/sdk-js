// Unified type declarations — TypeScript resolves this in all environments.
// At runtime, the bundler picks index.server.js or index.client.js
// based on the "browser" / "node" export condition.

// Server APIs (includes all core exports via @hatchmetrics/node)
export * from "@hatchmetrics/node"
export { init, type InitResult } from "./init"
export { withServerAction } from "./server-action"
export { withRouteHandler } from "./route-handler"

// Client APIs (React components + hooks — no overlap with node exports above)
export {
  HatchmetricsProvider,
  HatchmetricsContext,
  useHatchmetrics,
  useTrack,
  useIdentify,
  useGroup,
  usePage,
  HatchmetricsErrorBoundary,
  HatchmetricsErrorPage,
  useHatchmetricsErrorReporter,
  type HatchmetricsProviderProps,
  type HatchmetricsErrorBoundaryProps,
  type HatchmetricsErrorPageProps,
} from "@hatchmetrics/react"
