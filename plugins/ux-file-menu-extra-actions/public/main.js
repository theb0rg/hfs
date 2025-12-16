"use strict";{
  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText)
      return navigator.clipboard.writeText(text).catch(function () {})
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    try { document.execCommand('copy') } catch {}
    document.body.removeChild(ta)
  }

  // Patch dialog title to use entry name
  function setupTitlePatch() {
    if (window.__hfsMenuTitlePatch) return
    window.__hfsMenuTitlePatch = true
    const obs = new MutationObserver(function () {
      const last = window.__hfsLastFileMenuEntry
      if (!last || !last.name) return
      document.querySelectorAll('.file-dialog .dialog-title').forEach(function (el) {
        if (!(el instanceof HTMLElement)) return
        const txt = (el.textContent || '').trim()
        if (!txt || txt === 'Folder menu' || txt === 'File menu') el.textContent = last.name
      })
    })
    obs.observe(document.body, { childList: true, subtree: true })
  }

  function setup() {
    setupTitlePatch()

    document.addEventListener('hfs.fileMenu', function (ev) {
      const detail = ev.detail || {}
      const params = detail.params || {}
      const entry = params.entry
      const menu = params.menu
      if (!entry || !Array.isArray(menu)) return

      window.__hfsLastFileMenuEntry = entry

      // Remove less-used actions
      for (let i = menu.length - 1; i >= 0; i--) {
        const m = menu[i]
        if (m && (m.id === 'comment' || m.id === 'list')) menu.splice(i, 1)
      }

      // Add Open folder
      if (entry.isFolder && !entry.web && !entry.cantOpen && !menu.some(e => e && e.id === 'open-folder')) {
        menu.unshift({
          id: 'open-folder',
          label: 'Open folder',
          icon: 'folder',
          onClick: function () {
            if (typeof HFS.navigate === 'function') HFS.navigate(entry.uri)
            else location.href = entry.uri
          }
        })
      }

      // Add Link/share
      if (!menu.some(e => e && e.id === 'share-link')) {
        const prefix = (HFS && HFS.prefixUrl) || ''
        let href = location.origin + prefix + entry.uri
        if (!entry.isFolder && !entry.web && !entry.cantOpen) href += '?dl'
        else if (entry.isFolder && !entry.web && !entry.cantOpen) href += '?get=zip'

        const shareEntry = {
          id: 'share-link',
          label: 'Link / share',
          subLabel: 'Copy download link',
          icon: 'link',
          onClick: function () { return copyToClipboard(href) }
        }
        menu.splice(menu.length > 0 ? 1 : 0, 0, shareEntry)
      }
    })
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup)
  else setup()
}
