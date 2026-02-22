# Pi for tldraw — Architecture

> AI agent sidebar that controls the tldraw infinite canvas.
> Inspired by [Pi for Excel](https://github.com/tmustier/pi-for-excel).

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    React App (Vite)                      │
│                                                         │
│  ┌──────────────┐    EditorContext     ┌──────────────┐ │
│  │              │   (shared ref)       │              │ │
│  │   Sidebar    │◄───────────────────►│   tldraw     │ │
│  │   Panel      │                      │   Canvas     │ │
│  │              │                      │              │ │
│  │  ┌────────┐  │                      │              │ │
│  │  │  Chat  │  │    tool calls        │              │ │
│  │  │   UI   │──┼──► ToolRunner ──────►│  Editor API  │ │
│  │  └────────┘  │    ◄── results ◄─────│              │ │
│  │              │                      │              │ │
│  └──────────────┘                      └──────────────┘ │
│         │                                               │
│         ▼                                               │
│  ┌──────────────┐                                       │
│  │  LLM Provider│  (Anthropic / OpenAI / Gemini)        │
│  │  (API key)   │  Direct from browser or via proxy     │
│  └──────────────┘                                       │
└─────────────────────────────────────────────────────────┘
```

### Communication Pattern: Shared Editor Reference

Unlike Pi for Excel (which uses the Office JS API bridge across iframe boundaries), Pi for tldraw runs as a **single React application**. The sidebar and canvas share the same React tree, so communication is direct:

1. **`<Tldraw>` renders the canvas** and exposes an `Editor` instance via its `onMount` callback.
2. **`EditorContext`** (React context) stores the editor ref, making it available to any component.
3. **Tools** receive the `Editor` instance and call tldraw APIs directly — no serialization, no postMessage, no bridge.
4. **The ToolRunner** orchestrates tool calls from the LLM, executes them against the editor, and returns structured results.

This is the simplest possible architecture. No iframe isolation needed because the sidebar and canvas are trusted first-party code.

---

## Tech Stack

| Layer | Choice | Why |
|-------|--------|-----|
| **Framework** | React 19 + TypeScript | tldraw is React-native; shared tree |
| **Build** | Vite 6 | Fast HMR, same as Pi for Excel |
| **Canvas** | `tldraw` (latest) | The whole point |
| **UI** | Tailwind CSS 4 | Utility-first, no component lib needed |
| **Icons** | Lucide React | Lightweight, tree-shakeable |
| **LLM Client** | Vercel AI SDK (`ai`) | Unified streaming for Anthropic/OpenAI/Gemini, tool calling built-in |
| **State** | Zustand | Lightweight store for sidebar state (chat history, settings) |
| **Markdown** | `react-markdown` + `remark-gfm` | Render LLM responses |
| **Export** | Canvas native (`toBlob`, `toSvg`) + tldraw export utils | PNG/SVG export |

### Runtime Requirements
- Node 20+
- Any modern browser
- API key for at least one LLM provider

---

## Tool Inventory

16 tools mapped to tldraw Editor API methods.

### Read Operations

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 1 | `get_canvas_overview` | Returns page list, shape counts by type, current page name, viewport bounds, zoom level | `editor.getCurrentPageShapes()`, `editor.getPages()`, `editor.getCurrentPage()`, `editor.getViewportScreenBounds()`, `editor.getZoomLevel()` | `includeShapeDetails?: boolean` |
| 2 | `read_shapes` | Read shape properties — position, size, text, color, type. Supports reading all, by IDs, or by selection | `editor.getCurrentPageShapes()`, `editor.getSelectedShapes()`, `editor.getShape(id)` | `target: 'all' \| 'selected' \| 'ids'`, `ids?: string[]`, `format?: 'summary' \| 'detailed'` |
| 3 | `search_canvas` | Find shapes by text content, type, color, or property match | `editor.getCurrentPageShapes()` + filter | `query?: string`, `type?: ShapeType`, `color?: string`, `props?: Record<string, any>` |

### Create Operations

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 4 | `create_shapes` | Create one or more shapes (geo, text, note, frame, line, draw). Supports batch creation | `editor.createShape()` / `editor.createShapes()` | `shapes: Array<{ type, x, y, props }>` |
| 5 | `create_arrows` | Create arrow connections between shapes or at absolute positions. Smart binding to shape edges | `editor.createShape({ type: 'arrow', ... })` with `start.boundShapeId` / `end.boundShapeId` | `arrows: Array<{ from: string \| {x,y}, to: string \| {x,y}, props? }>` |
| 6 | `create_from_template` | Generate common diagram patterns: flowchart, org chart, grid, mindmap, timeline | Composes `createShapes` + `create_arrows` | `template: string`, `data: Record<string, any>`, `origin?: {x, y}` |

### Update Operations

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 7 | `update_shapes` | Modify properties of existing shapes — position, size, text, color, font, fill, dash, opacity | `editor.updateShapes([{ id, type, props }])` | `updates: Array<{ id, props }>` |
| 8 | `style_shapes` | Apply visual styles to shapes: color, fill, dash, size, font, align, opacity. Works on IDs or selection | `editor.updateShapes()` targeting style props | `target: 'selected' \| 'ids'`, `ids?: string[]`, `style: StyleProps` |

### Delete Operations

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 9 | `delete_shapes` | Delete shapes by ID, by selection, or clear entire page | `editor.deleteShapes([ids])` | `target: 'selected' \| 'ids' \| 'all'`, `ids?: string[]` |

### Layout & Organization

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 10 | `align_distribute` | Align shapes (left/center/right/top/middle/bottom) or distribute evenly (horizontal/vertical) | `editor.alignShapes([ids], alignment)`, `editor.distributeShapes([ids], operation)` | `ids: string[]`, `action: 'align' \| 'distribute'`, `alignment: string` |
| 11 | `group_shapes` | Group or ungroup shapes | `editor.groupShapes([ids])`, `editor.ungroupShapes([ids])` | `action: 'group' \| 'ungroup'`, `ids: string[]` |
| 12 | `arrange_shapes` | Stack, pack, or auto-layout shapes in a grid/row/column pattern | `editor.updateShapes()` with computed positions | `ids: string[]`, `layout: 'grid' \| 'row' \| 'column' \| 'circle'`, `spacing?: number` |

### Navigation & View

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 13 | `navigate_canvas` | Zoom to fit, zoom to selection, zoom to specific shapes, pan to coordinates | `editor.zoomToFit()`, `editor.zoomToSelection()`, `editor.centerOnPoint()`, `editor.setCamera()` | `action: 'fit' \| 'selection' \| 'shapes' \| 'point'`, `ids?: string[]`, `point?: {x,y}`, `zoom?: number` |
| 14 | `select_shapes` | Set the selection to specific shapes, all shapes, or by query | `editor.select([ids])`, `editor.selectAll()`, `editor.selectNone()` | `target: 'all' \| 'none' \| 'ids' \| 'query'`, `ids?: string[]`, `query?: SearchQuery` |

### Export & Pages

| # | Tool | Description | tldraw API | Parameters |
|---|------|-------------|------------|------------|
| 15 | `export_canvas` | Export the canvas or selection as PNG, SVG, or JSON | `editor.getSvg()`, `getSvgAsImage()`, `editor.getContentFromCurrentPage()` | `format: 'png' \| 'svg' \| 'json'`, `target: 'all' \| 'selected' \| 'ids'`, `ids?: string[]` |
| 16 | `manage_pages` | Create, rename, delete, switch pages | `editor.createPage()`, `editor.renamePage()`, `editor.deletePage()`, `editor.setCurrentPage()` | `action: 'create' \| 'rename' \| 'delete' \| 'switch' \| 'list'`, `name?: string`, `pageId?: string` |

---

## Tool Schema (TypeScript Pattern)

Each tool follows a standard interface:

```typescript
// src/tools/types.ts
import { Editor } from 'tldraw';

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: JSONSchema;        // JSON Schema for LLM tool_use
  execute: (editor: Editor, params: Record<string, any>) => Promise<ToolResult>;
}

