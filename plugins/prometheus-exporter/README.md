## Summary
Adds a Prometheus-compatible metrics endpoint for HFS runtime activity (requests, downloads/uploads, and basic health).

## Motivation
HFS provides rich live information in the Admin-panel (activity, transfers), but it is not directly consumable by monitoring systems.
Prometheus is a common choice; this plugin exposes a `/metrics` endpoint that Prometheus can scrape.

## Existing exporters on this server (context)
- `prometheus-node-exporter` is already running (machine metrics on port 9100).
- This feature focuses on **HFS application metrics**, which node-exporter does not provide.

## User-facing behavior
- Exposes a Prometheus text endpoint (default: `GET /metrics`).
- By default only allows localhost scraping (safe-by-default).

## Metrics exported (initial set)
- `hfs_uptime_seconds`
- `hfs_requests_total{method,status,kind}` (kind: gui/api/file)
- `hfs_downloads_total`
- `hfs_uploads_total`
- `hfs_download_bytes_total` (best-effort)
- `hfs_upload_bytes_total` (best-effort)
- `hfs_active_transfers` (best-effort)

## Implementation
- Server-side plugin middleware:
  - Hooks each request and updates counters after completion.
  - Detects downloads/uploads using the same `ctx.state.*` signals used by existing plugins (best effort).

## Configuration
- `metrics_path` (default `/metrics`)
- `localhost_only` (default `true`) — only allow scraping from localhost.

## Security / privacy
- Metrics can expose operational info. Default is localhost-only.
- If remote scraping is required, prefer placing `/metrics` behind a reverse proxy with auth or IP allow-list.

## Future metrics ideas
- Active connections by account/IP, active downloads by type, per-status-code histograms.
- SRP login success/failure counters.
- Zip/archive generation timings.

## Test plan
- Enable plugin, `curl http://localhost:PORT/metrics` (or via proxy) and confirm Prometheus format.
- Download/upload a file and verify counters increment.
