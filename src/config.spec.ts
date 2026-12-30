import { loadConfig } from "./config.js";

describe("loadConfig", () => {
    it("uses defaults without mutating the environment", () => {
        const env = {};
        expect(loadConfig(env)).toMatchObject({
            port: 3000,
            maxAgeSeconds: 600,
            ttlSeconds: 600,
            labels: ["device_type", "path"],
            prefix: "bretrics_",
            promPrefix: "",
            ageBuckets: 5,
            eventLoopMonitoringPrecision: 100,
            bodyLimitBytes: 102400,
        });
        expect(env).toEqual({});
    });

    it("uses the existing max age as the default TTL and supports a separate override", () => {
        const env = {
            PORT: "8090",
            BRETRICS_LABELS: "path, device",
            BRETRICS_MAXAGESECONDS: "120",
        };
        expect(loadConfig(env)).toMatchObject({
            port: 8090,
            labels: ["path", "device"],
            ttlSeconds: 120,
        });
        expect(
            loadConfig({ ...env, BRETRICS_TTL_SECONDS: "15" }).ttlSeconds,
        ).toBe(15);
    });

    it.each([
        ["PORT", "65536"],
        ["PORT", "abc"],
        ["BRETRICS_AGEBUCKETS", "0"],
        ["BRETRICS_MAXAGESECONDS", "-1"],
        ["BRETRICS_TTL_SECONDS", "1.5"],
        ["PROM_ELPRECISION", "0"],
        ["BRETRICS_PREFIX", "not valid"],
        ["PROM_PREFIX", "2"],
        ["BRETRICS_LABELS", "path, path"],
        ["BRETRICS_LABELS", "quantile"],
        ["BRETRICS_LABELS", "bad-key"],
        ["BRETRICS_PERCENTILES", "["],
        ["BRETRICS_PERCENTILES", "[0.5,0.5]"],
        ["BRETRICS_PERCENTILES", "[2]"],
        ["BRETRICS_PERCENTILES", "[]"],
        ["BRETRICS_PERCENTILES", "true"],
    ])("rejects %s=%s", (key, value) => {
        expect(() => loadConfig({ [key]: value })).toThrow(key);
    });
});
