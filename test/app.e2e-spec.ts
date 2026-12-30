import request from "supertest";
import { createApp } from "../src/app.js";

describe("Bretrics HTTP API", () => {
    let app: Awaited<ReturnType<typeof createApp>>;
    const endpoint = "/send-metrics/metrics";
    const http = () => request(app.getHttpServer());

    beforeEach(async () => {
        vi.stubEnv("BRETRICS_BODY_LIMIT_BYTES", "1024");
        app = await createApp(false);
        await app.init();
    });
    afterEach(async () => {
        vi.unstubAllEnvs();
        await app.close();
    });

    it("exports both beacon and JSON samples with the correct units and content type", async () => {
        await http()
            .post(endpoint)
            .type("text/plain; charset=UTF-8")
            .send(JSON.stringify({ lcp: 100, cls: 0.1 }))
            .expect(201);
        await http()
            .post(endpoint)
            .send({
                lcp: 125,
                fcp: {
                    value: 35,
                    labels: { path: "/test", device_type: "mobile" },
                },
            })
            .expect(201);
        const { text } = await http()
            .get("/metrics")
            .expect(200)
            .expect("Content-Type", /^text\/plain; version=0.0.4/);
        expect(text).toContain("bretrics_lcp_sum 225\n");
        expect(text).toContain("bretrics_lcp_count 2\n");
        expect(text).toContain("bretrics_cls_sum 0.1\n");
        expect(text).toMatch(
            /bretrics_fcp_sum\{(?=[^}]*path="\/test")(?=[^}]*device_type="mobile")[^}]*\} 35\n/,
        );
        expect(text).toContain("bretrics_internal_requests_total 2\n");
        expect(text).toContain("bretrics_internal_observations_total 4\n");
    });

    it.each([
        {},
        [1, 2],
        { lcp: "1" },
        { lcp: 1, fcp: { value: 2, labels: { route: "/" } } },
        { lcp: 1, "bad name": 0 },
        { lcp: 1, internal_requests_total: 1 },
        { lcp: 1, lcp_sum: 3 },
    ])("rejects %j without storing any part of the batch", async (body) => {
        await http().post(endpoint).send(body).expect(400);
        const { text } = await http().get("/metrics").expect(200);
        expect(text).not.toContain("bretrics_lcp");
        expect(text).toContain("bretrics_internal_active_metrics 0\n");
        expect(text).toContain("bretrics_internal_rejected_total 1\n");
        expect(text).toContain("bretrics_internal_observations_total 0\n");
    });

    it.each(["text/plain", "application/json"])(
        "maps invalid and oversized %s requests to client errors",
        async (type) => {
            await http().post(endpoint).type(type).send("not JSON").expect(400);
            await http()
                .post(endpoint)
                .type(type)
                .send(" ".repeat(1025))
                .expect(413);
            await http().post(endpoint).type(type).send("").expect(400);
            await http()
                .post(endpoint)
                .type("application/xml")
                .send("<data/>")
                .expect(415);
            const { text } = await http().get("/metrics").expect(200);
            expect(text).toContain("bretrics_internal_rejected_total 4\n");
        },
    );

    it("returns healthy responses without exposing metric data", async () => {
        for (const probe of ["live", "ready"]) {
            await http().get(`/health/${probe}`).expect(200, { status: "ok" });
        }
    });
});
