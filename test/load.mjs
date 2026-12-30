import { Agent, request } from "node:http";
import {
    monitorEventLoopDelay,
    performance,
    PerformanceObserver,
} from "node:perf_hooks";
import { setImmediate, setTimeout as sleep } from "node:timers/promises";

const concurrency = 8;
const ttl = 3;
const prefix = "bretrics_load_";
Object.assign(process.env, {
    BRETRICS_MAXAGESECONDS: String(ttl),
    BRETRICS_TTL_SECONDS: String(ttl),
    BRETRICS_PREFIX: prefix,
    BRETRICS_LABELS: "device_type,path",
});
const { createApp } = await import("../dist/app.js");

const single = { body: JSON.stringify({ fcp: 12 }) };
const beacon = { body: JSON.stringify({ beacon: 17 }), type: "text/plain" };
const batches = Array.from({ length: 64 }, (_, route) => {
    const labels = { device_type: "mobile", path: `/route/${route}` };
    const body = JSON.stringify({
        lcp: { value: 120 + route, labels },
        cls: { value: 0.02, labels },
        ttfb: { value: 35, labels },
    });
    return { body };
});
const mixed = batches.flatMap((batch) => [single, batch, beacon]);

const agent = new Agent({ keepAlive: true, maxSockets: concurrency + 1 });
const app = await createApp(false);
function send(payload) {
    const options = {
        host: "127.0.0.1",
        port: app.getHttpServer().address().port,
        agent,
        signal: AbortSignal.timeout(2000),
        method: payload ? "POST" : "GET",
        path: payload ? "/send-metrics/metrics" : "/metrics",
        headers: payload
            ? { "Content-Type": payload.type ?? "application/json" }
            : {},
    };
    return new Promise((resolve, reject) => {
        const req = request(options, (res) => {
            let text = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => (text += chunk));
            res.on("error", reject);
            res.on("end", () => {
                if (res.statusCode === (payload ? 201 : 200)) resolve(text);
                else reject(new Error(`HTTP ${res.statusCode}`));
            });
        });
        req.on("error", reject);
        req.end(payload?.body);
    });
}

const round = (n) => Math.round(n * 100) / 100;
function memory() {
    const { heapUsed, rss } = process.memoryUsage();
    return { heapMiB: round(heapUsed / 2 ** 20), rssMiB: round(rss / 2 ** 20) };
}

function latency(times) {
    times.sort((a, b) => a - b);
    const p = (q) =>
        times.length ? round(times[Math.ceil(q * times.length) - 1]) : null;
    return {
        count: times.length,
        p50Ms: p(0.5),
        p95Ms: p(0.95),
        p99Ms: p(0.99),
    };
}

async function scrape() {
    const start = performance.now();
    const text = await send();
    const ms = performance.now() - start;
    const samples = text.split("\n").filter((line) => line.startsWith(prefix));
    const series = samples.filter((line) => /_count[{ ]/.test(line)).length;
    return {
        ms,
        bytes: Buffer.byteLength(text),
        series,
        samples: samples.length,
    };
}

async function run(phase, seconds, payloads, concurrentScrapes = false) {
    const posts = [];
    const scrapes = [];
    const errors = {};
    let next = 0;
    let gcCount = 0;
    let gcMs = 0;
    const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
            gcCount++;
            gcMs += entry.duration;
        }
    });
    const delay = monitorEventLoopDelay({ resolution: 10 });
    observer.observe({ entryTypes: ["gc"] });
    delay.enable();
    const start = performance.now();
    const deadline = start + seconds * 1000;
    async function worker(isScrape) {
        while (performance.now() < deadline) {
            const before = performance.now();
            try {
                if (isScrape) scrapes.push(await scrape());
                else {
                    await send(payloads[next++ % payloads.length]);
                    posts.push(performance.now() - before);
                }
            } catch (error) {
                const key = `${isScrape ? "GET" : "POST"} ${error.code ?? error.message}`;
                errors[key] = (errors[key] ?? 0) + 1;
                process.exitCode = 1;
            }
            const remaining = deadline - performance.now();
            if (isScrape && remaining >= 1)
                await sleep(Math.min(250, remaining));
        }
    }
    const writers = Array.from({ length: concurrency }, () => worker(false));
    const reader = concurrentScrapes && worker(true);
    await Promise.all(writers);
    const stopped = performance.now();
    await reader;
    delay.disable();
    await setImmediate();
    observer.disconnect();
    const last = await scrape();
    console.log(
        JSON.stringify({
            phase,
            rps: round((posts.length * 1000) / (stopped - start)),
            ...memory(),
            gcCount,
            gcMs: round(gcMs),
            loopP99Ms: round(delay.percentile(99) / 1e6),
            post: latency(posts),
            errors,
            concurrentScrapes: {
                ...latency(scrapes.map((s) => s.ms)),
                maxBytes: Math.max(0, ...scrapes.map((s) => s.bytes)),
            },
            finalScrape: { ...last, ms: round(last.ms) },
        }),
    );
    if (!last.series) throw new Error(`${phase}: no load series exposed`);
    return stopped;
}

try {
    await app.listen(0, "127.0.0.1");
    global.gc?.();
    console.log(
        JSON.stringify({ phase: "baseline", concurrency, ttl, ...memory() }),
    );
    await run("single", 4, [single]);
    await run("batch", 4, batches);
    await run("beacon", 4, [beacon]);
    await run("mixed", 5, mixed, true);
    const stopped = await run("soak", 12, mixed, true);

    global.gc?.();
    const before = memory();
    let last;
    do {
        await sleep(250);
        last = await scrape();
    } while (last.samples && performance.now() - stopped < (ttl + 3) * 1000);
    const elapsedMs = round(performance.now() - stopped);
    global.gc?.();
    console.log(
        JSON.stringify({
            phase: "recovery",
            elapsedMs,
            recovered: !last.samples,
            before,
            after: memory(),
            finalScrape: { ...last, ms: round(last.ms) },
        }),
    );
    if (last.samples) process.exitCode = 1;
} finally {
    agent.destroy();
    await app.close();
}
