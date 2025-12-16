"use strict";{
  // This relies on starfield-background using requestAnimationFrame(draw) where cb.name === 'draw'.
  if (window.__hfsStarfieldPausePatch) return
  window.__hfsStarfieldPausePatch = true

  const origRaf = window.requestAnimationFrame.bind(window)
  let starfieldCb = null
  let paused = false

  window.requestAnimationFrame = function (cb) {
    if (cb && cb.name === 'draw') {
      starfieldCb = cb
      if (paused) return 0
    }
    return origRaf(cb)
  }

  function setPaused(p) {
    if (p === paused) return
    paused = p
    if (!paused && starfieldCb) origRaf(starfieldCb)
  }

  new MutationObserver(function () {
    setPaused(!!document.querySelector('.dialog-backdrop'))
  }).observe(document.body, { childList: true, subtree: true })
}
