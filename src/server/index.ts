/**
 * Pi for tldraw — Backend server
 *
 * Bun WebSocket server that bridges the browser (tldraw canvas) with a
 * Pi SDK AgentSession. Tool calls are proxied to the browser over WS.
 */

import {
  createAgentSession,
  type ToolDefinition,
  type AgentSession,
  type AgentSessionEvent,
  ModelRegistry,
  AuthStorage,
  SettingsManager,
} from '@mariozechner/pi-coding-agent'
import { toolManifest } from './tool-manifest.js'
import { adaptTools, createWsSendToolCall } from './tool-adapter.js'
import type { ClientMessage, ServerMessage } from './ws-protocol.js'
import type { FairyName } from './fairy-config.js'
import { shouldUseFairies, executeFairyPipeline } from './orchestrator.js'

const PORT = parseInt(process.env.WS_PORT ?? '3001', 10)
const MODEL_PATTERN = process.env.PI_MODEL ?? Bun.argv[2] ?? '' // e.g. "openai-codex/gpt-5.3-codex:spark"

// ── State ──────────────────────────────────────────────────────

let _activeWs: any = null
let session: AgentSession | null = null
let latestCanvasContext = ''

/** Tracks the currently active fairy (null when not in fairy pipeline) */
const currentFairyRef: { current: FairyName | null } = { current: null }

// ── Tool wiring ────────────────────────────────────────────────

const sendToolCall = createWsSendToolCall(() => _activeWs)

// The resolvePending method is attached to the sendToolCall function
const resolvePending = (sendToolCall as any).resolvePending as (
  callId: string,
  result: { success: boolean; data?: unknown; error?: string },
) => void

const piTools: ToolDefinition[] = adaptTools(toolManifest, sendToolCall)

// ── Helpers ────────────────────────────────────────────────────

function send(msg: ServerMessage) {
  if (_activeWs) {
    _activeWs.send(JSON.stringify(msg))
  }
}

// ── Session setup ──────────────────────────────────────────────

async function initSession() {
  console.log('[pi-tldraw] Creating Pi agent session...')

  // Resolve model if specified
  let modelOptions: Record<string, unknown> = {}
  if (MODEL_PATTERN) {
    try {
      const authStorage = AuthStorage.create()
      const modelRegistry = new ModelRegistry(authStorage)
      await modelRegistry.loadModels()
      const all = modelRegistry.getAvailable()
      // Match by id containing the pattern, or provider/id exact match
      const match = all.find((m: any) => {
        const full = `${m.provider}/${m.id}`
        return full === MODEL_PATTERN || m.id === MODEL_PATTERN || full.includes(MODEL_PATTERN)
      })
      if (match) {
        modelOptions = { model: match }
        console.log(`[pi-tldraw] Using model: ${match.provider}/${match.id}`)
      } else {
        console.warn(`[pi-tldraw] No model matching "${MODEL_PATTERN}", available codex models:`)
        all.filter((m: any) => (m.provider || '').includes('codex')).forEach((m: any) =>
          console.warn(`  - ${m.provider}/${m.id}`)
        )
      }
    } catch (e) {
      console.warn(`[pi-tldraw] Could not resolve model "${MODEL_PATTERN}", using default`)
    }
  }

  // Use in-memory settings with no packages to prevent extensions (mitsupi etc.) from loading
  const settingsManager = SettingsManager.inMemory()

  const result = await createAgentSession({
    tools: [], // No built-in tools (read, bash, etc.) — we only use canvas tools
    customTools: piTools,
    cwd: process.cwd(),
    settingsManager,
    ...modelOptions,
  } as any)

  session = result.session

  // Subscribe to session events and relay to browser
  session.subscribe((event: AgentSessionEvent) => {
    // Get current fairy for tagging (null when not in fairy pipeline)
    const fairy = currentFairyRef.current ?? undefined

    switch (event.type) {
      case 'turn_start':
        send({ type: 'turn_start' })
        break

      case 'message_update': {
        // Stream text deltas to the browser
        const assistantEvent = (event as any).assistantMessageEvent
        if (assistantEvent?.type === 'text_delta') {
          send({ type: 'text', content: assistantEvent.delta, done: false, fairy })
        }
        break
      }

      case 'message_end': {
        send({ type: 'text', content: '', done: true, fairy })
        break
      }

      case 'turn_end':
        // Only send turn_end if NOT in fairy pipeline (orchestrator manages the flow)
        if (!currentFairyRef.current) {
          send({ type: 'turn_end' })
        }
        break

      default:
        break
    }
  })

  console.log('[pi-tldraw] Session ready')
  if (result.modelFallbackMessage) {
    console.log(`[pi-tldraw] Model note: ${result.modelFallbackMessage}`)
  }
}

