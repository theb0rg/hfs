"use strict";{
  // Frontend plugin: replace folder icon with folder.ico if present
  const cfg = HFS.getPluginConfig()
  const FILENAME = (cfg && cfg.filename) || 'folder.ico'

  const cache = Object.create(null) // url -> boolean | Promise<boolean>

  function isPromise(x) { return x && typeof x.then === 'function' }

  function hasIcon(url) {
    const v = cache[url]
    if (v === true || v === false) return Promise.resolve(v)
    if (isPromise(v)) return v
    const p = fetch(url, { method: 'HEAD', cache: 'force-cache' })
      .then(r => !!(r && r.ok))
      .catch(() => fetch(url, { method: 'GET', cache: 'force-cache' }).then(r => !!(r && r.ok)).catch(() => false))
      .then(ok => (cache[url] = ok, ok))
    cache[url] = p
    return p
  }

  function looksLikeFolderHref(href) {
    return typeof href === 'string' && href.length > 0 && href[href.length - 1] === '/'
  }

  function hideDefaultIconInLink(anchor, keepImg) {
    try {
      const toHide = anchor.querySelectorAll('svg, .entry-icon, .icon, img')
      for (const el of toHide) {
        if (!(el instanceof Element)) continue
        if (el === keepImg) continue
        if (el.classList && el.classList.contains('hfs-folder-ico')) continue
        el.style.display = 'none'
      }
    } catch {}
  }

  function installIco(anchor, icoUrl) {
    let img = anchor.querySelector('img.hfs-folder-ico')
    if (!(img instanceof HTMLImageElement)) {
      img = document.createElement('img')
      img.className = 'hfs-folder-ico'
      img.alt = ''
      img.decoding = 'async'
      anchor.insertBefore(img, anchor.firstChild)
    }
    if (img.src !== icoUrl) img.src = icoUrl
    hideDefaultIconInLink(anchor, img)
  }

  function scan() {
    const items = document.querySelectorAll('ul.dir li')
    for (const li of items) {
      if (!(li instanceof HTMLElement)) continue
      const anchor = li.querySelector('.link-wrapper a') || li.querySelector('a')
      if (!(anchor instanceof HTMLAnchorElement)) continue

      // already processed
      if (anchor.querySelector('img.hfs-folder-ico')) continue

      let href = anchor.href || ''
      if (!href) continue
      href = href.split('#')[0].split('?')[0]
      if (!looksLikeFolderHref(href)) continue

      let icoUrl = ''
      try { icoUrl = new URL(FILENAME, href).toString() } catch { icoUrl = '' }
      if (!icoUrl) continue

      ;(function(a, url){
        hasIcon(url).then(ok => {
          if (!ok) return
          if (!document.body.contains(a)) return
          installIco(a, url)
        })
      })(anchor, icoUrl)
    }
  }

  let scheduled = 0
  function scheduleScan() {
    if (scheduled) return
    scheduled = window.setTimeout(() => { scheduled = 0; scan() }, 150)
  }

  const root = document.getElementById('root') || document.body
  new MutationObserver(scheduleScan).observe(root, { childList: true, subtree: true })
  scheduleScan()
}
