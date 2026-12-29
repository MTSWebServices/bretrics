import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import {
    collectDefaultMetrics,
    Registry,
    Summary,
} from "@prometheus-io/client";
import { config } from "../config.js";
import type { IMetric } from "../models/IMetric.interface.js";

@Injectable()
export class PrometheusService implements OnModuleDestroy {
    public readonly register: Registry;

    public readonly metrics = new Map<string, Summary<string>>();

    public readonly timers: Map<string, NodeJS.Timeout> = new Map();

    public constructor() {
        this.register = new Registry();
        collectDefaultMetrics({
            register: this.register,
            prefix: config.promPrefix,
            eventLoopMonitoringPrecision: config.eventLoopMonitoringPrecision,
        });
    }

    public onModuleDestroy(): void {
        for (const timer of this.timers.values()) {
            clearTimeout(timer);
        }
        this.timers.clear();
    }

    public setMetrics(metrics: Record<string, number | IMetric>): void {
        const metricNames = Reflect.ownKeys(metrics) as string[];
        for (const metricName of metricNames) {
            // create metric
            let summary = this.metrics.get(metricName);
            if (!summary) {
                summary = new Summary({
                    name: config.prefix + metricName,
                    help: config.prefix + metricName,
                    registers: [this.register],
                    percentiles: config.percentiles,
                    maxAgeSeconds: config.maxAgeSeconds,
                    ageBuckets: config.ageBuckets,
                    labelNames: config.labels,
                });

                this.metrics.set(metricName, summary);
            }

            // set metrics
            const metricValue = Reflect.get(metrics, metricName);

            if (typeof metricValue === "number") {
                summary.observe(metricValue);
            } else if ("value" in metricValue) {
                summary.observe(metricValue.labels, metricValue.value);
            }

            // set cleaner timer
            const timer = this.timers.get(metricName);
            if (timer) {
                clearTimeout(timer);
            }

            const timerNum = setTimeout(() => {
                this.register.removeSingleMetric(config.prefix + metricName);
                this.metrics.delete(metricName);
                this.timers.delete(metricName);
            }, config.maxAgeSeconds * 1000);
            this.timers.set(metricName, timerNum);
        }
    }
}