export interface ToolResult {
  success: boolean;
  data?: any;
  error?: string;
  /** Optional: shapes that were created/modified (for undo tracking) */
  affectedShapeIds?: string[];
}
```

The `parameters` field is a JSON Schema object that gets passed directly to the LLM's tool definition. The `execute` function receives the parsed parameters after the LLM calls the tool.

---

## File Tree

```
pi-for-tldraw/
├── ARCHITECTURE.md              # This file
├── README.md
├── package.json
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
├── tailwind.config.ts
├── postcss.config.js
├── index.html
├── .env.example                 # VITE_ANTHROPIC_API_KEY, etc.
├── .gitignore
│
├── public/
│   └── favicon.svg
│
└── src/
    ├── main.tsx                 # ReactDOM entry
    ├── App.tsx                  # Layout: sidebar + canvas
    ├── App.css                  # Global styles, tldraw overrides
    ├── vite-env.d.ts
    │
    ├── context/
    │   └── EditorContext.tsx     # React context holding Editor ref
    │
    ├── components/
    │   ├── Canvas.tsx            # <Tldraw> wrapper, sets editor ref
    │   ├── Sidebar.tsx           # Sidebar container (resizable)
    │   ├── Chat.tsx              # Chat message list
    │   ├── ChatInput.tsx         # Input bar with send button
    │   ├── MessageBubble.tsx     # Single message (user/assistant/tool)
    │   ├── ToolCallCard.tsx      # Expandable card showing tool execution
    │   ├── SettingsPanel.tsx     # API key config, model selection
    │   └── Header.tsx            # Sidebar header with settings toggle
    │
    ├── tools/
    │   ├── types.ts              # ToolDefinition, ToolResult interfaces
    │   ├── registry.ts           # Tool registry — imports & exports all tools
    │   ├── runner.ts             # ToolRunner — executes tool calls from LLM
    │   ├── get-canvas-overview.ts
    │   ├── read-shapes.ts
    │   ├── search-canvas.ts
    │   ├── create-shapes.ts
    │   ├── create-arrows.ts
    │   ├── create-from-template.ts
    │   ├── update-shapes.ts
    │   ├── style-shapes.ts
    │   ├── delete-shapes.ts
    │   ├── align-distribute.ts
    │   ├── group-shapes.ts
    │   ├── arrange-shapes.ts
    │   ├── navigate-canvas.ts
    │   ├── select-shapes.ts
    │   ├── export-canvas.ts
    │   └── manage-pages.ts
    │
    ├── llm/
    │   ├── provider.ts           # LLM provider config (Anthropic/OpenAI/Gemini)
    │   ├── system-prompt.ts      # System prompt with canvas context injection
    │   └── stream.ts             # Streaming chat + tool call loop
    │
    ├── store/
    │   └── chat-store.ts         # Zustand store: messages, sessions, settings
    │
    ├── hooks/
    │   ├── useEditorRef.ts       # Hook to get editor from context
    │   ├── useChat.ts            # Hook wrapping chat logic
    │   └── useAutoContext.ts     # Auto-inject canvas state into each turn
    │
    └── lib/
        ├── shapes.ts             # Shape helpers (type guards, serializers)
        ├── layout.ts             # Layout algorithms (grid, circle, tree)
        └── export.ts             # Export utilities (SVG→PNG, etc.)
