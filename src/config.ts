export const metricNamePattern = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/;

function parsePercentiles(input: string): number[] {
    let values: unknown;
    try {
        values = JSON.parse(input);
    } catch {
        throw new Error("BRETRICS_PERCENTILES must be a JSON array");
    }
    if (
        !Array.isArray(values) ||
        !values.length ||
        !values.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
        new Set(values).size !== values.length
    ) {
        throw new Error(
            "BRETRICS_PERCENTILES must contain unique numbers from 0 to 1",
        );
    }
    return values;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
    function integer(key: string, fallback: number, max = 2147483647) {
        const value = env[key] ?? String(fallback);
        if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) {
            throw new Error(`${key} must be an integer between 1 and ${max}`);
        }
        return Number(value);
    }

    const labels = (env.BRETRICS_LABELS ?? "device_type,path")
        .split(",")
        .map((key) => key.trim());
    if (
        new Set(labels).size !== labels.length ||
        labels.some(
            (key) =>
                !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) ||
                key.startsWith("__") ||
                key === "quantile" ||
                Object.hasOwn(Object.prototype, key),
        )
    ) {
        throw new Error(
            "BRETRICS_LABELS must contain unique, non-reserved Prometheus label names",
        );
    }
    const prefix = env.BRETRICS_PREFIX ?? "bretrics_";
    const promPrefix = env.PROM_PREFIX ?? "";
    for (const [key, value] of Object.entries({
        BRETRICS_PREFIX: prefix,
        PROM_PREFIX: promPrefix,
    })) {
        if (value && !metricNamePattern.test(value))
            throw new Error(`${key} is not a valid metric prefix`);
    }
    const maxAgeSeconds = integer("BRETRICS_MAXAGESECONDS", 600);
    return {
        port: integer("PORT", 3000, 65535),
        prefix,
        promPrefix,
        labels,
        maxAgeSeconds,
        ttlSeconds: integer("BRETRICS_TTL_SECONDS", maxAgeSeconds),
        percentiles: parsePercentiles(
            env.BRETRICS_PERCENTILES ?? "[0.01,0.1,0.25,0.5,0.75,0.9,0.99]",
        ),
        ageBuckets: integer("BRETRICS_AGEBUCKETS", 5),
        eventLoopMonitoringPrecision: integer("PROM_ELPRECISION", 100),
        bodyLimitBytes: integer("BRETRICS_BODY_LIMIT_BYTES", 102400),
    };
}

export const CONFIG = Symbol("BRETRICS_CONFIG");
export type AppConfig = ReturnType<typeof loadConfig>;
