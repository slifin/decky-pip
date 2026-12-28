/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
    packageManager: "npm",
    testRunner: "vitest",
    plugins: ["@stryker-mutator/vitest-runner"],
    mutate: [
        "src/geometry.tsx",
        "src/layout.ts",
        "src/screen.ts",
        "src/persistence.ts",
        "src/useUIComposition.tsx",
    ],
    vitest: {
        configFile: "vitest.config.ts",
    },
    coverageAnalysis: "perTest",
    reporters: ["clear-text", "progress", "json"],
    thresholds: {
        high: 85,
        low: 70,
        break: 65,
    },
};
