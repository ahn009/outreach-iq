import { defineConfig } from "tsup";

export default defineConfig({
  clean: true,
  entry: ["src/server.ts", "src/delivery-worker.ts"],
  external: ["@prisma/adapter-pg", "@prisma/client", "pg"],
  format: ["esm"],
  noExternal: ["@outreach-iq/config", "@outreach-iq/database"],
  platform: "node",
  sourcemap: true,
  target: "node22",
});
