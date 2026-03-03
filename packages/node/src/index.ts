// Re-export everything from core
export * from "@hatchmetrics/core"

// Node.js-specific exports
export { init } from "./init"
export { captureGlobalErrors } from "./global-errors"
export { expressMiddleware, honoMiddleware } from "./middleware"
export type { ExpressMiddlewareOptions, HonoMiddlewareOptions } from "./middleware"
