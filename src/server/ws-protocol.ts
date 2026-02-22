// Shared WebSocket message types between browser and server

// Messages from browser → server
export type ClientMessage =
  | { type: 'message'; text: string }
  | { type: 'tool_result'; callId: string; result: { success: boolean; data?: unknown; error?: string } }
  | { type: 'canvas_context'; context: string }

// Messages from server → browser
export type ServerMessage =
  | { type: 'text'; content: string; done: boolean }
  | { type: 'tool_call'; callId: string; name: string; params: Record<string, unknown> }
  | { type: 'turn_start' }
  | { type: 'turn_end' }
  | { type: 'error'; message: string }
  | { type: 'ready' }