```

---

## Key Architecture Decisions

### 1. Direct Editor Reference (not postMessage)

Pi for Excel communicates via the Office JS API because the sidebar and Excel are in separate execution contexts (iframe ↔ host). In our case, **everything is one React app**:

```tsx
// App.tsx
function App() {
  return (
    <EditorProvider>
      <div className="flex h-screen">
        <Sidebar className="w-[380px] border-r" />
        <Canvas className="flex-1" />
      </div>
    </EditorProvider>
  );
}
```

```tsx
// context/EditorContext.tsx
const EditorContext = createContext<Editor | null>(null);

export function EditorProvider({ children }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  return (
    <EditorContext.Provider value={{ editor, setEditor }}>
      {children}
    </EditorContext.Provider>
  );
}

export const useEditorRef = () => useContext(EditorContext);
```

```tsx
// components/Canvas.tsx
function Canvas() {
  const { setEditor } = useEditorRef();
  return <Tldraw onMount={(editor) => setEditor(editor)} />;
}
```

**Trade-off**: Tight coupling, but this is intentional. The sidebar exists only to control this specific canvas.

### 2. Auto-Context Injection

Before every LLM turn, automatically inject:
- Current page name and shape count
- Selected shapes (if any) with brief details
- Viewport bounds and zoom level

This mirrors Pi for Excel's auto-context (workbook blueprint + selection), adapted for canvas.

```typescript
// hooks/useAutoContext.ts
function buildAutoContext(editor: Editor): string {
  const page = editor.getCurrentPage();
  const shapes = editor.getCurrentPageShapes();
  const selected = editor.getSelectedShapes();
  const zoom = editor.getZoomLevel();
  
  return `[Canvas Context]
Page: "${page.name}" | ${shapes.length} shapes | Zoom: ${(zoom * 100).toFixed(0)}%
${selected.length > 0 
  ? `Selected: ${selected.map(s => `${s.type}(${s.id})`).join(', ')}`
  : 'No selection'}
Shape types: ${countByType(shapes)}`;
}
```

### 3. LLM Integration via Vercel AI SDK

```typescript
// llm/stream.ts
import { streamText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { toolDefinitions } from '../tools/registry';

async function* chat(messages, editor) {
  const result = streamText({
    model: anthropic('claude-sonnet-4-20250514'),
    system: buildSystemPrompt(editor),
    messages,
    tools: toolDefinitions,        // Auto-converted from our ToolDefinition format
    maxSteps: 10,                  // Allow multi-step tool use
    onStepFinish: ({ toolCalls }) => {
      // Execute tool calls against the editor
    },
  });
  
  for await (const chunk of result.textStream) {
    yield chunk;
  }
}
```

### 4. Undo Integration

All tool executions are wrapped in tldraw's history API so the user can Ctrl+Z any AI action:

```typescript
// tools/runner.ts
async function executeTool(editor: Editor, toolName: string, params: any): Promise<ToolResult> {
  const tool = registry.get(toolName);
  
  editor.mark(`ai-tool-${toolName}-${Date.now()}`);  // Create undo checkpoint
  
  try {
    return await tool.execute(editor, params);
  } catch (error) {
    editor.bail();  // Revert to checkpoint on error
    return { success: false, error: error.message };
  }
}
```

### 5. Template System (create_from_template)

The `create_from_template` tool is a high-level tool that composes lower-level operations. It enables the AI to produce complex diagrams in a single call:

```typescript
const templates = {
  flowchart: (data: { steps: string[], connections?: [number, number][] }) => { /* ... */ },
  orgChart:  (data: { root: string, children: OrgNode[] }) => { /* ... */ },
  grid:      (data: { rows: number, cols: number, cells: string[][] }) => { /* ... */ },
  mindmap:   (data: { center: string, branches: Branch[] }) => { /* ... */ },
  timeline:  (data: { events: { label: string, date?: string }[] }) => { /* ... */ },
  kanban:    (data: { columns: { title: string, cards: string[] }[] }) => { /* ... */ },
};
```

---

## System Prompt Design

```typescript
// llm/system-prompt.ts
export function buildSystemPrompt(editor: Editor): string {
  return `You are Pi, an AI assistant that controls a tldraw infinite canvas.
You have tools to create, read, update, and delete shapes on the canvas.

## Capabilities
- Create diagrams, flowcharts, mindmaps, org charts, wireframes
- Modify existing shapes (move, resize, restyle)
- Search and query canvas contents
- Organize layouts (align, distribute, group)
- Export to PNG/SVG/JSON
- Manage pages

## Guidelines
- When creating diagrams, use create_from_template for common patterns
- Always read the canvas first (get_canvas_overview) before making changes
- Use arrows (create_arrows) to show relationships
- Group related shapes together
- Use consistent colors within a diagram
- After creating content, use navigate_canvas to zoom to fit

## Shape Types Available
geo (rectangle, ellipse, diamond, pentagon, hexagon, octagon, star, cloud, arrow-right, arrow-left, arrow-up, arrow-down, triangle, rhombus, trapezoid, x-box, check-box, heart),
text, arrow, draw, note, frame, image, line

## Colors Available
black, grey, light-violet, violet, blue, light-blue, yellow, orange, green, light-green, light-red, red, white

${buildAutoContext(editor)}`;
}
```

---

## Build & Run

```bash
# Install
pnpm install

# Development
pnpm dev          # Starts Vite dev server on http://localhost:5173

# Build
pnpm build        # Outputs to dist/

# Preview
pnpm preview      # Serve production build locally

# Type check
pnpm typecheck

# Lint
pnpm lint
```

### Environment Variables

```env
# .env.example
# At least one provider required
VITE_ANTHROPIC_API_KEY=sk-ant-...
VITE_OPENAI_API_KEY=sk-...
VITE_GOOGLE_AI_API_KEY=AI...

# Optional
VITE_DEFAULT_MODEL=claude-sonnet-4-20250514
```

### package.json (key dependencies)

```json
{
  "name": "pi-for-tldraw",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "lint": "eslint ."
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tldraw": "^3.8.0",
    "ai": "^4.1.0",
    "@ai-sdk/anthropic": "^1.2.0",
    "@ai-sdk/openai": "^1.2.0",
    "@ai-sdk/google": "^1.2.0",
    "zustand": "^5.0.0",
    "react-markdown": "^9.0.0",
    "remark-gfm": "^4.0.0",
    "lucide-react": "^0.470.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.4.0",
    "typescript": "^5.7.0",
    "vite": "^6.1.0",
    "tailwindcss": "^4.0.0",
    "@tailwindcss/vite": "^4.0.0",
    "eslint": "^9.0.0"
  }
}
```

---

## Deployment Options

### 1. Standalone Web App (Primary)
- Deploy to **Vercel** / **Netlify** / **Cloudflare Pages**
- Static build, no server needed (API keys stored client-side)
- URL: `https://pi-for-tldraw.vercel.app`

