import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      exclude: [
        "src/modules/authentication/authentication.module.ts",
        "src/modules/authentication/better-auth.factory.ts",
        "src/modules/authentication/better-auth.gateway.ts",
        "src/modules/delivery/delivery.module.ts",
        "src/modules/delivery/workers/delivery-worker.module.ts",
      ],
      include: ["src/app.ts", "src/modules/**/*.ts", "src/shared/**/*.ts"],
      provider: "v8",
      reporter: ["text", "json", "html"],
      thresholds: {
        lines: 80,
        statements: 80,
      },
    },
    environment: "node",
    globals: true,
    include: ["tests/*.test.ts"],
  },
});
