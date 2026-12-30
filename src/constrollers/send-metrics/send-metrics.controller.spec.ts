import { Test } from "@nestjs/testing";
import { CONFIG, loadConfig } from "../../config.js";
import type { IMetric } from "../../models/IMetric.interface.js";
import { PrometheusService } from "../../services/prometheus.service.js";
import { SendMetricsController } from "./send-metrics.controller.js";

it("submits the validated batch in one call", async () => {
    const setMetrics = vi.fn();
    const moduleRef = await Test.createTestingModule({
        controllers: [SendMetricsController],
        providers: [
            { provide: CONFIG, useValue: loadConfig({}) },
            { provide: PrometheusService, useValue: { setMetrics } },
        ],
    }).compile();
    const batch: IMetric[] = [
        { name: "fcp", value: 10, labels: {} },
        { name: "lcp", value: 20, labels: { path: "/" } },
    ];
    moduleRef.get(SendMetricsController).sendMetrics(batch);
    expect(setMetrics).toHaveBeenCalledExactlyOnceWith(batch);
    await moduleRef.close();
});
