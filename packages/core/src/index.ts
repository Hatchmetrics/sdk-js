// ---------------------------------------------------------------------------
// Public API — @hatchmetrics/core
// ---------------------------------------------------------------------------

export { HatchmetricsClient, createClient } from "./client"
export { noopClient } from "./noop-client"
export { SDK_VERSION, SDK_NAME } from "./version"

export type {
  HatchmetricsConfig,
  AutocaptureConfig,
  AnalyticsEvent,
  EventType,
  EventLevel,
  SdkSource,
  UserTraits,
  GroupTraits,
  BeforeSendEvent,
  Breadcrumb,
  ClientState,
  IdentityStore,
  SessionManager,
} from "./types"
