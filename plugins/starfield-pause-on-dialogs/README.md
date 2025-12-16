## Summary
Pauses the `starfield-background` animation while HFS dialogs are open to reduce UI lag.

## Motivation
Canvas-heavy effects can cause frame drops when combined with dialog overlays.

## Scope
This is plugin-specific (targets `starfield-background`).

## Implementation
Frontend-only plugin that watches for `.dialog-backdrop` and pauses/resumes the animation loop.

## Test plan
- Enable `starfield-background`.
- Open a file menu dialog → animation pauses.
- Close dialog → animation resumes.
