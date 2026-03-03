// Re-export everything from core so browser users only need @hatchmetrics/browser
export * from "@hatchmetrics/core"

// Browser-specific exports
export { init, type BrowserConfig } from "./init"
export { BrowserIdentityStore } from "./identity-store"
export { BrowserSessionManager } from "./session-store"
export { setupPageviewCapture } from "./autocapture/pageviews"
export { setupClickCapture } from "./autocapture/clicks"
export { setupErrorCapture } from "./autocapture/errors"
export { setupWebVitalsCapture } from "./autocapture/web-vitals"
export { captureUtmParams } from "./autocapture/utm"
export { isDoNotTrack, OptOutManager } from "./dnt"
