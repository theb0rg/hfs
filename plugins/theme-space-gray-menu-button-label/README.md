## Summary
Adds CSS to make the per-row file-menu button more discoverable in the Space Gray theme.

## Motivation
The default icon-only menu button can be hard to find, especially on touch devices. Adding a "MENU" label improves discoverability.

## Scope
This is theme-specific (targets `space-gray-theme`).

## Implementation
A small CSS addition (same rules currently used in local deployment):
- widen the button
- add `::after { content: " MENU" }`

## Test plan
- Enable `space-gray-theme`.
- Confirm the row menu button shows "MENU".
