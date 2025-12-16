## Summary
Makes list row clicks open the file/folder context menu (instead of immediately navigating/downloading), improving mobile/touch UX.

## Motivation
HFS file-menu is powerful but easy to miss. On touch devices, users often tap a row expecting actions; this feature makes the menu the primary interaction.

## User-facing behavior
- Clicking/tapping a file/folder name in the GUI list opens the per-row menu.
- Does not interfere with clicks on checkboxes or the right-side entry panel.

## Implementation
Frontend-only plugin:
- Captures click events on `ul.dir li .link-wrapper a` and re-dispatches a click on the existing menu button.

## Test plan
- Tap a row name → menu opens.
- Tap the checkbox → checkbox toggles, menu does not open.
- Tap the right-side panel → unchanged.
