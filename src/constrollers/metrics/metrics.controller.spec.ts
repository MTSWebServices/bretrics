import type { Response } from "express";
import { Test } from "@nestjs/testing";
import { PrometheusService } from "../../services/prometheus.service.js";
import { MetricsController } from "./metrics.controller.js";

it("serves the service output with its Prometheus content type", async () => {
    const service = {
        contentType: "text/plain; version=0.0.4; charset=utf-8",
        scrape: vi.fn().mockResolvedValue("example 7\n"),
    };
    const moduleRef = await Test.createTestingModule({
        controllers: [MetricsController],
        providers: [{ provide: PrometheusService, useValue: service }],
    }).compile();
    const response = {
        set: vi.fn().mockReturnThis(),
        send: vi.fn().mockReturnThis(),
    };
    await moduleRef
        .get(MetricsController)
        .getMetrics(response as unknown as Response);
    expect(service.scrape).toHaveBeenCalledOnce();
    expect(response.set).toHaveBeenCalledWith(
        "Content-Type",
        service.contentType,
    );
    expect(response.send).toHaveBeenCalledWith("example 7\n");
    await moduleRef.close();
});
