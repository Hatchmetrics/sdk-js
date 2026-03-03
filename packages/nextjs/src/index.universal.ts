// Boundary-neutral entry — no "use client", no "server-only".
// Safe to import from server code, client code, and shared modules.
//
// Use this for code that's imported by BOTH server and client:
//   import { SDK_VERSION } from "@hatchmetrics/nextjs/universal"
//
// For server-only code (instrumentation.ts, API routes): import from "@hatchmetrics/nextjs"
// For client-only code ("use client" components):        import from "@hatchmetrics/nextjs/client"

export { SDK_VERSION, SDK_NAME } from "@hatchmetrics/core"
export type {
  HatchmetricsConfig,
  AutocaptureConfig,
  AnalyticsEvent,
  EventType,
  SdkSource,
  UserTraits,
  GroupTraits,
  BeforeSendEvent,
  ClientState,
  IdentityStore,
  SessionManager,
} from "@hatchmetrics/core"
