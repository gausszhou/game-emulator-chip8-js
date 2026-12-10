import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        coverage: {
            provider: "v8",
            reporter: ["text", "html", "lcov", "json-summary"],
            reportsDirectory: "./coverage",
            include: ["src/**/*.ts"],
            exclude: ["src/index.ts", "src/AudioDevice.ts"],
            thresholds: {
                statements: 90,
                branches: 80,
                functions: 95,
                lines: 92,
            },
        },
    },
});
