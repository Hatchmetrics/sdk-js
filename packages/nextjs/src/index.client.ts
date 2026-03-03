// Client-side entry for "use client" files — import from "@hatchmetrics/nextjs/client".
// "use client" banner added by tsup.
//
// Re-exports everything from @hatchmetrics/react which includes:
//   React:     HatchmetricsProvider, useHatchmetrics, useTrack, useIdentify, useGroup, usePage
//   Browser:   init, createClient (browser-safe)
//   Error:     HatchmetricsErrorBoundary, HatchmetricsErrorPage, useHatchmetricsErrorReporter
//   Types:     HatchmetricsConfig, HatchmetricsClient, etc.

export * from "@hatchmetrics/react"
