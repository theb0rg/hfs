## Summary
Adds optional support for per-folder icons in the directory listing by probing for a convention file (default: `folder.ico`) inside each folder.

## Motivation
HFS already supports custom icons globally and via the VFS, but a common “Windows share” convention is a `folder.ico` placed inside each directory. This feature makes HFS able to display that icon in the GUI list without requiring server-side per-folder configuration.

## User-facing behavior
- When enabled, folder rows in the GUI list attempt to load `<folder>/folder.ico`.
- If the file exists, the default folder icon is replaced by the `.ico`.
- If it does not exist, HFS behaves unchanged.

## Implementation
- Implemented as a **frontend plugin**:
  - `plugin.js` declares `frontend_js` + `frontend_css`.
  - `public/main.js` scans the list and swaps the icon when `folder.ico` is present (cached, debounced).
  - `public/style.css` sizes the inserted icon.

## Configuration
- `filename` (default `folder.ico`): icon filename to probe within each folder.

## Security / privacy
- This is purely client-side: it only attempts to load a file that would be accessible anyway.
- Adds extra requests (1 per folder row, cached).

## Test plan
- Create a folder containing `folder.ico` and verify the folder row shows the `.ico`.
- Create a folder without `folder.ico` and verify it shows the default folder icon.
- Ensure folders do not show two icons (default icon should be hidden when a custom `.ico` is applied).
