import { useState, useRef, useEffect, useCallback } from 'react'
import type { Editor } from 'tldraw'
import { toolRegistry } from '../tools/registry'
import { ToolCallDisplay } from './ToolCallDisplay'
import { AgentCursor, FAIRY_IDENTITIES, DEFAULT_IDENTITY } from '../agent/cursor'
import type { ChatMessage, ToolCallEntry } from '../tools/types'
import type { ClientMessage, ServerMessage, FairyName } from '../server/ws-protocol'

/** Fairy display config for UI elements */
const FAIRY_DISPLAY: Record<FairyName, { emoji: string; name: string; color: string }> = {
  wire: { emoji: '🔷', name: 'Wire', color: '#3B82F6' },
  spark: { emoji: '✨', name: 'Spark', color: '#F97316' },
  pixel: { emoji: '🔍', name: 'Pixel', color: '#22C55E' },
}

interface SidebarProps {
  editor: Editor | null
}

let nextId = 0
function genId() {
  return `msg-${++nextId}-${Date.now()}`
}

/** Build a canvas context string to send before each prompt */
function buildCanvasContext(editor: Editor): string {
  try {
    const page = editor.getCurrentPage()
    const shapes = editor.getCurrentPageShapes()
    const selected = editor.getSelectedShapes()
    const zoom = editor.getZoomLevel()

    const typeCounts: Record<string, number> = {}
    for (const s of shapes) {
      typeCounts[s.type] = (typeCounts[s.type] || 0) + 1
    }
    const typeStr = Object.entries(typeCounts)
      .map(([t, c]) => `${t}: ${c}`)
      .join(', ')

    let ctx = `Page: "${page.name}" | ${shapes.length} shapes | Zoom: ${(zoom * 100).toFixed(0)}%`
    if (typeStr) ctx += `\nShape types: ${typeStr}`
    if (selected.length > 0) {
      ctx += `\nSelected: ${selected.map((s) => `${s.type}(${s.id})`).join(', ')}`
    }
    return ctx
  } catch {
    return ''
  }
}

/** Extract a target position from tool call params for cursor animation */
function extractToolPosition(
  toolName: string,
  params: Record<string, unknown>,
): { x: number; y: number } | null {
  // Direct x/y params (create_shape, etc.)
  if (typeof params.x === 'number' && typeof params.y === 'number') {
    return { x: params.x, y: params.y }
  }

  // create_shapes: use position of first shape
  if (toolName === 'create_shapes' && Array.isArray(params.shapes)) {
    const first = params.shapes[0] as Record<string, unknown> | undefined
    if (first && typeof first.x === 'number' && typeof first.y === 'number') {
      return { x: first.x, y: first.y }
    }
  }

  // generate_storyboard_images: use position of first requested panel
  if (toolName === 'generate_storyboard_images' && Array.isArray(params.panels)) {
    const first = params.panels[0] as Record<string, unknown> | undefined
    if (first && typeof first.x === 'number' && typeof first.y === 'number') {
      return { x: first.x, y: first.y }
    }
  }

  if (
    toolName === 'generate_storyboard_images' &&
    typeof params.prompt === 'string' &&
    typeof params.x === 'number' &&
    typeof params.y === 'number'
  ) {
    return { x: params.x, y: params.y }
  }

  // draw_freehand: use first waypoint
  if (toolName === 'draw_freehand' && Array.isArray(params.points)) {
    const first = params.points[0] as { x: number; y: number } | undefined
    if (first) return { x: first.x, y: first.y }
  }

  return null
}

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 16000
const CONNECTED_MESSAGE = 'Connected to Pi server. Ask me anything about the canvas!'

