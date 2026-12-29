import { Test, TestingModule } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { App } from "supertest/types.js";
import { AppModule } from "../src/app.module.js";

describe("AppController (e2e)", () => {
    let app: INestApplication<App>;

    beforeEach(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    it("accepts a text/plain beacon and exposes its value", async () => {
        await request(app.getHttpServer())
            .post("/send-metrics/metrics")
            .type("text/plain")
            .send(JSON.stringify({ beacon_e2e: 17 }))
            .expect(201);

        await request(app.getHttpServer())
            .get("/metrics")
            .expect(200)
            .expect(/beacon_e2e_sum 17\n/);
    });

    it("/send-metrics/metrics (POST) + /metrics (GET)", async () => {
        // 1. Отправляем метрику
        const metricName = "test_metric_e2e";
        const metricValue = 42;
        await request(app.getHttpServer())
            .post("/send-metrics/metrics")
            .send({ [metricName]: metricValue })
            .expect(201); // NestJS по умолчанию возвращает 201 для POST

        // 2. Получаем метрики
        const res = await request(app.getHttpServer())
            .get("/metrics")
            .expect(200);

        // 3. Проверяем, что наша метрика есть в ответе
        expect(res.text).toContain(metricName);
    });

    it("/send-metrics/metrics (POST, IMetric) + /metrics (GET)", async () => {
        // 1. Отправляем метрику в формате IMetric (value + labels)
        const metricName = "test_metric_imetric_e2e";
        const metricValue = 123;
        const labels = { path: "/test", device_type: "e2e" };
        const payload = {
            [metricName]: {
                value: metricValue,
                labels,
            },
        };
        await request(app.getHttpServer())
            .post("/send-metrics/metrics")
            .send(payload)
            .expect(201);

        // 2. Получаем метрики
        const res = await request(app.getHttpServer())
            .get("/metrics")
            .expect(200);

        // 3. Проверяем, что метрика и лейблы есть в ответе
        expect(res.text).toContain(metricName);
        expect(res.text).toContain('path="/test"');
        expect(res.text).toContain('device_type="e2e"');
    });
});
