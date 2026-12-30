import { Module } from "@nestjs/common";
import { MetricsController } from "./constrollers/metrics/metrics.controller.js";
import { SendMetricsController } from "./constrollers/send-metrics/send-metrics.controller.js";
import { HealthController } from "./constrollers/health/health.controller.js";
import { CONFIG, loadConfig } from "./config.js";
import { MetricsValidationPipe } from "./pipes/metrics-validation.pipe.js";
import { PrometheusService } from "./services/prometheus.service.js";

@Module({
    controllers: [MetricsController, SendMetricsController, HealthController],
    providers: [
        { provide: CONFIG, useFactory: () => loadConfig() },
        MetricsValidationPipe,
        PrometheusService,
    ],
})
export class AppModule {}
