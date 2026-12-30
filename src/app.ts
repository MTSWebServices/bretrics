import type { LoggerService } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module.js";
import { CONFIG, type AppConfig } from "./config.js";
import { JsonLogger } from "./services/json-logger.service.js";
import { PrometheusService } from "./services/prometheus.service.js";

export async function createApp(
    logger: LoggerService | false = new JsonLogger(),
) {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        logger,
        bodyParser: false,
        abortOnError: false,
    });
    const config = app.get<AppConfig>(CONFIG);
    const metrics = app.get(PrometheusService);
    const types = ["application/json", "text/plain"];
    app.use(
        "/send-metrics/metrics",
        (req: Request, res: Response, next: NextFunction) => {
            if (req.method !== "POST") return next();
            const start = performance.now();
            res.once("finish", () =>
                metrics.recordRequest(
                    res.statusCode,
                    (performance.now() - start) / 1000,
                ),
            );
            if (req.is(types) === false) {
                res.status(415).json({
                    statusCode: 415,
                    message: "Expected application/json or text/plain",
                });
                return;
            }
            next();
        },
    );
    app.useBodyParser("json", { type: types, limit: config.bodyLimitBytes });
    app.enableShutdownHooks();
    return app;
}
