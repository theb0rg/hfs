## Summary
Adds small quality-of-life improvements to the GUI file/folder menu:
- Removes rarely used actions
- Adds "Open folder" and "Link / share" actions
- Improves dialog title / properties layout

## Motivation
The file menu is the main interaction surface in HFS. These small changes make the menu faster to use and reduce visual noise.

## User-facing behavior
- Folders gain an **Open folder** action.
- Files/folders gain a **Link / share** action that copies a direct link (download for files, zip for folders).
- Menu hides less-used actions like Comment and Get list.
- Dialog title shows the entry name.

## Implementation
Frontend-only plugin that listens to the existing `hfs.fileMenu` event and mutates the menu model.

## Test plan
- Open a folder menu and verify Open folder + Link/share exist.
- Open a file menu and verify Link/share copies `?dl` link.
- Verify removed actions are gone.