export function Sidebar({ editor }: SidebarProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: genId(),
      role: 'system',
      content: 'Pi for tldraw — AI assistant for the infinite canvas. Connecting to server...',
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [connected, setConnected] = useState(false)
  const [activeFairy, setActiveFairy] = useState<FairyName | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectAttempt = useRef(0)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Streaming assistant text accumulator
  const streamingTextRef = useRef('')
  const streamingMsgIdRef = useRef<string | null>(null)

  // Agent cursor for fairy-like presence
  const cursorRef = useRef<AgentCursor | null>(null)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Keep editor reference in sync with tool registry + a ref for stable access
  const editorRef = useRef<Editor | null>(null)
  useEffect(() => {
    editorRef.current = editor
    if (editor) {
      toolRegistry.setEditor(editor)
      // Create (or recreate) agent cursor when editor changes
      cursorRef.current?.dispose()
      cursorRef.current = new AgentCursor(editor)
    }
    return () => {
      cursorRef.current?.dispose()
      cursorRef.current = null
    }
  }, [editor])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── WebSocket connection ───────────────────────────────────

  const sendWs = useCallback((msg: ClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg))
    }
  }, [])

  const handleServerMessage = useCallback(
    async (msg: ServerMessage) => {
      switch (msg.type) {
        case 'ready':
          setConnected(true)
          reconnectAttempt.current = 0
          setMessages((prev) => {
            // Replace the "connecting" system message
            const filtered = prev.filter(
              (m) =>
                !(
                  m.role === 'system' &&
                  (m.content.includes('Connecting') || m.content === CONNECTED_MESSAGE)
                ),
            )
            return [
              ...filtered,
              {
                id: genId(),
                role: 'system',
                content: CONNECTED_MESSAGE,
              },
            ]
          })
          break

        case 'turn_start':
          setLoading(true)
          // Reset streaming accumulator
          streamingTextRef.current = ''
          streamingMsgIdRef.current = null
          // Show agent cursor with thinking indicator
          if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current)
            hideTimerRef.current = null
          }
          cursorRef.current?.show()
          cursorRef.current?.setMessage('Thinking...')
          break

        case 'fairy_start': {
          const fairy = msg.fairy
          const display = FAIRY_DISPLAY[fairy]
          setActiveFairy(fairy)

          // Reset streaming for this fairy phase
          streamingTextRef.current = ''
          streamingMsgIdRef.current = null

          // Swap cursor identity to the fairy
          if (cursorRef.current) {
            const identity = FAIRY_IDENTITIES[fairy]
            // Brief hide for visual transition
            cursorRef.current.hide()
            cursorRef.current.setIdentity(identity.name, identity.color)
            cursorRef.current.show()
            cursorRef.current.setMessage(msg.task)
          }

          // Add fairy phase divider to chat
          setMessages((prev) => [
            ...prev,
            {
              id: genId(),
              role: 'system',
              content: `${display.emoji} ${display.name} — ${msg.task}`,
              fairy,
            },
          ])
          break
        }

        case 'fairy_end': {
          const fairy = msg.fairy
          const display = FAIRY_DISPLAY[fairy]
          setActiveFairy(null)

          // Clear streaming state between fairy phases
          streamingTextRef.current = ''
          streamingMsgIdRef.current = null

          // Brief cursor transition
          cursorRef.current?.setMessage('')
          break
        }

        case 'text': {
          if (msg.content) {
            streamingTextRef.current += msg.content

            if (!streamingMsgIdRef.current) {
              // First text chunk — create the message
              const msgId = genId()
              streamingMsgIdRef.current = msgId
              setMessages((prev) => [
                ...prev,
                {
                  id: msgId,
                  role: 'assistant',
                  content: streamingTextRef.current,
                  fairy: msg.fairy,
                },
              ])
            } else {
              // Update existing streaming message
              const msgId = streamingMsgIdRef.current
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === msgId ? { ...m, content: streamingTextRef.current } : m,
                ),
              )
            }
          }

          if (msg.done) {
            // If we never got any text, don't create an empty message
            streamingMsgIdRef.current = null
          }
          break
        }

        case 'tool_call': {
          if (!editorRef.current) {
            sendWs({
              type: 'tool_result',
              callId: msg.callId,
              result: { success: false, error: 'Editor not available — canvas not mounted yet' },
            })
            break
          }

          // Show tool call in chat with fairy attribution
          const toolCall: ToolCallEntry = {
            id: msg.callId,
            name: msg.name,
            params: msg.params,
          }

          const toolMsgId = genId()
          setMessages((prev) => [
            ...prev,
            {
              id: toolMsgId,
              role: 'system',
              content: '',
              toolCalls: [toolCall],
              fairy: msg.fairy,
            },
          ])

          // Animate cursor to the tool's target position before executing
          if (cursorRef.current) {
            cursorRef.current.setMessage('Working...')
            const pos = extractToolPosition(msg.name, msg.params)
            if (pos) {
              await cursorRef.current.moveTo(pos, 300)
            }
          }

          // Execute against local tldraw editor
          const result = await toolRegistry.executeTool(msg.name, msg.params)

          // Update the tool call display with result
          const updatedCall = {
            ...toolCall,
            result: result.data ?? result.error,
            error: !result.success,
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === toolMsgId ? { ...m, toolCalls: [updatedCall] } : m,
            ),
          )

          // Send result back to server
          sendWs({
            type: 'tool_result',
            callId: msg.callId,
            result: {
              success: result.success,
              data: result.data,
              error: result.error,
            },
          })
          break
        }

        case 'turn_end':
          setLoading(false)
          setActiveFairy(null)

          // Reset cursor to default identity
          if (cursorRef.current) {
            cursorRef.current.setIdentity(DEFAULT_IDENTITY.name, DEFAULT_IDENTITY.color)
          }

          // Hide cursor after a brief delay so the user sees it complete
          cursorRef.current?.setMessage('')
          hideTimerRef.current = setTimeout(() => {
            cursorRef.current?.hide()
            hideTimerRef.current = null
          }, 500)
          break

        case 'error':
          setLoading(false)
          setActiveFairy(null)
          setMessages((prev) => [
            ...prev,
            { id: genId(), role: 'system', content: `Error: ${msg.message}` },
          ])
          break
      }
    },
    [sendWs],
  )

  // Store handleServerMessage in a ref so the WS connect function doesn't need to be recreated
  const handleServerMessageRef = useRef(handleServerMessage)
  useEffect(() => {
    handleServerMessageRef.current = handleServerMessage
  }, [handleServerMessage])

  useEffect(() => {
    let disposed = false

    function connect() {
      if (disposed) return
      if (wsRef.current?.readyState === WebSocket.OPEN) return

      try {
        const ws = new WebSocket(WS_URL)

        ws.onopen = () => {
          if (disposed) { ws.close(); return }
          wsRef.current = ws
        }

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as ServerMessage
            handleServerMessageRef.current(msg)
          } catch (err) {
            console.error('[Sidebar] Failed to parse server message:', err)
          }
        }

        ws.onclose = () => {
          if (disposed) return
          wsRef.current = null
          setConnected(false)
          setLoading(false)

          // Exponential backoff reconnect
          const delay = Math.min(
            RECONNECT_BASE_MS * Math.pow(2, reconnectAttempt.current),
            RECONNECT_MAX_MS,
          )
          reconnectAttempt.current++
          reconnectTimer.current = setTimeout(connect, delay)
        }

        ws.onerror = () => {
          // onclose will fire after this
        }
      } catch {
        // Will retry via reconnect logic
      }
    }

    connect()

    return () => {
      disposed = true
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
      if (wsRef.current) {
        wsRef.current.onclose = null // prevent reconnect on intentional close
        wsRef.current.close()
      }
    }
  }, []) // Empty deps — connect once on mount, never re-run

  // ── Submit handler ─────────────────────────────────────────

  const handleSubmit = useCallback(() => {
    const text = input.trim()
    if (!text || loading || !connected) return

    setInput('')
    setMessages((prev) => [...prev, { id: genId(), role: 'user', content: text }])

    // Show cursor immediately with thinking indicator
    cursorRef.current?.show()
    cursorRef.current?.setMessage('Thinking...')

    // Send canvas context first, then the message
    if (editor) {
      const ctx = buildCanvasContext(editor)
      if (ctx) {
        sendWs({ type: 'canvas_context', context: ctx })
      }
    }

    sendWs({ type: 'message', text })
  }, [input, loading, connected, editor, sendWs])

  // ── Fairy phase indicator bar ──────────────────────────────

  const fairyBar = activeFairy ? (
    <div
      style={{
        padding: '6px 12px',
        background: `${FAIRY_DISPLAY[activeFairy].color}18`,
        borderBottom: `2px solid ${FAIRY_DISPLAY[activeFairy].color}`,
        fontSize: '0.8em',
        fontWeight: 600,
        color: FAIRY_DISPLAY[activeFairy].color,
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      <span>{FAIRY_DISPLAY[activeFairy].emoji}</span>
      <span>{FAIRY_DISPLAY[activeFairy].name}</span>
      <span style={{ opacity: 0.7, fontWeight: 400 }}>is working...</span>
    </div>
  ) : null

  return (
    <>
      <div className="sidebar-header">
        <span className="logo">π</span>
        Pi for tldraw
        <span
          style={{
            marginLeft: 'auto',
            fontSize: '0.7em',
            opacity: 0.7,
            color: connected ? '#4ade80' : '#f87171',
          }}
        >
          {connected ? '● Connected' : '○ Disconnected'}
        </span>
      </div>

      {fairyBar}

      <div className="messages-area">
        {messages.map((msg) => {
          // Fairy phase divider styling
          const isFairyDivider = msg.role === 'system' && msg.fairy
          const fairyDisplay = msg.fairy && msg.fairy in FAIRY_DISPLAY
            ? FAIRY_DISPLAY[msg.fairy as FairyName]
            : null

          return (
            <div key={msg.id}>
              {msg.toolCalls?.map((tc) => (
                <ToolCallDisplay key={tc.id} toolCall={tc} />
              ))}
              {msg.content && (
                <div
                  className={`message ${msg.role}`}
                  style={
                    isFairyDivider && fairyDisplay
                      ? {
                          borderLeft: `3px solid ${fairyDisplay.color}`,
                          background: `${fairyDisplay.color}10`,
                          color: fairyDisplay.color,
                          fontWeight: 600,
                          fontSize: '0.85em',
                          padding: '6px 10px',
                        }
                      : msg.fairy && msg.role === 'assistant' && fairyDisplay
                        ? {
                            borderLeft: `2px solid ${fairyDisplay.color}40`,
                          }
                        : undefined
                  }
                >
                  {msg.content}
                </div>
              )}
            </div>
          )
        })}
        {loading && !activeFairy && (
          <div className="message system">
            Thinking<span className="loading-dots"></span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="input-area">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          placeholder={
            connected
              ? editor
                ? 'Ask me anything...'
                : 'Waiting for canvas...'
              : 'Connecting to server...'
          }
          disabled={loading || !editor || !connected}
        />
        <button
          onClick={handleSubmit}
          disabled={loading || !editor || !connected || !input.trim()}
        >
          Send
        </button>
      </div>
    </>
  )
}
