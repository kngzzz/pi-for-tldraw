# Pi for tldraw

An AI agent that controls a [tldraw](https://tldraw.com) infinite canvas through natural language. Describe what you want — diagrams, greeting cards, flowcharts, concept maps — and watch it draw, connect, and arrange shapes in real time.

Built with [Pi SDK](https://github.com/badlogic/pi-mono) by [@badlogicgames](https://x.com/badlogicgames). Inspired by [tldraw Fairies](https://x.com/tldraw/status/2002113715043467509) 🧚

![Pi for tldraw demo — Lunar New Year greeting card](docs/demo.gif)

## Features

- **20 tools** — create shapes, draw freehand, connect with arrows, align, distribute, group, validate layout, and more
- **Animated cursor** — a purple "Pi" cursor moves to positions before creating shapes, like watching someone draw
- **Freehand drawing** — smooth interpolated strokes for organic illustrations and annotations
- **Visual feedback** — capture canvas screenshots for the AI to verify its own work
- **Smart layout** — programmatic overlap detection, alignment drift checks, and text overflow validation
- **Any model** — configure Claude, GPT, or any model supported by Pi SDK at startup

## Quick Start

```bash
# Install dependencies
bun install

# Start the server (pick your model)
bun run src/server/index.ts "claude-sonnet-4-20250514"

# In another terminal, start the frontend
npx vite --host 0.0.0.0

# Open http://localhost:5173
```

Or use the combined dev script:
```bash
bun run dev:full
```

### Requirements

- [Bun](https://bun.sh) (server runtime)
- Node.js 20+ (Vite frontend)
- A Pi SDK API key ([setup guide](https://github.com/badlogic/pi-mono#setup))

## Architecture

```
Browser (tldraw + React)              Bun Server (Pi SDK)
┌──────────────────────┐              ┌──────────────────────┐
│                      │              │                      │
│  Canvas.tsx          │    WebSocket │  Pi AgentSession     │
│  (tldraw editor)     │◄────────────►│  (LLM + tools)       │
│                      │   /ws        │                      │
│  Sidebar.tsx         │              │  tool-manifest.ts    │
│  (chat UI + tools)   │              │  (20 tool schemas)   │
│                      │              │                      │
│  AgentCursor         │              │  tool-adapter.ts     │
│  (animated presence) │              │  (WS ↔ Pi bridge)    │
│                      │              │                      │
└──────────────────────┘              └──────────────────────┘

Flow:
1. User types message in Sidebar
2. Sidebar sends message via WebSocket to server
3. Server forwards to Pi SDK AgentSession
4. LLM decides which tools to call
5. Server proxies tool_call back to browser via WS
6. Browser executes tool against tldraw Editor API
7. Browser sends tool_result back to server
8. Repeat until LLM is done → turn_end
```

## Tools (20)

| Tool | Description |
|------|-------------|
| `get_canvas_overview` | Summary of all shapes on current page |
| `get_shapes` | Query shapes by type, text, or area |
| `get_selection` | Get currently selected shapes |
| `create_shape` | Create a single shape (geo, text, note, frame) |
| `create_shapes` | Batch create multiple shapes at once |
| `create_connection` | Arrow with optional label between two shapes |
| `update_shapes` | Modify position, size, color, text of existing shapes |
| `delete_shapes` | Delete shapes by ID |
| `select_shapes` | Select shapes by ID |
| `group_shapes` | Group shapes together |
| `ungroup_shapes` | Ungroup a group |
| `align_shapes` | Align shapes (left, center, right, top, middle, bottom) |
| `distribute_shapes` | Distribute shapes evenly (horizontal or vertical) |
| `draw_freehand` | Draw smooth freehand strokes from waypoints |
| `capture_screenshot` | Capture canvas as JPEG for visual verification |
| `validate_layout` | Check for overlaps, alignment drift, text overflow |
| `export_canvas` | Export canvas as SVG or PNG |
| `zoom_to_content` | Fit all shapes in viewport |
| `undo` | Undo last action |
| `redo` | Redo last undone action |

## Example Prompts

```
"Draw the architecture of a real-time chat app with React frontend,
 WebSocket server, Redis, and PostgreSQL. Color-code by layer."

"Create a kanban board with To Do, In Progress, and Done columns.
 Add realistic startup tasks as sticky notes."

"Create a happy lunar new year greetings card with fireworks,
 a city skyline, and lion dance dancers."

"Map out the solar system with freehand orbital paths."
```

## Configuration

### Model Selection

Pass any Pi SDK-supported model at server startup:

```bash
bun run src/server/index.ts "claude-opus-4-6"      # Anthropic
bun run src/server/index.ts "gpt-4o"                 # OpenAI
bun run src/server/index.ts "claude-sonnet-4-20250514"          # Fast + cheap
```

### System Prompt

The agent's behavior is defined in `.pi/SYSTEM_PROMPT.md`. It includes:
- Shape sizing formulas
- Layout recipes (grid, flowchart, tree, radial, swimlane)
- Color semantics
- Arrow label rules
- Mandatory `validate_layout` calls

Edit this file to customize the agent's drawing style and conventions.

## Project Structure

```
src/
├── agent/
│   └── cursor.ts           # Animated agent cursor (fake peer presence)
├── components/
│   ├── App.tsx              # Split layout (canvas + sidebar)
│   ├── Canvas.tsx           # tldraw wrapper
│   ├── Sidebar.tsx          # Chat UI + WS client + tool execution
│   └── ToolCallDisplay.tsx  # Tool call visualization
├── server/
│   ├── index.ts             # Bun WS server + Pi SDK session
│   ├── tool-manifest.ts     # Tool schemas (TypeBox → JSON Schema)
│   ├── tool-adapter.ts      # Bridges Pi SDK tool calls ↔ browser WS
│   └── ws-protocol.ts       # WS message types
├── tools/
│   ├── registry.ts          # Tool registry + dispatch
│   ├── types.ts             # Shared types
│   ├── create-shape.ts      # Single shape creation
│   ├── create-shapes.ts     # Batch shape creation
│   ├── create-connection.ts # Arrow connections
│   ├── update-shapes.ts     # Shape modification
│   ├── draw-freehand.ts     # Freehand stroke interpolation
│   ├── validate-layout.ts   # Programmatic layout checks
│   ├── capture-screenshot.ts # Canvas screenshot capture
│   └── ...                  # 11 more tools
└── main.tsx                 # React entry point
```

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, tldraw v3.15.6
- **Server**: Bun, Pi SDK (`@mariozechner/pi-coding-agent`)
- **Protocol**: WebSocket (streaming tool calls + results)
- **No database** — stateless, canvas state lives in tldraw

## Roadmap

- [ ] Multi-agent fairies (Wire 🔷 / Spark ✨ / Pixel 🔍 — three cursors with different personalities)
- [ ] Parallel fairy execution with shared todo list
- [ ] Screenshot-driven visual context before each LLM turn
- [ ] Canvas export to shareable image/link
- [ ] Template library (architecture diagrams, flowcharts, mind maps)

## License

MIT — see [LICENSE](LICENSE)

## Credits

- [tldraw](https://tldraw.com) — the infinite canvas
- [Pi SDK](https://github.com/badlogic/pi-mono) by Mario Zechner — the agent harness
- Inspired by [tldraw Fairies](https://x.com/tldraw/status/2002113715043467509) (RIP 🧚)
