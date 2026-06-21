# MindBridge

MindBridge is a human-first graph editor for drawing readable node-and-edge diagrams and saving them as Mermaid-compatible `.mindbridge.mmd` documents.

**Draw for humans. Speak to AI.**

## Features

- SVG canvas with grid, pan, and zoom
- Node creation with rectangle, circle, diamond, and ellipse shapes
- Orthogonal edge drawing between nodes and junctions
- Node and edge property editing
- Colors, opacity, text size, bold, italic, arrows, dashed edges, and edge thickness
- Selection, marquee selection, copy, paste, delete, nudge, undo, and redo
- Save and open `.mindbridge.mmd` documents
- Mermaid `flowchart LR` generation with embedded MindBridge source data
- Web runtime and Tauri desktop runtime support

## Quick start

```bash
npm install
npm run dev
```

For the desktop app:

```bash
npm run desktop:dev
```

## Build

```bash
npm run build
```

For macOS desktop bundles:

```bash
npm run desktop:build:mac
```

## Test and lint

```bash
npm run lint
npm run test
```

## Documentation

- [Changelog](CHANGELOG.md)
- [Known issues](docs/known-issues.md)
- [MindBridge 1.1 release notes](docs/releases/1.1.0.md)
- [Contributing](.github/CONTRIBUTING.md)
- [Security policy](.github/SECURITY.md)

## License

MindBridge is licensed under the Apache License 2.0. See `LICENSE` for details.

## File format

MindBridge saves documents as `.mindbridge.mmd` files. The file contains visible Mermaid text followed by an embedded MindBridge source block in Mermaid comments.

The visible Mermaid section is intended for humans, documentation tools, and AI assistants. The embedded source section preserves the editable canvas model, including positions and visual properties.

MindBridge verifies the visible Mermaid content against the embedded source block when opening a file. If the visible Mermaid text was modified outside the application, the document is rejected to avoid loading mismatched source data.

## Project structure

```text
src/
  App.tsx
  main.tsx
  types.ts
  actions/
    fileActions.ts
  components/
    MindGraphCanvas.tsx
    PropertyDialog.tsx
  export/
    mermaid.ts
  file/
    mindbridgeMmdCodec.ts
  platform/
    fileService.ts
  store/
    mindGraphStore.ts
  utils/
    color.ts
    geometry.ts
    ids.ts
    keyboard.ts
    shape.ts
src-tauri/
  capabilities/
  icons/
  src/
    main.rs
    lib.rs
  tauri.conf.json
docs/
  known-issues.md
  releases/
```

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl/Cmd + N | New document |
| Ctrl/Cmd + O | Open document |
| Ctrl/Cmd + S | Save document |
| Ctrl/Cmd + Shift + S | Save As |
| Esc | Select mode / cancel current operation |
| N | Node mode |
| L | Line mode |
| G | Toggle grid |
| Ctrl/Cmd + C | Copy selected node |
| Ctrl/Cmd + V | Paste node |
| Arrow keys | Nudge selected node |
| Delete / Backspace | Delete selected item |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z / Ctrl + Y | Redo |
| Mouse wheel | Zoom canvas |
| Ctrl + drag / middle mouse drag | Pan canvas |

## Mermaid output

MindBridge generates Mermaid `flowchart LR` text with topology-aware nodes, edges, junctions, arrows, labels, and style definitions.

Example:

```mermaid
flowchart LR
  N1["Idea"]:::ns1
  N2["Result"]:::ns1
  N1 -->|"Line label"| N2
```
