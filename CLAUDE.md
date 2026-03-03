# Hatchmetrics JavaScript SDK — AI Agent Instructions

## Package Structure

This is a monorepo managed with npm workspaces. All packages live under `packages/`.

| Package | Path | Description |
|---------|------|-------------|
| `@hatchmetrics/core` | `packages/core` | Core SDK — types, transport, batching, zero dependencies |
| `@hatchmetrics/browser` | `packages/browser` | Browser integration — window error handlers, fetch interceptor |
| `@hatchmetrics/node` | `packages/node` | Node.js integration — server-side error capture, middleware |
| `@hatchmetrics/react` | `packages/react` | React integration — provider, error boundary, hooks |
| `@hatchmetrics/nextjs` | `packages/nextjs` | Next.js integration — automatic server/client instrumentation |
| `@hatchmetrics/vue` | `packages/vue` | Vue integration — plugin and error handler |
| `@hatchmetrics/cdn` | `packages/cdn` | CDN bundle — UMD drop-in script tag (private, not published) |

## Dependency Graph

```
core -> browser -> react -> nextjs
core -> node ------------>  nextjs
              browser -> vue
              browser -> cdn
```

Build order: `core -> (node, browser) -> (react, vue) -> (nextjs, cdn)`

## Build Commands

```bash
npm run build          # Build all packages in dependency order
npm run clean          # Remove all dist/ folders
npm run typecheck      # Type-check all packages
npm run lint           # ESLint all source files
npm run format         # Prettier format all source files
npm run format:check   # Check formatting without writing
npm run size           # Check bundle size budgets
npm run test           # Run vitest
npm run test:watch     # Run vitest in watch mode
```

## Naming Conventions

- npm scope: `@hatchmetrics/*`
- GitHub org: `gethatchmetrics`
- Repo: `hatchmetrics-js`

## API Keys and Environment Variables

- API key prefix: `dp_sk_`
- Environment variables:
  - `HATCHMETRICS_KEY` — Server-side API key
  - `NEXT_PUBLIC_HATCHMETRICS_KEY` — Client-side API key (Next.js)
  - `HATCHMETRICS_HOST` — Custom API host (server-side)
  - `NEXT_PUBLIC_HATCHMETRICS_HOST` — Custom API host (Next.js client-side)

## Versioning

All packages are versioned together using changesets with fixed versioning.
Run `npx changeset` to create a new changeset before submitting a PR.

## Code Style

- TypeScript strict mode
- No semicolons (prettier `semi: false`)
- Double quotes (prettier `singleQuote: false`)
- Trailing commas everywhere
- 100 char line width
- ESM-first (`"type": "module"` in all packages)
