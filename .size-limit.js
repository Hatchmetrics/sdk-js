/**
 * Bundle size budgets for browser-facing packages.
 * Run: npm run size
 * @see https://github.com/ai/size-limit
 */
module.exports = [
  {
    name: "@hatchmetrics/browser (ESM, gzip)",
    path: "packages/browser/dist/index.js",
    import: "*",
    limit: "8 KB",
  },
  {
    name: "@hatchmetrics/react (ESM, gzip)",
    path: "packages/react/dist/index.js",
    import: "*",
    limit: "12 KB",
    ignore: ["react", "react-dom"],
  },
  {
    name: "@hatchmetrics/nextjs/client (ESM, gzip)",
    path: "packages/nextjs/dist/index.client.js",
    import: "*",
    limit: "12 KB",
    ignore: ["react", "react-dom", "next"],
  },
  {
    name: "@hatchmetrics/cdn (UMD, gzip)",
    path: "packages/cdn/dist/hatchmetrics.umd.js",
    limit: "10 KB",
  },
]
