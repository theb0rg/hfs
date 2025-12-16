exports.version = 1.0
exports.description = "Redirect non-canonical / non-proxied requests to canonical HTTPS"
exports.apiRequired = 8.0

exports.config = {
  canonical_host: { label: 'Canonical hostname', type: 'string', defaultValue: 'share.borgnet.se' },
  canonical_origin: { label: 'Canonical origin', type: 'string', defaultValue: 'https://share.borgnet.se' },
}

exports.init = api => {
  const canonicalHost = String(api.getConfig('canonical_host') || 'share.borgnet.se').toLowerCase()
  const canonicalOrigin = String(api.getConfig('canonical_origin') || `https://${canonicalHost}`)

  function getHost(ctx) {
    const h = (ctx.headers && ctx.headers.host) || ''
    return String(h).split(':')[0].toLowerCase()
  }

  function getForwardedProto(ctx) {
    const v = (ctx.headers && (ctx.headers['x-forwarded-proto'] || ctx.headers['x-forwarded-protocol'])) || ''
    return String(v).split(',')[0].trim().toLowerCase()
  }

  return {
    async middleware(ctx) {
      // Let ACME challenges through if ever used
      if (ctx.path && ctx.path.startsWith('/.well-known/acme-challenge/')) return

      const host = getHost(ctx)
      const xfp = getForwardedProto(ctx)

      // Require canonical hostname and proxy HTTPS
      const ok = host === canonicalHost && xfp === 'https'
      if (ok) return

      const m = (ctx.method || '').toUpperCase()
      if (m === 'GET' || m === 'HEAD') {
        const target = canonicalOrigin + (ctx.originalUrl || ctx.url || '/')
        ctx.status = 308
        ctx.set('Location', target)
        ctx.body = `Redirecting to ${target}`
        return ctx.stop()
      }

      ctx.status = 400
      ctx.body = { ok: false, error: 'wrong_host_or_proto', host, xfp }
      return ctx.stop()
    }
  }
}
