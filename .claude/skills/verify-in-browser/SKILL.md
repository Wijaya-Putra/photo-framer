---
name: verify-in-browser
description: Launch Photo Framer and check a change in a real browser. Use for acceptance criteria or PR checklist items that tests cannot reach (the Preview, downloads, ZIP contents, Cancel, memory), and before you open a PR that touches app/ or lib/render-worker.ts.
---

# Verify in the browser

The canvas rendering, the Web Worker and the downloads run only in a browser, so Vitest cannot check them. Each criterion you check here ends as **pass**, **fail** or **not checkable**, with the evidence (a screenshot, a console line, a command output).

## Steps

1. Start the dev server in the background: `npm run dev`. It serves on http://localhost:3000. Wait for "Ready" in its output.
2. Load the Claude in Chrome tools (read the `claude-in-chrome` skill first) and open http://localhost:3000/frame in a new tab.
3. Add Photos with the `file_upload` tool on the `input[type=file]` of the drop zone (`components/photo-drop-zone.tsx`). See **Test Photos**. For a Batch, upload the same Photo several times; the copies also test the `-2`, `-3` names.
4. Check each criterion and record its result with the evidence.
5. Stop the dev server.

## Reference

### Test Photos

- `docs/images/sample.jpg` is a Framed Photo that the app made, so it has **no EXIF data**. Use it for the "no camera data" path, Rotation, Aspect Ratio and downloads.
- The repo has no Photo with EXIF data. For a Caption check, ask the user for the path of a camera JPEG.

### Checks

- **Preview:** take a screenshot of `<img alt="Preview of the Framed Photo">`.
- **Render errors:** read the console with the pattern `Error rendering`.
- **Downloads:** Chrome saves them to the user's Downloads folder.
  - List a ZIP: `tar -tf <file>.zip` (Windows `tar` reads ZIP files).
  - Check a JPEG for EXIF data; the output must be `no EXIF`:
    `node -e "const t=require('exifreader').load(require('fs').readFileSync(process.argv[1]));console.log(t.Make?.description ?? 'no EXIF')" <file>.jpg`
- **Memory:** the Chrome tools cannot read the heap. Mark "memory stays flat" as **not checkable** and leave it in the PR checklist for the user.
