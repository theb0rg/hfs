exports.version = 1.0
exports.description = "Prometheus metrics exporter"
exports.apiRequired = 8.89 // for consistent ctx.state signals

exports.config = {
  metrics_path: { type: 'string', label: 'Metrics path', defaultValue: '/metrics' },
  localhost_only: { type: 'boolean', label: 'Allow only localhost', defaultValue: true },
  allow_nets: { type: 'string', label: 'Allowed client networks for metrics (comma-separated CIDRs)', defaultValue: '' },
  export_client_ip: { type: 'boolean', label: 'Export per-client IP metrics (HIGH CARDINALITY)', defaultValue: false },
  max_client_ip_series: { type: 'number', label: 'Max IP series to keep (LRU eviction)', min: 0, defaultValue: 1000 },
  client_ip_mode: {
    type: 'select',
    label: 'Client IP label mode',
    options: [
      { value: 'raw', label: 'raw (privacy risk)' },
      { value: 'hash', label: 'hash (recommended)' },
    ],
    defaultValue: 'hash',
  },
  client_ip_hash_salt: { type: 'string', label: 'Optional salt for IP hashing', defaultValue: '' },
}

exports.init = api => {
  const { isLocalHost } = api.require('./misc')
  const crypto = api.require('crypto')

  const startedAt = Date.now()

  let activeTransfers = 0
  let downloadsTotal = 0
  let uploadsTotal = 0
  let downloadBytesTotal = 0
  let uploadBytesTotal = 0

  const requestsTotal = new Map() // key -> number
  const downloadsByIpTotal = new Map() // ipLabel -> number
  const downloadBytesByIpTotal = new Map() // ipLabel -> number

  function normalizeIp(ip) {
    // Normalize common forms:
    // - "1.2.3.4:5678" -> "1.2.3.4"
    // - "[::1]:5678" -> "::1"
    // - "[2001:db8::1]" -> "2001:db8::1"
    let s = String(ip || '').trim()
    if (!s) return ''
    if (s[0] === '[') {
      const end = s.indexOf(']')
      if (end > 0) s = s.slice(1, end)
      return s
    }
    // If it looks like IPv4:port, strip port
    if (s.includes('.') && s.includes(':')) {
      const m = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d+)$/.exec(s)
      if (m) return m[1]
    }
    return s
  }

  function inc(map, key, by = 1) {
    map.set(key, (map.get(key) || 0) + by)
  }

  function getClientIpLabel(ctx) {
    const ip = normalizeIp(String((ctx && ctx.ip) || '').trim())
    if (!ip) return ''
    const mode = String(api.getConfig('client_ip_mode') || 'hash')
    if (mode === 'raw') return ip
    const salt = String(api.getConfig('client_ip_hash_salt') || '')
    // short stable label to reduce cardinality impact a bit
    return crypto.createHash('sha256').update(salt + ip).digest('hex').slice(0, 16)
  }

  function lruTouch(map, key) {
    // Map preserves insertion order. Re-set moves key to the end (most recent).
    const v = map.get(key)
    if (v === undefined) return
    map.delete(key)
    map.set(key, v)
  }

  function lruEvictIfNeeded() {
    const max = Number(api.getConfig('max_client_ip_series'))
    if (!Number.isFinite(max) || max <= 0) return
    while (downloadsByIpTotal.size > max) {
      const oldest = downloadsByIpTotal.keys().next().value
      if (oldest === undefined) break
      downloadsByIpTotal.delete(oldest)
      downloadBytesByIpTotal.delete(oldest)
    }
  }

  function kindOf(ctx) {
    try {
      if (ctx.path && ctx.path.startsWith(api.Const.SPECIAL_URI)) return 'api'
      if (ctx.state && ctx.state.considerAsGui) return 'gui'
    } catch {}
    return 'file'
  }

  function maybeGetRequestBytes(ctx) {
    // Best-effort upload size (Content-Length)
    const h = ctx && ctx.headers
    const v = h && (h['content-length'] || h['Content-Length'])
    const n = v ? Number(v) : NaN
    return Number.isFinite(n) ? n : 0
  }

  function maybeGetResponseBytes(ctx) {
    // Best-effort response size; streaming responses may not have length
    const n = Number(ctx && (ctx.length || (ctx.response && ctx.response.length)))
    return Number.isFinite(n) ? n : 0
  }

  function isDownload(ctx) {
    if (!ctx || !ctx.state) return false
    if ((ctx.method || '').toUpperCase() !== 'GET') return false
    if (ctx.status >= 300) return false
    if (ctx.state.considerAsGui) return false
    if (ctx.state.includesLastByte === false) return false
    // Prefer same signals as download-counter plugin
    return !!(ctx.state.vfsNode || ctx.state.archive)
  }

  function isUpload(ctx) {
    if (!ctx) return false
    const m = (ctx.method || '').toUpperCase()
    // HFS uploads are PUT to a file path. Avoid counting API POSTs as uploads.
    if (m !== 'PUT') return false
    if (ctx.status >= 300) return false
    if (ctx.path && ctx.path.startsWith(api.Const.SPECIAL_URI)) return false
    return true
  }

  function renderPrometheus() {
    const now = Date.now()
    const uptime = (now - startedAt) / 1000

    const lines = []
    lines.push('# HELP hfs_uptime_seconds Uptime of the HFS process in seconds')
    lines.push('# TYPE hfs_uptime_seconds gauge')
    lines.push(`hfs_uptime_seconds ${uptime.toFixed(3)}`)

    lines.push('# HELP hfs_active_transfers Current in-flight downloads/uploads (best-effort)')
    lines.push('# TYPE hfs_active_transfers gauge')
    lines.push(`hfs_active_transfers ${activeTransfers}`)

    lines.push('# HELP hfs_downloads_total Total completed downloads (best-effort)')
    lines.push('# TYPE hfs_downloads_total counter')
    lines.push(`hfs_downloads_total ${downloadsTotal}`)

    lines.push('# HELP hfs_uploads_total Total completed uploads (best-effort)')
    lines.push('# TYPE hfs_uploads_total counter')
    lines.push(`hfs_uploads_total ${uploadsTotal}`)

    lines.push('# HELP hfs_download_bytes_total Total bytes served for downloads (best-effort)')
    lines.push('# TYPE hfs_download_bytes_total counter')
    lines.push(`hfs_download_bytes_total ${downloadBytesTotal}`)

    lines.push('# HELP hfs_upload_bytes_total Total bytes received for uploads (best-effort)')
    lines.push('# TYPE hfs_upload_bytes_total counter')
    lines.push(`hfs_upload_bytes_total ${uploadBytesTotal}`)

    lines.push('# HELP hfs_requests_total Total HTTP requests by method/status/kind')
    lines.push('# TYPE hfs_requests_total counter')
    for (const [key, val] of requestsTotal.entries()) {
      lines.push(`hfs_requests_total${key} ${val}`)
    }

    if (api.getConfig('export_client_ip')) {
      lines.push('# HELP hfs_downloads_by_client_total Total downloads by client (HIGH CARDINALITY; label=client)')
      lines.push('# TYPE hfs_downloads_by_client_total counter')
      for (const [client, val] of downloadsByIpTotal.entries())
        lines.push(`hfs_downloads_by_client_total{client=\"${client}\"} ${val}`)

      lines.push('# HELP hfs_download_bytes_by_client_total Total download bytes by client (HIGH CARDINALITY; label=client)')
      lines.push('# TYPE hfs_download_bytes_by_client_total counter')
      for (const [client, val] of downloadBytesByIpTotal.entries())
        lines.push(`hfs_download_bytes_by_client_total{client=\"${client}\"} ${val}`)
    }

    return lines.join('\n') + '\n'
  }

  function parseAllowNets() {
    const raw = String(api.getConfig('allow_nets') || '').trim()
    if (!raw) return []
    return raw.split(',').map(s => s.trim()).filter(Boolean)
  }

  function ipv4ToInt(ip) {
    const parts = ip.split('.')
    if (parts.length !== 4) return null
    let n = 0
    for (const p of parts) {
      if (!p || p.length > 3) return null
      const v = Number(p)
      if (!Number.isInteger(v) || v < 0 || v > 255) return null
      n = (n << 8) | v
    }
    return n >>> 0
  }

  function ipAllowed(ctx) {
    const nets = parseAllowNets()
    if (!nets.length) return true // empty means allow all (use with care)
    const ip = normalizeIp(String((ctx && ctx.ip) || '').trim())
    const ip4 = ipv4ToInt(ip)
    for (const net of nets) {
      // exact match
      if (net === ip) return true
      // CIDR v4
      const m = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(net)
      if (!m || ip4 === null) continue
      const base = ipv4ToInt(m[1])
      const bits = Number(m[2])
      if (base === null || !Number.isInteger(bits) || bits < 0 || bits > 32) continue
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
      if ((ip4 & mask) === (base & mask)) return true
    }
    return false
  }

  return {
    middleware: ctx => () => {
      const metricsPath = api.getConfig('metrics_path') || '/metrics'

      // Serve metrics early
      if (ctx.path === metricsPath) {
        if (api.getConfig('localhost_only') && !isLocalHost(ctx)) {
          ctx.status = 403
          ctx.body = 'forbidden\n'
          return ctx.stop()
        }
        if (!api.getConfig('localhost_only') && !ipAllowed(ctx)) {
          ctx.status = 403
          ctx.body = 'forbidden\n'
          return ctx.stop()
        }
        ctx.type = 'text/plain; version=0.0.4; charset=utf-8'
        ctx.body = renderPrometheus()
        ctx.status = 200
        return ctx.stop()
      }

      // After other middlewares have run, update counters.
      try {
        const method = (ctx.method || 'GET').toUpperCase()
        const status = Number(ctx.status || 0)
        const kind = kindOf(ctx)
        const label = `{method="${method}",status="${status}",kind="${kind}"}`
        inc(requestsTotal, label, 1)

        if (isDownload(ctx)) {
          activeTransfers++
          const done = ctx.state && ctx.state.completed
          const finalize = () => {
            downloadsTotal++
            const bytes = maybeGetResponseBytes(ctx)
            downloadBytesTotal += bytes

            if (api.getConfig('export_client_ip')) {
              const client = getClientIpLabel(ctx)
              if (client) {
                inc(downloadsByIpTotal, client, 1)
                inc(downloadBytesByIpTotal, client, bytes)
                lruTouch(downloadsByIpTotal, client)
                lruTouch(downloadBytesByIpTotal, client)
                lruEvictIfNeeded()
              }
            }
            activeTransfers = Math.max(0, activeTransfers - 1)
          }
          if (done && typeof done.then === 'function') done.then(finalize, finalize)
          else finalize()
        } else if (isUpload(ctx)) {
          activeTransfers++
          const done = ctx.state && ctx.state.completed
          const finalize = () => {
            uploadsTotal++
            uploadBytesTotal += maybeGetRequestBytes(ctx)
            activeTransfers = Math.max(0, activeTransfers - 1)
          }
          if (done && typeof done.then === 'function') done.then(finalize, finalize)
          else finalize()
        }
      } catch {
        // metrics must never break requests
      }
    }
  }
}
