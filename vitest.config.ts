import { defineConfig } from "vitest/config";

export default defineConfig({
    resolve: { tsconfigPaths: true },
    test: {
        globals: true,
        root: "./",
        include: ["**/*.spec.ts"],
        coverage: {
            include: ["src/**/*.ts"],
            thresholds: {
                lines: 85,
                functions: 85,
                statements: 85,
                branches: 80,
            },
        },
    },
});
