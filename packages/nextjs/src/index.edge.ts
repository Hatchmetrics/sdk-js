// Edge-safe entry — resolved by bundler when "edge-light" or "worker" condition matches.
// No Node.js built-ins.
// Re-exports from @hatchmetrics/core (not @hatchmetrics/node which has Node.js-specific features).

export * from "@hatchmetrics/core"

export { init, type InitResult } from "./init-edge"
export { withServerAction } from "./server-action"
export { withRouteHandler } from "./route-handler"
