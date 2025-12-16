## Summary
Adds an optional reverse-proxy safety guard that redirects non-canonical / non-proxied requests to the canonical HTTPS origin.

## Motivation
When HFS is behind a reverse proxy (recommended), users sometimes access HFS directly via `http://<lan-ip>` or another hostname.
Because cookies are host+scheme scoped, this can look like “random logouts” or inconsistent admin state.

## User-facing behavior
- Requests that don’t match the configured canonical hostname (or aren’t marked as HTTPS by the proxy) are redirected (GET/HEAD) to the canonical HTTPS origin.
- Non-GET/HEAD requests are rejected with a small JSON error.

## Implementation
- Server-side middleware plugin.
- Assumes a reverse proxy sets `X-Forwarded-Proto: https`.

## Configuration
- `canonical_host` (default `share.borgnet.se`)
- `canonical_origin` (default `https://<canonical_host>`)

## Test plan
- With proxy: request HFS using the canonical URL → should work normally.
- Direct access: request `http://<lan-ip>/` → should redirect to `https://<canonical_host>/`.
- Verify logins are consistently performed on the canonical host.
