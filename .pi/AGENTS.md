# AGENTS.md — Coding Conventions

## Stack

| Layer | Tool | Notes |
|-------|------|-------|
| **Frontend** | Vite + React 19 + TypeScript | `npm run dev` / `npx vite build` |
| **Server** | Bun | `bun run src/server/index.ts` |
| **Canvas** | tldraw v3.15.6 | ⚠️ v4.x has breaking API changes — do NOT upgrade without migration |
| **AI Agent** | Pi SDK (`@mariozechner/pi-coding-agent`) | Handles LLM orchestration |
| **Schema** | TypeBox (`@sinclair/typebox`) | JSON Schema for tool parameters |

## Project Structure

```
src/
├── components/        # React UI (Canvas, Sidebar, ToolCallDisplay)
├── agent/             # Agent cursor (presence on canvas)
├── tools/             # Canvas tool implementations (browser-side)
│   ├── types.ts       # ToolDefinition, ToolResult interfaces
│   ├── registry.ts    # Tool registry — imports & wires all tools
│   └── *.ts           # One file per tool
└── server/            # Bun WebSocket server (bridges browser ↔ Pi SDK)
    ├── index.ts       # Server entry point
    ├── tool-adapter.ts    # Converts tool schemas → Pi SDK format
    ├── tool-manifest.ts   # Static JSON schemas (no tldraw dependency)
    └── ws-protocol.ts     # Shared WS message types
```

## Adding a New Tool

1. Create `src/tools/my-tool.ts` following the existing pattern:
   ```typescript
   import type { Editor } from 'tldraw'
   import type { ToolDefinition, ToolResult } from './types'

   export function createMyTool(): ToolDefinition {
     return {
       name: 'my_tool',
       description: 'What the tool does',
       parameters: { type: 'object', properties: { /* ... */ }, required: [] },
       execute: (editor: Editor, params: Record<string, unknown>): ToolResult => {
         // Use editor API here
         return { success: true, data: { /* result */ } }
       },
     }
   }
   ```
2. Register it in `src/tools/registry.ts` — import and call `this.register(createMyTool())`
3. Add the JSON schema to `src/server/tool-manifest.ts` (server needs schemas without tldraw dependency)

## Text Format for Shapes

- **geo / text / note shapes**: Use tldraw's `richText` format (ProseMirror document structure)
- **arrow labels**: Plain text string (not richText)
- When setting text via tools, the tool implementation handles conversion

## Dev Commands

```bash
bun install                  # Install dependencies
npm run dev                  # Vite dev server (frontend)
bun run src/server/index.ts  # Start Bun WebSocket server
npm run dev:full             # Both concurrently

npx tsc --noEmit             # Type check (frontend — excludes src/server/)
npx tsc -p tsconfig.server.json --noEmit  # Type check server
npx vite build               # Production build
```

## Environment

- `WS_PORT` — WebSocket server port (default: 3001)
- `PI_MODEL` — Model identifier for Pi SDK (e.g. `openai-codex/gpt-5.3-codex:spark`)
- API keys are managed by Pi SDK's `AuthStorage` — no `.env` files needed for credentials

## TypeScript Config

- `tsconfig.json` — Frontend (excludes `src/server/`)
- `tsconfig.server.json` — Server (includes only `src/server/`, uses `bun-types`)
- Both use `moduleResolution: "bundler"`, `strict: true`, `noEmit: true`

## Important Notes

- The frontend and server are separate TypeScript compilation targets (different `lib`, `types`)
- Tool implementations run in the **browser** (they receive the tldraw `Editor` instance)
- Tool schemas in `tool-manifest.ts` run on the **server** (no DOM/tldraw dependency)
- The WebSocket protocol bridges the two — see `ws-protocol.ts` for message types
