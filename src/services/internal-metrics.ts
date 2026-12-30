import { Counter, Gauge, type Registry, Summary } from "@prometheus-io/client";

export const internalPrefix = "bretrics_internal_";

export function internalMetrics(registry: Registry) {
    const options = (name: string, help: string) => ({
        name: internalPrefix + name,
        help,
        registers: [registry],
    });
    const duration = (name: string, help: string) =>
        new Summary({
            ...options(name, help),
            percentiles: [0.5, 0.95, 0.99],
            maxAgeSeconds: 600,
            ageBuckets: 5,
        });
    return {
        requests: new Counter(
            options("requests_total", "Completed ingestion requests"),
        ),
        rejected: new Counter(
            options("rejected_total", "Failed ingestion requests"),
        ),
        observations: new Counter(
            options("observations_total", "Accepted metric values"),
        ),
        expired: new Counter(
            options(
                "expired_metrics_total",
                "Metric families removed after inactivity",
            ),
        ),
        active: new Gauge(
            options("active_metrics", "Active user metric families"),
        ),
        sets: new Gauge(
            options(
                "active_label_sets",
                "Active user metric and label combinations",
            ),
        ),
        requestDuration: duration(
            "request_duration_seconds",
            "Ingestion time in seconds",
        ),
        scrapeDuration: duration(
            "scrape_duration_seconds",
            "Time to generate metrics in seconds",
        ),
    };
}
