import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException } from "@nestjs/common";
import { Readable } from "node:stream";
import { PrometheusService } from "../../services/prometheus.service.js";
import { SendMetricsController } from "./send-metrics.controller.js";
import type { Request as ExpressRequest } from "express";

describe("SendMetricsController", () => {
    let appController: SendMetricsController;

    const setMetrics = vi.fn<PrometheusService["setMetrics"]>();

    beforeEach(async () => {
        setMetrics.mockClear();
        const moduleRef: TestingModule = await Test.createTestingModule({
            controllers: [SendMetricsController],
            providers: [
                {
                    provide: PrometheusService,
                    useValue: { setMetrics },
                },
            ],
        }).compile();

        appController = moduleRef.get<SendMetricsController>(
            SendMetricsController,
        );
    });

    describe("sendMetrics", () => {
        it("should call prometheusService.setMetrics with valid metrics", async () => {
            const body = { test: 123 };
            const req = { readable: false } as unknown as ExpressRequest;
            await appController.sendMetrics(body, req);
            expect(setMetrics).toHaveBeenCalledWith(body);
        });

        it("should throw BadRequestException if body is empty", async () => {
            const body = {};
            const req = { readable: false } as unknown as ExpressRequest;
            await expect(appController.sendMetrics(body, req)).rejects.toThrow(
                BadRequestException,
            );
        });

        it("should throw BadRequestException if value is not number or IMetric", async () => {
            const body = { test: "string" } as unknown as Record<
                string,
                number
            >;
            const req = { readable: false } as unknown as ExpressRequest;
            await expect(appController.sendMetrics(body, req)).rejects.toThrow(
                BadRequestException,
            );
        });

        it("should parse raw body if request.readable is true", async () => {
            const metrics = { test: 42 };
            const req = Readable.from([
                Buffer.from(JSON.stringify(metrics)),
            ]) as ExpressRequest;
            await appController.sendMetrics({}, req);
            expect(setMetrics).toHaveBeenCalledWith(metrics);
        });
    });
});
