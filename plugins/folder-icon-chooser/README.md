## Summary
Adds an admin-only context-menu action to set a folder icon by creating `folder.ico`.

## Motivation
HFS already has a rich GUI file menu, and supports customizations and plugins. A frequent request is to pick an icon once (from an existing `.ico` or from a program `.exe`) and have the folder show that icon in directory listings.

## User-facing behavior
- Admins see additional actions in the file context menu:
  - **Use as folder icon** on `.ico` files (copies to `folder.ico` in the same directory)
  - **Use embedded icon as folder icon** on `.exe`/`.dll` (extracts icon resources → writes `folder.ico`)

## Implementation
Implemented as a plugin with:
- **Server middleware** endpoints:
  - `POST /~/api/set_folder_icon?src=/path/file.ico`
  - `POST /~/api/set_folder_icon_from_exe?src=/path/file.exe`
- **Frontend script** that adds the actions to the GUI context menu.

## Security / safety
- Server endpoints require a logged-in **admin** account.
- Paths are resolved within the VFS root and protected against traversal.

## Test plan
- Log in as admin.
- Right-click an `.ico` file → choose **Use as folder icon** → verify `folder.ico` appears next to it.
- Right-click an `.exe` with embedded icons → choose **Use embedded icon as folder icon** → verify `folder.ico` is created.
- Navigate to parent folder and verify the folder listing uses the custom icon when paired with a `folder.ico` listing feature.
