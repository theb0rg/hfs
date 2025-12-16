"use strict";{
  // Frontend: add file-menu actions that call the plugin endpoints.
  function addMenuAction(menu, action, index) {
    if (!Array.isArray(menu)) return
    if (menu.some(e => e && e.id === action.id)) return
    menu.splice(Math.min(Math.max(index, 0), menu.length), 0, action)
  }

  function normalizeUri(uri) {
    let u = uri
    try { u = decodeURIComponent(uri) } catch {}
    return u
  }

  function callApi(path, src) {
    const url = `${HFS.SPECIAL_URI}api/${path}?src=${encodeURIComponent(normalizeUri(src))}`
    return fetch(url, { method: 'POST' })
      .then(r => r.json().catch(() => null).then(j => ({ r, j })))
  }

  document.addEventListener('hfs.fileMenu', function (ev) {
    const detail = ev.detail || {}
    const params = detail.params || {}
    const entry = params.entry
    const menu = params.menu
    if (!entry || !Array.isArray(menu)) return

    // Keep this client-side check loose; server enforces admin.
    const loggedIn = !!(HFS.session && HFS.session.username)
    if (!loggedIn) return

    const ext = (entry.ext || '').toLowerCase()

    if (!entry.isFolder && ext === 'ico') {
      addMenuAction(menu, {
        id: 'set-folder-icon',
        label: 'Use as folder icon',
        subLabel: 'Copy to folder.ico',
        icon: 'star',
        onClick: function () {
          return callApi('set_folder_icon', entry.uri)
            .then(({ r, j }) => {
              if (!r || !r.ok) throw new Error((j && (j.detail || j.error)) || 'failed')
              alert('Folder icon set (folder.ico created).')
              location.reload()
            })
            .catch(() => alert('Failed to set folder icon.'))
        }
      }, 1)
    }

    if (!entry.isFolder && (ext === 'exe' || ext === 'dll')) {
      addMenuAction(menu, {
        id: 'set-folder-icon-from-exe',
        label: 'Use embedded icon as folder icon',
        subLabel: 'Extract to folder.ico',
        icon: 'star',
        onClick: function () {
          return callApi('set_folder_icon_from_exe', entry.uri)
            .then(({ r, j }) => {
              if (!r || !r.ok) throw new Error((j && (j.detail || j.error)) || 'failed')
              alert('Folder icon extracted (folder.ico created).')
              location.reload()
            })
            .catch(() => alert('Failed to extract icon from this file.'))
        }
      }, 2)
    }
  })
}
