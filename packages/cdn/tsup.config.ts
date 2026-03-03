import { defineConfig } from "tsup"

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["iife"],
  outDir: "dist",
  minify: true,
  clean: true,
  target: "es2020",
  noExternal: [/.*/],
  outExtension() {
    return { js: ".umd.js" }
  },
})
