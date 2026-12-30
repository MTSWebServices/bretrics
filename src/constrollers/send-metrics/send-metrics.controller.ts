import { Body, Controller, Post } from "@nestjs/common";
import type { IMetric } from "../../models/IMetric.interface.js";
import { MetricsValidationPipe } from "../../pipes/metrics-validation.pipe.js";
import { PrometheusService } from "../../services/prometheus.service.js";

@Controller("send-metrics")
export class SendMetricsController {
    constructor(private readonly prometheusService: PrometheusService) {}

    @Post("metrics")
    public sendMetrics(@Body(MetricsValidationPipe) metrics: IMetric[]): void {
        this.prometheusService.setMetrics(metrics);
    }
}
