import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: [
        "src/client/**/*.ts",
        "src/errors/**/*.ts",
        "src/repositories/**/*.ts",
      ],
      provider: "v8",
      reportsDirectory: "coverage-integration",
      reporter: ["text", "json", "html"],
      thresholds: {
        lines: 80,
        statements: 80,
      },
    },
    environment: "node",
    fileParallelism: false,
    include: ["tests/integration/**/*.test.ts"],
    sequence: {
      concurrent: false,
    },
  },
});
