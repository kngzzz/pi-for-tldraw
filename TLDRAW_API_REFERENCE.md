# tldraw SDK API Reference for Pi Agent Sidebar

> **Version:** v4.4.0 (latest as of Feb 2026)
> **Package:** `tldraw` (main), `@tldraw/editor`, `@tldraw/sync`, `@tldraw/tlschema`
> **Source:** https://github.com/tldraw/tldraw
> **Docs:** https://tldraw.dev
> **llms.txt:** https://tldraw.dev/llms.txt (available — lists all SDK feature pages)

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Accessing the Editor](#2-accessing-the-editor)
3. [Shape CRUD](#3-shape-crud)
4. [Shape Queries](#4-shape-queries)
5. [Built-in Shape Types](#5-built-in-shape-types)
6. [Selection](#6-selection)
7. [Canvas / Camera Operations](#7-canvas--camera-operations)
8. [Grouping](#8-grouping)
9. [Alignment, Distribution & Layout](#9-alignment-distribution--layout)
10. [Z-Order (Stacking)](#10-z-order-stacking)
11. [Export](#11-export)
12. [Page Management](#12-page-management)
13. [History (Undo/Redo)](#13-history-undoredo)
14. [Batching & Transactions](#14-batching--transactions)
15. [Assets](#15-assets)
16. [Bindings](#16-bindings)
17. [Store & Events](#17-store--events)
18. [Persistence & Snapshots](#18-persistence--snapshots)
19. [Collaboration](#19-collaboration)
20. [AI Integrations](#20-ai-integrations)
21. [Coordinate Conversion](#21-coordinate-conversion)
22. [Styles](#22-styles)
23. [Miscellaneous](#23-miscellaneous)
24. [Limitations & Notes](#24-limitations--notes)

---

## 1. Getting Started

```bash
npm install tldraw
```

```tsx
import { Tldraw } from 'tldraw'
import 'tldraw/tldraw.css'

export default function App() {
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Tldraw onMount={(editor) => {
        // editor is available here
      }} />
    </div>
  )
}
```

---

## 2. Accessing the Editor

The `Editor` class is the main programmatic interface. Two ways to access it:

### Via onMount callback
```tsx
<Tldraw onMount={(editor) => { /* use editor */ }} />
```

### Via useEditor hook (inside Tldraw component tree)
```tsx
import { useEditor } from 'tldraw'

function MyComponent() {
  const editor = useEditor()
  return null
}
```

The editor's state is **reactive** — methods like `getSelectedShapeIds()` return values that auto-update. Use `track()` wrapper or `useValue()` hook in React components.

```tsx
import { track, useEditor } from 'tldraw'

export const ShapeCount = track(() => {
  const editor = useEditor()
  return <div>{editor.getCurrentPageShapes().length}</div>
})
```

---

## 3. Shape CRUD

### createShape
```ts
editor.createShape<TShape extends TLShape>(
  shape: TLCreateShapePartial<TShape>
): this
```
Create a single shape. Returns `this` for chaining.

```ts
editor.createShape({
  type: 'text',
  x: 200,
  y: 200,
  props: { richText: toRichText('Hello world!') },
})
```

### createShapes
```ts
editor.createShapes<TShape extends TLShape>(
  shapes: TLCreateShapePartial<TShape>[]
): this
```
Create multiple shapes at once.

```ts
editor.createShapes([
  { type: 'geo', x: 0, y: 0, props: { geo: 'rectangle', w: 100, h: 100 } },
  { type: 'text', x: 200, y: 0, props: { richText: toRichText('Label') } },
])
```

### updateShape
```ts
editor.updateShape(partial: TLShapePartial): this
```
Update a single shape with a partial.

```ts
editor.updateShape({ id: shape.id, type: 'geo', x: 300, props: { color: 'red' } })
```

### updateShapes
```ts
editor.updateShapes(partials: TLShapePartial[]): this
```
Update multiple shapes at once.

### deleteShape
```ts
editor.deleteShape(id: TLShapeId): this
```

### deleteShapes
```ts
editor.deleteShapes(ids: TLShapeId[]): this
```

### duplicateShapes
```ts
editor.duplicateShapes(
  shapes: TLShape[] | TLShapeId[],
  offset?: VecLike
): this
```

```ts
editor.duplicateShapes(editor.getSelectedShapeIds(), { x: 20, y: 20 })
```

### animateShape / animateShapes
```ts
editor.animateShape(
  partial: TLShapePartial,
  opts?: TLCameraMoveOptions
): this

editor.animateShapes(
  partials: TLShapePartial[],
  opts?: TLCameraMoveOptions
): this
```

```ts
editor.animateShape(
  { id: 'box1', type: 'geo', x: 500, y: 500 },
  { animation: { duration: 1000, ease: (t) => t * t } }
)
```

### resizeShape
```ts
editor.resizeShape(shape: TLShape | TLShapeId, ...): this
```

### rotateShapesBy
```ts
editor.rotateShapesBy(
  shapes: TLShape[] | TLShapeId[],
  delta: number
): this
```

### nudgeShapes
```ts
editor.nudgeShapes(shapes: TLShape[] | TLShapeId[], ...): this
```

### reparentShapes
```ts
editor.reparentShapes(shapes: TLShape[] | TLShapeId[], parentId: TLParentId): this
```

### moveShapesToPage
```ts
editor.moveShapesToPage(shapes: TLShape[] | TLShapeId[], pageId: TLPageId): this
```

### canCreateShape / canCreateShapes
```ts
editor.canCreateShape(shape): boolean
editor.canCreateShapes(shapes): boolean
```

---

## 4. Shape Queries

### getShape
```ts
editor.getShape<T extends TLShape>(shape: TLParentId | TLShape): T | undefined
```

### getCurrentPageShapes
```ts
editor.getCurrentPageShapes(): TLShape[]
```
All shapes on the current page.

### getCurrentPageShapeIds
```ts
editor.getCurrentPageShapeIds(): Set<TLShapeId>
```

### getCurrentPageShapesSorted
```ts
editor.getCurrentPageShapesSorted(): TLShape[]
```
Sorted in z-index order.

### getCurrentPageShapesInReadingOrder
```ts
editor.getCurrentPageShapesInReadingOrder(): TLShape[]
```
Left-to-right, top-to-bottom reading order.

### getCurrentPageRenderingShapesSorted
```ts
editor.getCurrentPageRenderingShapesSorted(): TLShape[]
```

### getShapeAtPoint
```ts
editor.getShapeAtPoint(
  point: VecLike,
  opts?: { hitInside?: boolean; margin?: number; hitFrameInside?: boolean; filter?: fn }
): TLShape | undefined
```

### getShapesAtPoint
```ts
editor.getShapesAtPoint(
  point: VecLike,
  opts?: { hitInside?: boolean; margin?: number }
): TLShape[]
```
Returns shapes sorted top-most first.

### getShapeIdsInsideBounds
```ts
editor.getShapeIdsInsideBounds(bounds: Box): Set<TLShapeId>
```
**Note:** Results are unordered. Combine with sorted shapes for z-order.

### getShapePageBounds
```ts
editor.getShapePageBounds(shape: TLShape | TLShapeId): Box | undefined
```

### getShapeMaskedPageBounds
```ts
editor.getShapeMaskedPageBounds(shape: TLShape | TLShapeId): Box | undefined
```
Bounds incorporating parent masks (e.g., frame clipping).

### getShapesPageBounds
```ts
editor.getShapesPageBounds(shapeIds: TLShapeId[]): Box | null
```
Common bounds of multiple shapes.

### getShapeGeometry
```ts
editor.getShapeGeometry<T extends Geometry2d>(
  shape: TLShape | TLShapeId,
  opts?: TLGeometryOpts
): T
```

### getShapeHandles
```ts
editor.getShapeHandles<T extends TLShape>(shape: T | T['id']): TLHandle[] | undefined
```

### getShapeParent
```ts
editor.getShapeParent(shape?: TLShape | TLShapeId): TLShape | undefined
```

### getShapeAncestors
```ts
editor.getShapeAncestors(shape: TLShape | TLShapeId): TLShape[]
```

### getShapeAndDescendantIds
```ts
editor.getShapeAndDescendantIds(ids: TLShapeId[]): Set<TLShapeId>
```

### getSortedChildIdsForParent
```ts
editor.getSortedChildIdsForParent(parent: TLPage | TLParentId | TLShape): TLShapeId[]
```

### findShapeAncestor
```ts
editor.findShapeAncestor(
  shape: TLShape | TLShapeId,
  predicate: (parent: TLShape) => boolean
): TLShape | undefined
```

### findCommonAncestor
```ts
editor.findCommonAncestor(
  shapes: TLShape[] | TLShapeId[],
  predicate?: (shape: TLShape) => boolean
): TLShapeId | undefined
```

### isShapeOfType
```ts
editor.isShapeOfType<T>(shape, type): shape is T
```

### isPointInShape
```ts
editor.isPointInShape(shape, point): boolean
```

### isShapeInPage / isShapeHidden / isShapeOrAncestorLocked
```ts
editor.isShapeInPage(shape): boolean
editor.isShapeHidden(shape): boolean
editor.isShapeOrAncestorLocked(shape): boolean
```

### visitDescendants
```ts
editor.visitDescendants(parentId, visitor): void
```

---

## 5. Built-in Shape Types

tldraw includes **13 default shape types** in 5 categories:

### Text Shapes

#### `text`
```ts
editor.createShape({
  type: 'text',
  x: 100, y: 100,
  props: {
    richText: toRichText('Hello world'),  // REQUIRED — use toRichText()
    color: 'black',        // TLDefaultColorStyle
    size: 'm',             // 's' | 'm' | 'l' | 'xl'
    font: 'draw',          // 'draw' | 'sans' | 'serif' | 'mono'
    textAlign: 'start',    // 'start' | 'middle' | 'end'
    autoSize: true,        // auto-resize to fit content
    w: 200,                // width when autoSize is false
    scale: 1,
  },
})
```

#### `note` (Sticky Note)
```ts
editor.createShape({
  type: 'note',
  x: 100, y: 100,
  props: {
    richText: toRichText('Remember this'),
    color: 'yellow',
    labelColor: 'black',
    size: 'm',
    font: 'draw',
    align: 'middle',
    verticalAlign: 'middle',
  },
})
```

### Drawing Shapes

#### `geo` (Geometric Primitives)
20 geometric forms: rectangle, ellipse, triangle, diamond, pentagon, hexagon, octagon, star, rhombus, rhombus-2, oval, trapezoid, arrow-right, arrow-left, arrow-up, arrow-down, x-box, check-box, cloud, heart.

```ts
editor.createShape({
  type: 'geo',
  x: 0, y: 0,
  props: {
    geo: 'rectangle',     // geometric form
    w: 200,
    h: 150,
    richText: toRichText('Label'),
    color: 'blue',
    labelColor: 'black',
    fill: 'solid',        // 'none' | 'semi' | 'solid' | 'pattern'
    dash: 'draw',         // 'draw' | 'dashed' | 'dotted' | 'solid'
    size: 'm',
    font: 'draw',
    align: 'middle',
    verticalAlign: 'middle',
    growY: 0,
    url: '',
    scale: 1,
  },
})
```

#### `draw` (Freehand Strokes)
```ts
// Props: color, fill, dash, size, segments (TLDrawShapeSegment[]),
// isComplete, isClosed, isPen
```
Segments use delta-encoded base64 format. Typically created via the draw tool.

#### `line` (Multi-point Line)
```ts
editor.createShape({
  type: 'line',
  x: 100, y: 100,
  props: {
    color: 'black',
    dash: 'solid',
    size: 'm',
    spline: 'line',     // 'line' | 'cubic'
    points: {
      a1: { id: 'a1', index: 'a1', x: 0, y: 0 },
      a2: { id: 'a2', index: 'a2', x: 100, y: 50 },
    },
    scale: 1,
  },
})
```

#### `highlight`
Semi-transparent marker strokes. Same segment format as `draw`.

### Media Shapes

#### `image`
```ts
editor.createShape({
  type: 'image',
  x: 100, y: 100,
  props: {
    w: 400, h: 300,
    assetId: 'asset:abc123' as TLAssetId,
    url: '',
    crop: null,           // TLShapeCrop | null
    flipX: false,
    flipY: false,
    playing: true,        // for animated GIFs
    altText: '',
  },
})
```

#### `video`
```ts
editor.createShape({
  type: 'video',
  x: 100, y: 100,
  props: {
    w: 640, h: 480,
    assetId: 'asset:video123' as TLAssetId,
    url: '',
    time: 0,              // playback position (seconds)
    playing: false,
    autoplay: true,
    altText: '',
  },
})
```

#### `bookmark`
```ts
editor.createShape({
  type: 'bookmark',
  x: 100, y: 100,
  props: {
    url: 'https://example.com',
    assetId: 'asset:bm' as TLAssetId,
    w: 300, h: 320,       // fixed dimensions
  },
})
```

#### `embed` (iframes)
```ts
editor.createShape({
  type: 'embed',
  x: 100, y: 100,
  props: {
    url: 'https://www.youtube.com/watch?v=...',
    w: 560, h: 315,
  },
})
```
Supports YouTube, Figma, CodeSandbox, and more.

### Structural Shapes

#### `frame`
```ts
editor.createShape({
  type: 'frame',
  x: 100, y: 100,
  props: {
    w: 800, h: 600,
    name: 'Header Section',
    color: 'blue',
  },
})
```
Children are clipped to frame bounds and move with the frame.

Configuration options:
- `showColors` (default false) — colored borders
- `resizeChildren` (default false) — scale children on resize

#### `group`
No visual representation. Created via `editor.groupShapes()`. Auto-deletes when last child is removed.

### Connectors

#### `arrow`
Arrows bind to other shapes and auto-update when connected shapes move.
- **Routing modes:** `arc` (curved), `elbow` (right-angle)
- Supports text labels, multiple arrowhead styles
- Created with arrow tool or programmatically

---

## 6. Selection

### getSelectedShapeIds
```ts
editor.getSelectedShapeIds(): TLShapeId[]
```

### getSelectedShapes
```ts
editor.getSelectedShapes(): TLShape[]
```

### getOnlySelectedShape
```ts
editor.getOnlySelectedShape(): null | TLShape
```

### getSelectionPageBounds
```ts
editor.getSelectionPageBounds(): Box | null
```

### getSelectionRotation
```ts
editor.getSelectionRotation(): number
```

### select
```ts
editor.select(...shapes: TLShape[] | TLShapeId[]): this
```

### selectAll
```ts
editor.selectAll(): this
```

### selectNone
```ts
editor.selectNone(): this
```

### deselect
```ts
editor.deselect(...shapes: TLShape[] | TLShapeId[]): this
```

### setSelectedShapes
```ts
editor.setSelectedShapes(shapes: TLShape[] | TLShapeId[]): this
```

### getSelectedShapeAtPoint
```ts
editor.getSelectedShapeAtPoint(point: VecLike): TLShape | undefined
```

---

## 7. Canvas / Camera Operations

### getCamera
```ts
editor.getCamera(): TLCamera  // { x, y, z } where z is zoom
```

### setCamera
```ts
editor.setCamera(point: VecLike, opts?: TLCameraMoveOptions): this
```

### getZoomLevel
```ts
editor.getZoomLevel(): number
```

### zoomIn
```ts
editor.zoomIn(point?: VecLike, opts?: TLCameraMoveOptions): this
```

### zoomOut
```ts
editor.zoomOut(point?: VecLike, opts?: TLCameraMoveOptions): this
```

### zoomToFit
```ts
editor.zoomToFit(opts?: TLCameraMoveOptions): this
```
Zoom/pan to show all shapes on the page.

### zoomToSelection
```ts
editor.zoomToSelection(opts?: TLCameraMoveOptions): this
```

```ts
editor.zoomToSelection({ animation: { duration: 500 } })
```

### zoomToBounds
```ts
editor.zoomToBounds(bounds: Box, opts?: TLCameraMoveOptions): this
```

### resetZoom
```ts
editor.resetZoom(point?: VecLike, opts?: TLCameraMoveOptions): this
```

### centerOnPoint
```ts
editor.centerOnPoint(point: VecLike, opts?: TLCameraMoveOptions): this
```

### slideCamera
```ts
editor.slideCamera(opts: ...): this
```

### stopCameraAnimation
```ts
editor.stopCameraAnimation(): this
```

### getViewportPageBounds
```ts
editor.getViewportPageBounds(): Box
```
The visible area in page coordinates.

### getViewportScreenBounds
```ts
editor.getViewportScreenBounds(): Box
```

### getViewportScreenCenter
```ts
editor.getViewportScreenCenter(): Vec
```

### getCameraState
```ts
editor.getCameraState(): 'idle' | 'moving'
```

### getCameraOptions / setCameraOptions
```ts
editor.getCameraOptions(): TLCameraOptions
editor.setCameraOptions(opts: Partial<TLCameraOptions>): this
```

---

## 8. Grouping

### groupShapes
```ts
editor.groupShapes(shapes: TLShape[] | TLShapeId[]): this
```

```ts
editor.groupShapes(editor.getSelectedShapeIds())
```

### ungroupShapes
```ts
editor.ungroupShapes(shapes: TLShape[] | TLShapeId[]): this
```

```ts
editor.ungroupShapes([groupId])
```

### Access group children
```ts
const childIds = editor.getSortedChildIdsForParent(groupId)
```

---

## 9. Alignment, Distribution & Layout

### alignShapes
```ts
editor.alignShapes(
  shapes: TLShape[] | TLShapeId[],
  operation: 'left' | 'center-horizontal' | 'right' | 'top' | 'center-vertical' | 'bottom'
): this
```

```ts
editor.alignShapes(editor.getSelectedShapeIds(), 'left')
```

### distributeShapes
```ts
editor.distributeShapes(
  shapes: TLShape[] | TLShapeId[],
  operation: 'horizontal' | 'vertical'
): this
```

### stackShapes
```ts
editor.stackShapes(
  shapes: TLShape[] | TLShapeId[],
  operation: 'horizontal' | 'vertical',
  gap?: number
): this
```

### stretchShapes
```ts
editor.stretchShapes(
  shapes: TLShape[] | TLShapeId[],
  operation: 'horizontal' | 'vertical'
): this
```

### packShapes
```ts
editor.packShapes(shapes: TLShape[] | TLShapeId[], gap?: number): this
```
Packs shapes as tightly as possible.

### flipShapes
```ts
editor.flipShapes(
  shapes: TLShape[] | TLShapeId[],
  operation: 'horizontal' | 'vertical'
): this
```

---

## 10. Z-Order (Stacking)

### bringToFront
```ts
editor.bringToFront(shapes: TLShape[] | TLShapeId[]): this
```

### bringForward
```ts
editor.bringForward(
  shapes: TLShape[] | TLShapeId[],
  opts?: { considerAllShapes?: boolean }
): this
```

### sendToBack
```ts
editor.sendToBack(shapes: TLShape[] | TLShapeId[]): this
```

### sendBackward
```ts
editor.sendBackward(shapes: TLShape[] | TLShapeId[]): this
```

---

## 11. Export

### getSvgString
```ts
editor.getSvgString(
  shapes: TLShape[] | TLShapeId[],
  opts?: TLSvgExportOptions
): Promise<{ svg: string; width: number; height: number } | undefined>
```

### getSvgElement
```ts
editor.getSvgElement(
  shapes: TLShape[] | TLShapeId[],
  opts?: TLSvgExportOptions
): Promise<{ svg: SVGSVGElement; width: number; height: number } | undefined>
```

### toImage
```ts
editor.toImage(
  shapes: TLShape[] | TLShapeId[],
  opts: { format: 'png' | 'jpeg' | 'webp' | 'svg'; ... }
): Promise<{ blob: Blob }>
```

### toImageDataUrl
```ts
editor.toImageDataUrl(
  shapes: TLShape[] | TLShapeId[],
  opts: { ... }
): Promise<string>
```

### getSnapshot
```ts
editor.getSnapshot(): TLEditorSnapshot
```

### getContentFromCurrentPage
```ts
editor.getContentFromCurrentPage(
  shapes: TLShape[] | TLShapeId[]
): TLContent | undefined
```

### putContentOntoCurrentPage
```ts
editor.putContentOntoCurrentPage(content: TLContent, opts?: ...): this
```

**Example: Export current page as PNG for AI analysis**
```ts
const svg = await editor.getSvgString(editor.getCurrentPageShapes())
const { blob } = await editor.toImage(editor.getCurrentPageShapes(), { format: 'png' })
```

---

## 12. Page Management

### getPages
```ts
editor.getPages(): TLPage[]
```

### getCurrentPage
```ts
editor.getCurrentPage(): TLPage
```

### getCurrentPageId
```ts
editor.getCurrentPageId(): TLPageId
```

### getPage
```ts
editor.getPage(page: TLPage | TLPageId): TLPage | undefined
```

### createPage
```ts
editor.createPage(page: Partial<TLPage>): this
```

```ts
editor.createPage({ name: 'Page 2' })
```

### deletePage
```ts
editor.deletePage(page: TLPage | TLPageId): this
```

### renamePage
```ts
editor.renamePage(page: TLPage | TLPageId, name: string): this
```

### duplicatePage
```ts
editor.duplicatePage(page: TLPage | TLPageId, createId?: TLPageId): this
```

### setCurrentPage
```ts
editor.setCurrentPage(page: TLPage | TLPageId): this
```

### updatePage
```ts
editor.updatePage(page: Partial<TLPage> & { id: TLPageId }): this
```

### getPageShapeIds
```ts
editor.getPageShapeIds(page: TLPage | TLPageId): Set<TLShapeId>
```

---

## 13. History (Undo/Redo)

### undo
```ts
editor.undo(): this
```

### redo
```ts
editor.redo(): this
```

### canUndo / canRedo
```ts
editor.canUndo(): boolean
editor.canRedo(): boolean
```

### markHistoryStoppingPoint
```ts
editor.markHistoryStoppingPoint(): string  // returns mark id
```
Create a history mark that undo will stop at.

### bail
```ts
editor.bail(): this
```
Undo to the closest mark, **discarding** changes (can't redo).

### bailToMark
```ts
editor.bailToMark(id: string): this
```

### clearHistory
```ts
editor.clearHistory(): this
```

### squashToMark
```ts
editor.squashToMark(markId: string): this
```

**Example: Transactional operation with rollback**
```ts
const mark = editor.markHistoryStoppingPoint()
try {
  editor.createShapes([...])
  editor.alignShapes([...], 'left')
} catch {
  editor.bailToMark(mark)
}
```

---

## 14. Batching & Transactions

### run
```ts
editor.run(
  fn: () => void,
  opts?: { history?: 'ignore' | 'record'; ignoreShapeLock?: boolean }
): this
```
Batch multiple changes into a single transaction.

```ts
// Normal batch
editor.run(() => {
  editor.createShapes(myShapes)
  editor.sendToBack(myShapes)
  editor.selectNone()
})

// Without affecting undo/redo history
editor.run(() => {
  editor.createShapes(myShapes)
}, { history: 'ignore' })

// Modify locked shapes
editor.run(() => {
  editor.updateShapes(lockedShapes)
}, { ignoreShapeLock: true })
```

---

## 15. Assets

Assets store shared resources (images, videos, bookmarks). Shapes reference assets by ID.

### createAssets
```ts
editor.createAssets(assets: TLAsset[]): this
```

### getAsset
```ts
editor.getAsset<T extends TLAsset>(asset: T | T['id']): T | undefined
```

### getAssets
```ts
editor.getAssets(): (TLBookmarkAsset | TLImageAsset | TLVideoAsset)[]
```

### updateAssets
```ts
editor.updateAssets(assets: TLAsset[]): this
```

### deleteAssets
```ts
editor.deleteAssets(assets: TLAsset[] | TLAssetId[]): this
```

### uploadAsset
```ts
editor.uploadAsset(asset: TLAsset, file: File): Promise<string>
```

### getAssetForExternalContent
```ts
editor.getAssetForExternalContent(info: TLExternalAsset): Promise<TLAsset | undefined>
```

**Example: Create image with asset**
```ts
import { AssetRecordType } from 'tldraw'

const asset = AssetRecordType.create({
  id: AssetRecordType.createId(),
  type: 'image',
  props: {
    src: imageUrl,
    w: 512, h: 512,
    mimeType: 'image/png',
    name: 'generated.png',
    isAnimated: false,
  },
})

editor.createAssets([asset])
editor.createShape({
  type: 'image',
  x: 100, y: 100,
  props: { assetId: asset.id, w: 512, h: 512 },
})
```

### Asset storage
- **Default (in-memory):** `inlineBase64AssetStore` — converts to data URLs
- **With persistenceKey:** Stored in IndexedDB
- **With sync server:** Implement `TLAssetStore` for S3/cloud upload

---

## 16. Bindings

Bindings represent relationships between shapes (e.g., arrows connected to shapes).

### createBinding / createBindings
```ts
editor.createBinding<B extends TLBinding>(partial: TLBindingCreate<B>): this
editor.createBindings<B extends TLBinding>(partials: TLBindingCreate<B>[]): this
```
Must provide: `type`, `fromId`, `toId`.

### getBinding
```ts
editor.getBinding(id: TLBindingId): TLBinding | undefined
```

### getBindingsFromShape
```ts
editor.getBindingsFromShape<K>(shape, type: K): TLBinding[]
```

### getBindingsToShape
```ts
editor.getBindingsToShape<K>(shape, type: K): TLBinding[]
```

### getBindingsInvolvingShape
```ts
editor.getBindingsInvolvingShape<K>(shape, type: K): TLBinding[]
```

### deleteBinding / deleteBindings
```ts
editor.deleteBinding(binding: TLBinding | TLBindingId): this
editor.deleteBindings(bindings, opts?: { isolateShapes?: boolean }): this
```

### updateBinding / updateBindings
```ts
editor.updateBinding(partial): this
editor.updateBindings(partials): this
```

---

## 17. Store & Events

The `editor.store` is a reactive database holding all records.

### Store listeners (Side Effects)
```ts
// editor.sideEffects is a StoreSideEffects manager
editor.sideEffects.registerBeforeCreateHandler('shape', (shape) => {
  // modify shape before creation
  return shape
})

editor.sideEffects.registerAfterCreateHandler('shape', (shape) => {
  // react to shape creation
})

editor.sideEffects.registerBeforeDeleteHandler('shape', (shape) => {
  // can prevent deletion by returning false
})

editor.sideEffects.registerAfterDeleteHandler('shape', (shape) => {
  // react to deletion
})

editor.sideEffects.registerBeforeChangeHandler('shape', (prev, next) => {
  // modify the update
  return next
})

editor.sideEffects.registerAfterChangeHandler('shape', (prev, next) => {
  // react to changes
})
```

### Store.listen
```ts
editor.store.listen((entry) => {
  // entry.changes contains all changed records
  // entry.changes.added, entry.changes.updated, entry.changes.removed
}, { source: 'user' | 'remote', scope: 'document' | 'session' | 'all' })
```

### Editor events (EventEmitter)
The Editor extends `EventEmitter<TLEventMap>`. Listen for events:
```ts
editor.on('event', (info) => { ... })
editor.off('event', handler)
```

### Reactive getters
All `get*` methods are reactive signals. Use with `track()` or `useValue()`:
```ts
import { useValue } from 'tldraw'

function MyComponent() {
  const editor = useEditor()
  const shapes = useValue('shapes', () => editor.getCurrentPageShapes(), [editor])
  return <div>{shapes.length} shapes</div>
}
```

---

## 18. Persistence & Snapshots

### Local persistence
```tsx
<Tldraw persistenceKey="my-document" />
```
Auto-saves to IndexedDB, syncs across browser tabs.

### Manual snapshots
```ts
import { getSnapshot, loadSnapshot } from 'tldraw'

// Save
const { document, session } = getSnapshot(editor.store)
await saveToDatabase(document)

// Load
const document = await loadFromDatabase()
loadSnapshot(editor.store, { document })
```

- `document` — shapes, pages, bindings (save to server)
- `session` — camera, selection, UI state (keep per-user/local)

### loadSnapshot (Editor method)
```ts
editor.loadSnapshot(snapshot: TLEditorSnapshot): this
```

### Create standalone store
```ts
import { createTLStore, loadSnapshot } from 'tldraw'

const store = createTLStore()
loadSnapshot(store, JSON.parse(savedData))
// Then: <Tldraw store={store} />
```

---

## 19. Collaboration

### Quick start with demo sync
```tsx
import { useSyncDemo } from '@tldraw/sync'

function App() {
  const store = useSyncDemo({ roomId: 'my-room-id' })
  return <Tldraw store={store} />
}
```
Features: live cursors, user names, viewport following, cursor chat.
**Note:** Demo server data lasts 24h only, rooms are public.

### Presence APIs
```ts
editor.getCollaborators(): TLInstancePresence[]
editor.getCollaboratorsOnCurrentPage(): TLInstancePresence[]
```

### User following
```ts
editor.startFollowingUser(userId: string): this
editor.stopFollowingUser(): this
```

### Third-party backends
tldraw works with any real-time backend. Notable integration: **Liveblocks** has an official tldraw integration.

---

## 20. AI Integrations

tldraw has **first-party AI support** with three patterns:

### Pattern 1: Canvas as Output
Display AI-generated content (images, HTML, embeds) as shapes on the canvas.

### Pattern 2: Visual Workflows
Node-based visual programming with shapes and bindings. See the **Workflow starter kit**.

### Pattern 3: AI Agents
Full canvas control — the agent reads, interprets, and generates shapes.

### Official Starter Kits

| Kit | Description |
|-----|-------------|
| **Agent** | Full agent system with visual context + canvas manipulation |
| **Chat** | Canvas for sketching as context for LLM chat |
| **Branching Chat** | Visual conversation trees with AI responses |
| **Workflow** | Node-based visual programming with AI nodes |

```bash
npm create tldraw@latest -- --template agent
```

### Agent API (from Agent starter kit)
```ts
const agent = useTldrawAgent(editor)

// Simple prompt
agent.prompt('Draw a flowchart showing user authentication')

// With bounds context
agent.prompt({
  message: 'Add labels to these shapes',
  bounds: { x: 0, y: 0, w: 500, h: 400 },
})

agent.cancel()  // Cancel current task
agent.reset()   // Reset chat and memory
```

### How agents see the canvas
Dual approach: **screenshots** (visual) + **structured shape data** (precise):
```ts
// Screenshot
const { blob } = await editor.toImage(editor.getCurrentPageShapes(), { format: 'png' })

// Structured data
const shapes = editor.getCurrentPageShapes()
const textContent = shapes
  .filter(s => ['text', 'note', 'geo'].includes(s.type))
  .map(s => ({
    id: s.id,
    type: s.type,
    text: s.props.text,
    bounds: editor.getShapePageBounds(s),
  }))
```

### Agent customization
- **PromptPartUtil** classes — control what the agent can see
- **AgentActionUtil** classes — control what the agent can do
- Actions use Zod schemas for validation
- Built-in sanitization handles common LLM mistakes (invalid IDs, duplicate IDs, coordinate normalization)

### Existing AI Projects
- **Make Real** — sketch UI → generate working code
- **drawfast** — prompt + sketch → real-time AI image generation (with Fal.ai)
- **lens** — collaborative canvas with live sketch→image AI

---

## 21. Coordinate Conversion

### screenToPage
```ts
editor.screenToPage(point: VecLike): Vec
```

### pageToScreen
```ts
editor.pageToScreen(point: VecLike): Vec
```

### pageToViewport
```ts
editor.pageToViewport(point: VecLike): Vec
```

### getPointInShapeSpace
```ts
editor.getPointInShapeSpace(shape: TLShape | TLShapeId, point: VecLike): Vec
```

### getPointInParentSpace
```ts
editor.getPointInParentSpace(shape: TLShape | TLShapeId, point: VecLike): Vec
```

### getShapePageTransform / getShapeLocalTransform
```ts
editor.getShapePageTransform(shape): Mat
editor.getShapeLocalTransform(shape): Mat
```

---

## 22. Styles

### getSharedStyles
```ts
editor.getSharedStyles(): ReadonlySharedStyleMap
```

### setStyleForSelectedShapes
```ts
editor.setStyleForSelectedShapes(style: StyleProp<T>, value: T): this
```

### setStyleForNextShapes
```ts
editor.setStyleForNextShapes(style: StyleProp<T>, value: T): this
```

### getStyleForNextShape
```ts
editor.getStyleForNextShape<T>(style: StyleProp<T>): T
```

### setOpacityForSelectedShapes
```ts
editor.setOpacityForSelectedShapes(opacity: number): this
```

### setOpacityForNextShapes
```ts
editor.setOpacityForNextShapes(opacity: number): this
```

### getSharedOpacity
```ts
editor.getSharedOpacity(): SharedStyle<number>
```

**Common Style Props:** `DefaultColorStyle`, `DefaultFillStyle`, `DefaultDashStyle`, `DefaultSizeStyle`, `DefaultFontStyle`

---

## 23. Miscellaneous

### Tool Management
```ts
editor.setCurrentTool(toolId: string): this  // 'select', 'draw', 'geo', 'arrow', etc.
editor.getCurrentToolId(): string
editor.getCurrentTool(): StateNode
```

### Instance State
```ts
editor.getInstanceState(): TLInstance
editor.updateInstanceState(partial): this
editor.getIsReadonly(): boolean
editor.getIsFocused(): boolean
```

### Focus
```ts
editor.focus(): this
editor.blur(): this
```

### Locking
```ts
editor.toggleLock(shapes: TLShape[] | TLShapeId[]): this
```

### Deep Links
```ts
const url = editor.createDeepLink({
  to: { type: 'selection', shapeIds: editor.getSelectedShapeIds() }
})
editor.navigateToDeepLink(opts)
```

### Document Settings
```ts
editor.getDocumentSettings(): TLDocument
editor.updateDocumentSettings(partial): this
```

---

## 24. Limitations & Notes

### Browser-Only Features
- **All rendering** requires a browser DOM (React component tree)
- **Image export** (`toImage`, `getSvgString`) requires browser canvas/SVG APIs
- **Asset handling** with `File` objects requires browser File API
- **No headless mode** — tldraw requires a DOM environment. For server-side, you'd need a headless browser (Puppeteer/Playwright)

### Important Patterns
- **All methods return `this`** for chaining (except getters)
- **Shape IDs** use `TLShapeId` type — create with `createShapeId()` or let tldraw auto-generate
- **Text content** uses `toRichText()` helper — don't set plain strings as text props
- **Reactive state** — wrap getter calls in `track()` or `useValue()` for React reactivity

### Performance Considerations
- Use `editor.run()` to batch multiple operations
- Use `{ history: 'ignore' }` for non-undoable bulk operations
- `getCurrentPageShapes()` is efficient for up to thousands of shapes
- Use `getShapeIdsInsideBounds()` for spatial queries instead of filtering all shapes

### Version Notes
- v4.x uses `richText` (TLRichText) instead of plain `text` string for text content
- v4.x uses `editor.run()` instead of the old `editor.batch()`
- `markHistoryStoppingPoint()` replaces the old `mark()` method

### Key Imports
```ts
import {
  Tldraw,
  Editor,
  useEditor,
  track,
  useValue,
  createShapeId,
  toRichText,
  AssetRecordType,
  getSnapshot,
  loadSnapshot,
  createTLStore,
  // Types
  TLShape,
  TLShapeId,
  TLShapePartial,
  TLPage,
  TLPageId,
  TLAsset,
  TLAssetId,
  TLBinding,
  TLBindingId,
  Box,
  Vec,
  VecLike,
} from 'tldraw'
```