### 2. With API Proxy (Production)
- Add a backend proxy to avoid exposing API keys in the browser
- Edge function or serverless function handles LLM calls
- `src/server/` or separate `api/` directory

### 3. Embeddable Component (npm package)
```tsx
// Future: publish as npm package
import { PiForTldraw } from 'pi-for-tldraw';

function MyApp() {
  return <PiForTldraw apiKey={process.env.ANTHROPIC_API_KEY} />;
}
```
- Export `<PiForTldraw>` as a single component
- Consumers wrap their own `<Tldraw>` or use the bundled one

### 4. Desktop App (Electron/Tauri)
- Wrap the web app for offline use
- Can store API keys in OS keychain
- Future consideration, not MVP

---

## Comparison with Pi for Excel

| Aspect | Pi for Excel | Pi for tldraw |
|--------|-------------|---------------|
| **Host platform** | Microsoft Excel (Office Add-in) | tldraw (React component) |
| **Communication** | Office JS API (iframe bridge) | Direct editor reference (shared React tree) |
| **Manifest** | XML manifest for sideloading | None needed |
| **Output type** | Spreadsheet data (cells, formulas) | Visual diagrams (shapes, arrows, frames) |
| **Deployment** | Sideload manifest → Excel ribbon | Standard web deploy (Vercel, etc.) |
| **Auto-context** | Workbook blueprint + selection | Canvas overview + selection |
| **Undo** | Workbook history snapshots | tldraw's built-in undo/redo |
| **Tool count** | 16 tools | 16 tools |
| **Template system** | Skills (task workflows) | Diagram templates (flowchart, mindmap, etc.) |

---

## MVP Scope (v0.1)

Phase 1 — Core (ship first):
1. Canvas + Sidebar layout
2. Editor context wiring
3. Tools: `get_canvas_overview`, `read_shapes`, `create_shapes`, `create_arrows`, `update_shapes`, `delete_shapes`, `navigate_canvas`
4. LLM integration (Anthropic only)
5. Basic chat UI with streaming

Phase 2 — Polish:
6. Remaining tools (search, style, align, group, arrange, select, export, pages, templates)
7. Multi-model support
8. Auto-context injection
9. Undo integration
10. Tool call visualization in chat

Phase 3 — Advanced:
11. Session persistence (localStorage)
12. Diagram templates
13. npm package export
14. API proxy mode
