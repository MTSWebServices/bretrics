import { BadRequestException } from "@nestjs/common";
import { loadConfig } from "../config.js";
import { MetricsValidationPipe } from "../pipes/metrics-validation.pipe.js";
import { PrometheusService } from "./prometheus.service.js";

describe("PrometheusService", () => {
    const config = loadConfig({
        BRETRICS_TTL_SECONDS: "10",
        BRETRICS_PREFIX: "test_",
        PROM_PREFIX: "test_",
    });
    const pipe = new MetricsValidationPipe(config);
    let service: PrometheusService;
    const send = (body: unknown) => service.setMetrics(pipe.transform(body));

    beforeEach(() => {
        vi.useFakeTimers({
            toFake: ["Date", "performance", "setInterval", "clearInterval"],
        });
        service = new PrometheusService(config);
    });
    afterEach(() => {
        service.onApplicationShutdown();
        vi.useRealTimers();
    });

    it("reuses one family and counts observations irrespective of label order", async () => {
        send({
            cls: 0.1,
            lcp: { value: 10, labels: { device_type: "mobile", path: "/" } },
        });
        send({
            lcp: { value: 20, labels: { path: "/", device_type: "mobile" } },
        });
        const text = await service.scrape();
        expect(text).toContain("test_cls_sum 0.1\n");
        expect(text).toMatch(/test_lcp_sum\{[^}]+\} 30\n/);
        expect(text).toMatch(/test_lcp_count\{[^}]+\} 2\n/);
        expect(text).toContain("bretrics_internal_active_label_sets 2\n");
        expect(text).toContain("bretrics_internal_observations_total 3\n");
    });

    it("expires idle labels independently and removes only the last empty family", async () => {
        const lcp = (path: string) =>
            send({ lcp: { value: 10, labels: { path } } });
        lcp("/old");
        lcp("/active");
        vi.advanceTimersByTime(6000);
        lcp("/active");
        vi.advanceTimersByTime(4000);
        const first = await service.scrape();
        expect(first).not.toContain("/old");
        expect(first).toContain('test_lcp_count{path="/active"} 2');
        expect(first).toContain("bretrics_internal_active_label_sets 1\n");
        vi.advanceTimersByTime(6000);
        const second = await service.scrape();
        expect(second).not.toContain("test_lcp");
        expect(second).toContain("bretrics_internal_expired_metrics_total 1\n");
        expect(second).toContain("bretrics_internal_active_metrics 0\n");
        lcp("/active");
        expect(await service.scrape()).toContain(
            'test_lcp_count{path="/active"} 1',
        );
    });

    it("preflights registry and generated names before modifying existing or new metrics", async () => {
        send({ a: 1 });
        for (const invalid of [
            { a_count: 1 },
            { b: 1, b_sum: 2 },
            { b_count: 1, b: 1 },
            { process_cpu_user_seconds_total: 4 },
        ]) {
            expect(() => send({ a: 3, other: 2, ...invalid })).toThrow(
                BadRequestException,
            );
        }
        const text = await service.scrape();
        expect(text).not.toContain("test_other");
        expect(text).toContain("test_a_count 1\n");
    });

    it("records successful and rejected requests and previous scrape duration", async () => {
        service.recordRequest(201, 0.02);
        service.recordRequest(400, 0.01);
        await service.scrape();
        const text = await service.scrape();
        expect(text).toContain("bretrics_internal_requests_total 2\n");
        expect(text).toContain("bretrics_internal_rejected_total 1\n");
        expect(text).toContain(
            "bretrics_internal_request_duration_seconds_count 2\n",
        );
        expect(text).toContain(
            "bretrics_internal_scrape_duration_seconds_count 1\n",
        );
    });

    it("cancels the shared cleanup interval on shutdown", () => {
        // collectDefaultMetrics also owns an independent event-loop sampler.
        const timers = vi.getTimerCount();
        send({ cls: 1, lcp: 30 });
        expect(vi.getTimerCount()).toBe(timers);
        service.onApplicationShutdown();
        expect(vi.getTimerCount()).toBe(timers - 1);
    });
});