// ── WebSocket server ───────────────────────────────────────────

const server = Bun.serve({
  port: PORT,
  fetch(req: Request, server: any) {
    const url = new URL(req.url)
    if (url.pathname === '/ws') {
      const upgraded = server.upgrade(req)
      if (!upgraded) {
        return new Response('WebSocket upgrade failed', { status: 400 })
      }
      return undefined
    }
    return new Response('Pi for tldraw server. Connect via WebSocket at /ws', {
      status: 200,
    })
  },
  websocket: {
    open(ws: any) {
      if (_activeWs) {
        console.log('[pi-tldraw] Replacing existing WS connection')
        try { _activeWs.close(1000, 'Replaced by new connection') } catch {}
      }
      _activeWs = ws
      console.log('[pi-tldraw] Browser connected')
      send({ type: 'ready' })
    },

    async message(ws: any, raw: string | Buffer) {
      try {
        const msg = JSON.parse(String(raw)) as ClientMessage

        switch (msg.type) {
          case 'canvas_context':
            latestCanvasContext = msg.context
            break

          case 'tool_result':
            resolvePending(msg.callId, msg.result)
            break

          case 'message': {
            if (!session) {
              send({ type: 'error', message: 'Session not initialized' })
              return
            }

            try {
              if (shouldUseFairies(msg.text)) {
                // Multi-fairy pipeline
                console.log('[pi-tldraw] 🧚 Using fairy pipeline for:', msg.text.substring(0, 60))
                send({ type: 'turn_start' })

                await executeFairyPipeline(
                  session,
                  msg.text,
                  latestCanvasContext,
                  send,
                  currentFairyRef,
                )

                send({ type: 'turn_end' })
              } else {
                // Single-agent mode (original behavior)
                let prompt = msg.text
                if (latestCanvasContext) {
                  prompt = `[Canvas Context]\n${latestCanvasContext}\n\n[User Message]\n${msg.text}`
                }
                await session.prompt(prompt)
              }
            } catch (err) {
              const errMsg = err instanceof Error ? err.message : String(err)
              console.error('[pi-tldraw] Prompt error:', errMsg)
              send({ type: 'error', message: errMsg })

              // Clear fairy ref on error
              currentFairyRef.current = null

              // If the session is in a bad state, try to recreate it
              if (errMsg.includes('session') || errMsg.includes('closed') || errMsg.includes('aborted')) {
                console.log('[pi-tldraw] Attempting session recovery...')
                try {
                  await initSession()
                  send({ type: 'error', message: 'Session recovered. Please try again.' })
                } catch (recoveryErr) {
                  console.error('[pi-tldraw] Session recovery failed:', recoveryErr)
                }
              }
            }
            break
          }

          default:
            console.warn('[pi-tldraw] Unknown message type:', (msg as any).type)
        }
      } catch (err) {
        console.error('[pi-tldraw] Failed to parse message:', err)
      }
    },

    close(ws: any) {
      if (_activeWs === ws) {
        _activeWs = null
        console.log('[pi-tldraw] Browser disconnected')
      }
    },
  },
})

// ── Startup ────────────────────────────────────────────────────

console.log(`[pi-tldraw] WebSocket server listening on ws://localhost:${PORT}/ws`)

initSession().catch((err) => {
  console.error('[pi-tldraw] Failed to initialize session:', err)
  console.error(
    '[pi-tldraw] The server will stay running — session init will be retried on first message.',
  )
})
