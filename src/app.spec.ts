import request from "supertest";
import { createApp } from "./app.js";
import { HealthController } from "./constrollers/health/health.controller.js";
import { JsonLogger } from "./services/json-logger.service.js";

it("marks readiness unavailable while draining but keeps liveness independent", async () => {
    const app = await createApp(false);
    try {
        await app.init();
        const http = request(app.getHttpServer());
        await http.get("/health/ready").expect(200);
        app.get(HealthController).onModuleDestroy();
        await http.get("/health/ready").expect(503);
        await http.get("/health/live").expect(200);
        await http.post("/send-metrics/metrics").send({ cls: 0 }).expect(201);
        await http
            .post("/send-metrics/metrics")
            .type("xml")
            .send("<data/>")
            .expect(415);
    } finally {
        await app.close();
    }
});

it("logs JSON with Nest context and redacted structured fields", () => {
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    try {
        new JsonLogger().log({ path: "/", token: "sensitive" }, "Ingest");
        const line = String(write.mock.calls[0][0]);
        expect(JSON.parse(line)).toMatchObject({
            context: "Ingest",
            message: { path: "/" },
        });
        expect(line).not.toContain("sensitive");
    } finally {
        write.mockRestore();
    }
});
