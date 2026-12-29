import { Module } from "@nestjs/common";
import { MetricsController } from "./constrollers/metrics/metrics.controller.js";
import { SendMetricsController } from "./constrollers/send-metrics/send-metrics.controller.js";
import { JsonLogger } from "./services/json-logger.service.js";
import { PrometheusService } from "./services/prometheus.service.js";

@Module({
    imports: [],
    controllers: [MetricsController, SendMetricsController],
    providers: [JsonLogger, PrometheusService],
})
export class AppModule {}
