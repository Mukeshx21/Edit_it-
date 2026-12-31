# Folio PDF editor

Use Node.js 22.12+ and npm. From this directory run

    npm install
    npm run dev

Open the local URL Vite prints. For reproducible installs use npm ci in place of npm install. To build and test run

    npm run build
    npm test
    npm run preview

The smoke test uses Playwright and an installed Microsoft Edge. It serves dist through Playwright request interception and writes preview.png. Deploy dist at the root of a static site over HTTP or HTTPS. No application server, remote font service or PDF upload endpoint is used.

## Files

    index.html              Browser entry
    package.json            Dependencies and scripts
    package-lock.json       Resolved dependency versions
    tsconfig.json           Strict TypeScript configuration
    vite.config.mjs         Tailwind and local PDF.js resources
    src/
      Shortcuts.tsx         Searchable keyboard reference and tool keys
      glass.ts              Procedural iridescent cover artwork
      studio.css            Dark and light editor themes
      main.tsx              Document state, history, sidebar, zoom and dialogs
      Sheet.tsx             Lazy PDF canvases, pointer mapping and selection
      Tools.tsx             Toolbar, property controls and signature pad
      pdf.ts                PDF loading, annotations, bounds and export
      images.ts             Image bytes, page coordinates and PDF embedding
      ImageOverlay.tsx      HTML image, drag, corner resize and delete
      ImageInsert.tsx       Position images on rotated pages
      InlineText.tsx        On-page typing and caret positioning
      wrap.ts               Original-size text flow and automatic page breaks
      text.ts              PDF text extraction, tap detection and style sampling
      sample.ts             Generated five-page starter document
      style.css             Theme and layout
    test.mjs                Edge smoke test
    public/pdfjs/           Generated at startup from pdfjs-dist
    dist/                   Generated production site

## Keyboard controls

Press ? or use the keyboard icon to search the shortcut list. Ctrl shortcuts use Command on macOS. Escape closes the guide. Letter keys are reserved for typing when a text field is focused.

| Action | Shortcut |
| --- | --- |
| Select, pan, text | V, H, T |
| Draw, highlight | D, M |
| Rectangle, circle, line | R, C, L |
| Insert picture, sign | I, S |
| Open, download, rename | Ctrl+O, Ctrl+S, F2 |
| Toggle theme or pages | B, P |
| New page, delete page | N, Shift+Delete |
| Rotate left or right | [ or ] |
| Navigate or reorder | PageUp / PageDown, hold Shift to reorder |
| Fit width, actual size, zoom | F, 0, + or - |
| Move selected object | Arrows, hold Shift for larger steps |
| Text formatting | Ctrl+B or Ctrl+I |
| Undo, redo | Ctrl+Z, Ctrl+Shift+Z |

## Using the editor

Open a PDF or drop it onto the window. Opening a file replaces the current session. Download first to keep edits. The pencil beside the name changes the output filename.

In Select or Text mode, tap existing text at the character you want to change. Type directly on the page. Enter, Done or clicking outside saves your change. Shift+Enter inserts a line break and Escape cancels. Tap again to revise it. Clear the field to hide the text. Scans without a text layer require OCR. Font and background matching are approximate. Longer replacements may overlap nearby content.

Click Text and then a blank area of the page. Pick a font in the toolbar for new or existing text. Times New Roman, Arial, Calibri, Cambria, Georgia, Verdana, Tahoma, Trebuchet MS and Courier New use local system fonts. Missing fonts fall back to a browser font. Double-click added text in Select mode to edit it. Drag to draw a shape or stroke. In Select mode click a spot on the PDF, then choose Insert image and pick a JPG or PNG. The blue dot marks the upper-left anchor. Near an edge, placement shifts inward to keep the image on the page. You can also pick an image first, then click the page. For inline placement, click within a line, move the caret to the desired position, and choose Insert image. The line aligns with the bottom of the image. Text after the caret continues at the right edge and wraps to the next line. The editor preserves text size, continues displaced rows onto following pages, and creates continuation pages when needed. Moving or deleting an image recalculates page breaks. Drag the image or resize it to adjust the flow. Deleting it restores the original layout. Images sit above signatures and other annotations.

The editor estimates paragraph boundaries from text positions. Continuation text is a visual rendering. Edit it on the source page before insertion. Horizontal rules, artwork and other non-text objects remain in fixed positions. Review the result for tables, columns, illustrations and nonuniform backgrounds. Scanned text and rotated text runs cannot reflow. Wrapped paragraphs are visual replacements, and the original source text remains embedded. Use Select to move it and drag the blue corner to resize. Escape returns to Select. Delete removes a selection. Ctrl/Cmd+Z undoes a change and Shift+Ctrl/Cmd+Z redoes it.

Click a thumbnail to navigate. Hover for rotation and deletion controls. Drag thumbnails to reorder. Click + beside Pages to add a blank sheet after the current page with matching dimensions. Deleting the only page replaces it with a blank sheet. Use Undo to restore it. The trash button while typing removes the text visually.

## Export details

Coordinates use unrotated PDF view units with the upper-left corner as origin. The viewer rotates both canvases together and inverts the rotation for input. Image uploads stay in memory as ArrayBuffers alongside their data URL previews. HTML overlays and export share the same page geometry. Drag any of the four corner handles to scale proportionally. The trash button deletes a selected image. Each image is embedded separately using embedJpg or embedPng and drawn above the annotation layer. Page index is resolved from page membership so reordering and undo preserve placement.

Export draws text, strokes, signatures and other marks on transparent PNG layers at up to three pixels per page unit, capped at 6000 pixels on the long side. pdf-lib places each layer at the visible PDF box origin, preserving the source page content and applying page rotation separately.

Added text is flattened and cannot be searched or edited after reopening. PDF text edits visually cover the original. The original remains searchable and can be copied from the exported PDF. A drawn signature is a graphic, not a cryptographic signature. Covering text is not secure redaction. Encrypted PDFs are unsupported. History is in memory only.




