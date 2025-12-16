exports.version = 1.0
exports.description = "Prometheus metrics exporter"
exports.apiRequired = 8.89 // for consistent ctx.state signals

exports.config = {
  metrics_path: { type: 'string', label: 'Metrics path', defaultValue: '/metrics' },
  localhost_only: { type: 'boolean', label: 'Allow only localhost', defaultValue: true },
}

exports.init = api => {
  const { isLocalHost } = api.require('./misc')

  const startedAt = Date.now()

  let activeTransfers = 0
  let downloadsTotal = 0
  let uploadsTotal = 0
  let downloadBytesTotal = 0
  let uploadBytesTotal = 0

  const requestsTotal = new Map() // key -> number

  function inc(map, key, by = 1) {
    map.set(key, (map.get(key) || 0) + by)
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
    if (m !== 'PUT' && m !== 'POST') return false
    if (ctx.status >= 300) return false
    // HFS uses PUT for upload, but keep POST too (future-proof)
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

    return lines.join('\n') + '\n'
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
            downloadBytesTotal += maybeGetResponseBytes(ctx)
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
