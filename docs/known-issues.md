# Known Issues

## File format

1. **External Mermaid edits are rejected**: MindBridge verifies the visible Mermaid section against the embedded source block. If the visible Mermaid text is changed outside the application, the file will not be opened to avoid loading inconsistent source data.

2. **`.mindbridge.mmd` is the preferred extension**: MindBridge documents are Mermaid-compatible text files, but the recommended extension is `.mindbridge.mmd` so users can distinguish editable MindBridge documents from ordinary Mermaid files.

## Mermaid compatibility

3. **Mermaid layout is generated separately**: Canvas coordinates and orthogonal line paths are preserved in the embedded MindBridge source data, but Mermaid hosts compute their own visual layout.

4. **Ellipse export is approximate**: Mermaid does not provide the exact same ellipse model used by the canvas, so ellipse nodes are exported using the closest Mermaid-compatible shape.

5. **Host rendering differences**: Some Mermaid renderers may ignore or partially support edge font-size, font-weight, font-style, stroke width, or dashed edge styling.

## Canvas and interaction

6. **Connected edges are removed after node geometry changes**: Moving a node or changing its geometry can invalidate connection points, so affected edges are removed and should be redrawn.

7. **Large diagrams may render slowly**: The canvas is rendered as a single SVG scene. Very large documents can become slower to pan, zoom, or edit.

8. **Copy/paste currently focuses on nodes**: Node copy/paste is supported. Multi-object clipboard behavior is limited.
