import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: { cues: "src/index.ts" },
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    clean: true,
  },
  {
    entry: { cues: "src/index.ts" },
    format: ["iife"],
    globalName: "cues",
    minify: true,
    sourcemap: true,
    outExtension: () => ({ js: ".iife.js" }),
  },
]);
