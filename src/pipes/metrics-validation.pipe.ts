import {
    BadRequestException,
    Inject,
    Injectable,
    type PipeTransform,
} from "@nestjs/common";
import { CONFIG, metricNamePattern, type AppConfig } from "../config.js";
import type { IMetric } from "../models/IMetric.interface.js";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

@Injectable()
export class MetricsValidationPipe implements PipeTransform<
    unknown,
    IMetric[]
> {
    constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

    transform(body: unknown): IMetric[] {
        if (!isRecord(body) || !Object.keys(body).length) {
            throw new BadRequestException(
                "Expected a non-empty object of metrics",
            );
        }
        return Object.entries(body).map(([name, metric]) => {
            if (!metricNamePattern.test(name)) {
                throw new BadRequestException("Invalid metric name");
            }
            const value = isRecord(metric) ? metric.value : metric;
            if (typeof value !== "number" || !Number.isFinite(value)) {
                throw new BadRequestException(
                    `Expected a finite number for ${name}`,
                );
            }
            const input =
                isRecord(metric) && Object.hasOwn(metric, "labels")
                    ? metric.labels
                    : {};
            if (!isRecord(input))
                throw new BadRequestException(`Invalid labels for ${name}`);
            const labels: Record<string, string> = {};
            for (const [key, label] of Object.entries(input)) {
                if (
                    !this.config.labels.includes(key) ||
                    (typeof label !== "string" && !Number.isFinite(label))
                ) {
                    throw new BadRequestException(`Invalid label for ${name}`);
                }
                // The client uses '|' between values; empty labels equal absent labels in Prometheus.
                const text = String(label);
                if (text.includes("|"))
                    throw new BadRequestException(
                        `Invalid label separator for ${name}`,
                    );
                if (text !== "") labels[key] = text;
            }
            return { name, value, labels };
        });
    }
}
