"use strict";{
  function setup() {
    document.addEventListener('click', function (ev) {
      if (!(ev.target instanceof Element)) return
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return

      const anchor = ev.target.closest('ul.dir li .link-wrapper a')
      if (!anchor) return

      if (ev.target.closest('.entry-panel') || ev.target.closest('input[type="checkbox"]')) return

      const li = anchor.closest('li')
      if (!li) return
      const btn = li.querySelector('.file-menu-button, .popup-menu-button')
      if (!(btn instanceof HTMLElement)) return

      ev.preventDefault()
      ev.stopPropagation()

      btn.dispatchEvent(new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: ev.clientX,
        clientY: ev.clientY,
        screenX: ev.screenX,
        screenY: ev.screenY,
      }))
    }, true)
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup)
  else setup()
}
