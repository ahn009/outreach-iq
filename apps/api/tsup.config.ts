import { defineConfig } from "tsup";

export default defineConfig({
  clean: true,
  entry: ["src/server.ts"],
  format: ["esm"],
  noExternal: ["@outreach-iq/config"],
  platform: "node",
  sourcemap: true,
  target: "node22",
});
