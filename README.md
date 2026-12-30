# Bretrics

[![Docker](https://img.shields.io/docker/v/mtsrus/bretrics?label=Docker&logo=docker)](https://hub.docker.com/r/mtsrus/bretrics)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![NestJS](https://img.shields.io/badge/NestJS-12.x-E0234E?logo=nestjs)](https://nestjs.com/)
[![Node.js](https://img.shields.io/badge/Node.js-26.x-339933?logo=node.js)](https://nodejs.org/)

> **Real-time browser metrics collection microservice for Prometheus**

Bretrics accepts [Web Vitals](https://web.dev/vitals/) and custom browser measurements over HTTP.
It stores summaries in memory and exposes them for Prometheus to scrape.

## Features

- **Web Vitals Support** — Collect FCP, LCP, CLS, TTI, and custom metrics
- **Custom Labels** — Add dimensions like path, device type, or user segments
- **Prometheus Native** — Built-in `/metrics` endpoint with configurable percentiles
- **Docker Ready** — Production-ready container images
- **High Performance** — Built on NestJS with minimal overhead
- **Configurable** — Flexible environment variable configuration

## Quick Start

### Using Docker

```sh
docker run -it --rm -p 3000:3000 mtsrus/bretrics
```

### Send Test Metrics

```sh
# Simple metrics
curl -X POST http://localhost:3000/send-metrics/metrics \
  -H 'Content-Type: application/json' \
  -d '{"fcp": 500, "cls": 0.1, "inp": 175}'

# Metrics with labels
curl -X POST http://localhost:3000/send-metrics/metrics \
  -H 'Content-Type: application/json' \
  -d '{"lcp": {"value": 1250, "labels": {"path": "/app", "device_type": "mobile"}}}'
```

### View Metrics

Open [http://localhost:3000/metrics](http://localhost:3000/metrics) to see Prometheus-formatted metrics.

## Installation

### Production Deployment

```sh
docker run -d \
  --name bretrics \
  --restart always \
  -p 3000:3000 \
  mtsrus/bretrics
```

### Run from source

Use Node.js 26 and npm. The example environment file is optional; the application does not read it automatically.

```sh
npm ci
npm run build
node --env-file=.env.example dist/main.js
```

### Local monitoring stack

```sh
docker compose up --build -d
```

Send the example requests above and allow at least 15 seconds for the first scrape.
Open [Prometheus](http://127.0.0.1:9090) or the [Grafana dashboard](http://127.0.0.1:3001/d/bretrics/bretrics).
The stack binds to loopback and enables anonymous read-only Grafana access for local development only.
Run `docker compose down` to stop it. See [monitoring files](examples/monitoring) for provisioning details.

## Configuration

Configuration is validated at startup. Invalid values stop startup and identify the variable to fix.

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | HTTP port (1 to 65535) | `3000` |
| `BRETRICS_PREFIX` | Prefix for web metrics | `bretrics_` |
| `BRETRICS_LABELS` | Allowed label names, comma-separated | `device_type,path` |
| `BRETRICS_PERCENTILES` | Nonempty JSON array of unique numbers in [0, 1] | `[0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99]` |
| `BRETRICS_MAXAGESECONDS` | Sliding window for user quantiles, seconds | `600` |
| `BRETRICS_TTL_SECONDS` | Inactivity timeout per label set, seconds | `BRETRICS_MAXAGESECONDS` |
| `BRETRICS_BODY_LIMIT_BYTES` | HTTP body size for both JSON and text, bytes | `102400` |
| `BRETRICS_AGEBUCKETS` | Sliding window bucket count | `5` |
| `PROM_PREFIX` | Prefix for Node.js and process metrics only | `""` |
| `PROM_ELPRECISION` | Event loop precision (ms) | `100` |

Durations, bucket count and body size must be positive integers. Use distinct Prometheus label names;
`quantile`, names starting with `__` and built-in object property names are reserved.

### Units and retention

Send `fcp`, `lcp`, `inp`, `ttfb` and `tti` in **milliseconds**, as reported by browser timing APIs.
`cls` is a unitless score. Bretrics never converts or renames submitted values. Do not mix units within one name.
For new custom durations prefer a `_seconds` suffix with values in seconds, and `_bytes` for sizes in bytes.

Each name and label combination has its own expiration time. An observation only refreshes that combination.
Expired series disappear on the next ingest or scrape and are also swept in the background at least every 30 seconds.
The last expiration removes the whole family. Quantiles use the sliding window; `_sum` and `_count` accumulate
until expiration or restart. Restarting loses in-memory observations. Scrape each replica independently.
There is no cap on metric names or label combinations. Unique paths can increase memory and scrape costs.

## API Reference

### POST `/send-metrics/metrics`

Send a nonempty JSON object as `application/json` or `text/plain` (including `navigator.sendBeacon`).
Each value is a finite number or an object with a finite `value` and optional `labels`.
Names match `[a-zA-Z_:][a-zA-Z0-9_:]*`. Labels must be configured keys with string or finite number values.
Numbers become strings, empty labels are omitted, and the client's separator `|` is not accepted in label values.
The final name must not collide with system metrics, `bretrics_internal_*`, or generated `_sum` / `_count` samples.

**Request Body:**

```json
{
  "metricName": 123.45,
  "anotherMetric": {
    "value": 67.89,
    "labels": {
      "path": "/dashboard",
      "device_type": "desktop"
    }
  }
}
```

The whole batch is validated before recording observations. A rejected batch records no user values.

| Status | Meaning |
| --- | --- |
| `201` | Batch recorded, no response body |
| `400` | Malformed JSON, empty or invalid batch, disallowed labels or conflicting names |
| `413` | HTTP body exceeds `BRETRICS_BODY_LIMIT_BYTES` |
| `415` | Unsupported content type or encoding |

### Health checks

`GET /health/live` and `GET /health/ready` return `200` with `{"status":"ok"}` without generating metrics.
On shutdown, readiness returns `503` while the listener is still available. Nest handles termination signals
and closes the server before disposing of application metrics.

### GET `/metrics`

Prometheus metrics endpoint.

**Response:** Prometheus text format with user summaries, Node.js metrics and these fixed service metrics:

| Name | Type and meaning |
| --- | --- |
| `bretrics_internal_requests_total` | Counter of completed ingestion requests, including failures |
| `bretrics_internal_rejected_total` | Counter of ingestion responses with status 400 or above |
| `bretrics_internal_observations_total` | Counter of accepted metric values |
| `bretrics_internal_active_metrics` | Gauge of user metric families |
| `bretrics_internal_active_label_sets` | Gauge of active name and label combinations, including unlabeled values |
| `bretrics_internal_expired_metrics_total` | Counter of families removed by expiration |
| `bretrics_internal_request_duration_seconds` | Summary of ingestion latency in seconds |
| `bretrics_internal_scrape_duration_seconds` | Summary of scrape generation time in seconds, visible next scrape |

### PromQL examples

LCP p75 in milliseconds per replica and label set (do not average quantiles across replicas):

```promql
bretrics_lcp{quantile="0.75"}
```

Mean LCP over five minutes, aggregated by path across replicas:

```promql
sum by (path) (rate(bretrics_lcp_sum[5m])) / sum by (path) (rate(bretrics_lcp_count[5m]))
```

Rejected requests per second:

```promql
sum(rate(bretrics_internal_rejected_total[5m]))
```

## Client Integration

To send metrics from the browser, integrate with [Web Vitals](https://web.dev/vitals/):

```javascript
import { onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals";

function sendMetric({ name, value }) {
    const body = JSON.stringify({
        [name.toLowerCase()]: {
            value,
            labels: {
                path: window.location.pathname,
                device_type: /Mobile/.test(navigator.userAgent) ? "mobile" : "desktop",
            },
        },
    });
    navigator.sendBeacon("/send-metrics/metrics", body);
}

onCLS(sendMetric);
onFCP(sendMetric);
onINP(sendMetric);
onLCP(sendMetric);
onTTFB(sendMetric);
```

Run this once in your browser entry point, not at every render. For React or Vue, put the snippet in
`vitals.js` and import it once using `import "./vitals.js";` in `main.tsx` or `main.ts` before mounting.
Use a same-origin reverse proxy for the POST route. Prefer route templates such as `/products/:id` if actual
paths contain private identifiers. The server does not rewrite paths.

## Security

> **Important:** The `/metrics` endpoint exposes internal metrics. Restrict it to your monitoring network.

Example nginx configuration:

```nginx
location /metrics {
  allow 10.0.0.0/8;
  deny all;
}
```

## Contributing

See the [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md).

## License

This project is licensed under the [MIT License](LICENSE).
