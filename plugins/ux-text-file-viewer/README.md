## Summary
Improves UX for plain-text files by adding a clear "Open" action and rendering text files in the Show dialog.

## Motivation
Many shares include `.txt`, `.log`, `.ini`, `.json`, etc. Treating them like other binary downloads is less convenient than a built-in viewer.

## User-facing behavior
- Text-like files gain an explicit **Open** menu action.
- In the Show dialog, text files are displayed in an iframe for easy viewing/copying.

## Implementation
Frontend-only plugin.

## Test plan
- Open a `.txt` file menu → Open action exists.
- Click Open → Show dialog displays the content.
