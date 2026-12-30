import {
    BadRequestException,
    Inject,
    Injectable,
    type OnApplicationShutdown,
} from "@nestjs/common";
import {
    collectDefaultMetrics,
    Registry,
    Summary,
} from "@prometheus-io/client";
import { CONFIG, type AppConfig } from "../config.js";
import type { IMetric } from "../models/IMetric.interface.js";
import { internalMetrics, internalPrefix } from "./internal-metrics.js";

function sampleNames(name: string) {
    return [name, `${name}_count`, `${name}_sum`];
}

type Family = { summary: Summary<string>; size: number };
type Series = {
    name: string;
    labels: IMetric["labels"];
    family: Family;
    expires: number;
};

@Injectable()
export class PrometheusService implements OnApplicationShutdown {
    private readonly registry = new Registry();
    private readonly stats = internalMetrics(this.registry);
    private readonly families = new Map<string, Family>();
    private readonly series = new Map<string, Series>();
    private readonly reserved = new Set<string>();
    private readonly cleaner: NodeJS.Timeout;
    public readonly contentType = this.registry.contentType;

    constructor(@Inject(CONFIG) private readonly config: AppConfig) {
        collectDefaultMetrics({
            register: this.registry,
            prefix: config.promPrefix,
            eventLoopMonitoringPrecision: config.eventLoopMonitoringPrecision,
        });
        for (const { name, type } of this.registry.getMetricsAsArray()) {
            this.reserved.add(name);
            if (type === "histogram" || type === "summary") {
                this.reserved.add(`${name}_sum`);
                this.reserved.add(`${name}_count`);
                if (type === "histogram") this.reserved.add(`${name}_bucket`);
            }
        }
        this.cleaner = setInterval(
            () => this.expire(),
            Math.min(config.ttlSeconds, 30) * 1000,
        ).unref();
    }

    onApplicationShutdown() {
        clearInterval(this.cleaner);
        this.series.clear();
        this.families.clear();
        this.reserved.clear();
        this.registry.clear();
    }

    recordRequest(status: number, seconds: number) {
        this.stats.requests.inc();
        if (status >= 400) this.stats.rejected.inc();
        this.stats.requestDuration.observe(seconds);
    }

    async scrape(): Promise<string> {
        const start = performance.now();
        this.expire();
        this.stats.active.set(this.families.size);
        this.stats.sets.set(this.series.size);
        try {
            return await this.registry.metrics();
        } finally {
            this.stats.scrapeDuration.observe(
                (performance.now() - start) / 1000,
            );
        }
    }

    setMetrics(batch: IMetric[]) {
        this.expire();
        this.checkNames(batch);
        const expires = performance.now() + this.config.ttlSeconds * 1000;
        for (const { name, labels, value } of batch) {
            const full = this.config.prefix + name;
            const family = this.getOrCreate(full);
            family.summary.observe(labels, value);
            const key = JSON.stringify([
                full,
                ...this.config.labels.map((label) => labels[label]),
            ]);
            // Re-insertion keeps the map ordered by expiration without one timer per series.
            if (!this.series.delete(key)) family.size++;
            this.series.set(key, { name: full, family, labels, expires });
        }
        this.stats.observations.inc(batch.length);
    }

    // Validate generated sample names too, before recording the first observation.
    private checkNames(batch: IMetric[]) {
        const pending = new Set<string>();
        for (const { name } of batch) {
            const full = this.config.prefix + name;
            if (this.families.has(full)) continue;
            for (const sample of sampleNames(full)) {
                if (
                    sample.startsWith(internalPrefix) ||
                    this.reserved.has(sample) ||
                    pending.has(sample)
                ) {
                    throw new BadRequestException(
                        `Metric name conflict: ${name}`,
                    );
                }
                pending.add(sample);
            }
        }
    }

    private getOrCreate(name: string): Family {
        const existing = this.families.get(name);
        if (existing) return existing;
        const summary = new Summary<string>({
            name,
            help: name,
            registers: [this.registry],
            percentiles: this.config.percentiles,
            maxAgeSeconds: this.config.maxAgeSeconds,
            ageBuckets: this.config.ageBuckets,
            labelNames: this.config.labels,
        });
        const family = { summary, size: 0 };
        this.families.set(name, family);
        for (const sample of sampleNames(name)) this.reserved.add(sample);
        return family;
    }

    private expire() {
        const now = performance.now();
        for (const [key, { name, labels, family, expires }] of this.series) {
            if (expires > now) break;
            this.series.delete(key);
            family.summary.remove(labels);
            if (--family.size === 0) {
                this.registry.removeSingleMetric(name);
                this.families.delete(name);
                for (const sample of sampleNames(name))
                    this.reserved.delete(sample);
                this.stats.expired.inc();
            }
        }
    }
}
