"use strict";{
  const TEXT_EXTS = ['txt','md','log','ini','cfg','conf','json','yml','yaml','csv','nfo']

  function isTextEntry(entry) {
    if (!entry || entry.isFolder || entry.web || entry.cantOpen) return false
    const ext = String(entry.ext || '').toLowerCase()
    return TEXT_EXTS.includes(ext)
  }

  function TextShow(props) {
    return HFS.h('iframe', {
      src: props.src,
      className: props.className,
      style: { width: '100%', height: '100%', border: 'none', background: '#111' },
      onLoad: props.onLoad,
    })
  }

  document.addEventListener('hfs.fileMenu', function (ev) {
    const detail = ev.detail || {}
    const params = detail.params || {}
    const entry = params.entry
    const menu = params.menu
    if (!entry || !Array.isArray(menu) || !isTextEntry(entry)) return

    // Remove any existing open/show to avoid duplicates
    for (let i = menu.length - 1; i >= 0; i--) {
      const m = menu[i]
      if (m && (m.id === 'open' || m.id === 'show' || m.id === 'open-text')) menu.splice(i, 1)
    }

    menu.unshift({
      id: 'open-text',
      label: 'Open',
      icon: 'file',
      onClick: function () {
        if (typeof HFS.fileShow === 'function') HFS.fileShow(entry)
        else window.open(entry.uri, '_blank')
      }
    })
  })

  document.addEventListener('hfs.fileShow', function (ev) {
    const detail = ev.detail || {}
    const params = detail.params || {}
    const entry = params.entry
    const output = detail.output
    if (!entry || !Array.isArray(output) || !isTextEntry(entry)) return
    output.push(TextShow)
  })
}
