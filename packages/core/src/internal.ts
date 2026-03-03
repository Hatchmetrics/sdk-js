// ---------------------------------------------------------------------------
// Internal API — @hatchmetrics/core/internal
//
// Exports used by sibling packages (@hatchmetrics/browser, @hatchmetrics/node,
// @hatchmetrics/nextjs, etc.) but NOT part of the public API.
// ---------------------------------------------------------------------------

export { Transport } from "./transport"
export { EventBatcher } from "./batcher"
export { CoreSessionManager } from "./session"
export { MemoryIdentityStore, generateAnonymousId } from "./identity"
export { resolveConfig, isConfigValid, EVENT_LEVEL_ORDER } from "./config"
export type { ResolvedConfig } from "./config"
export { createClientState, cloneState, addBreadcrumbToState } from "./state"
export { parseTraceparent } from "./traceparent"
export type { TraceContext } from "./traceparent"
