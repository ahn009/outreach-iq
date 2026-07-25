import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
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
  },
});
