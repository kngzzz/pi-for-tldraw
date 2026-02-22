// Shared WebSocket message types between browser and server

import type { FairyName } from './fairy-config.js'

// Re-export FairyName for client-side use
export type { FairyName }

// Messages from browser → server
export type ClientMessage =
  | { type: 'message'; text: string }
  | { type: 'tool_result'; callId: string; result: { success: boolean; data?: unknown; error?: string } }
  | { type: 'canvas_context'; context: string }

// Messages from server → browser
export type ServerMessage =
  | { type: 'text'; content: string; done: boolean; fairy?: FairyName }
  | { type: 'tool_call'; callId: string; name: string; params: Record<string, unknown>; fairy?: FairyName }
  | { type: 'turn_start' }
  | { type: 'turn_end' }
  | { type: 'error'; message: string }
  | { type: 'ready' }
  | { type: 'fairy_start'; fairy: FairyName; task: string }
  | { type: 'fairy_end'; fairy: FairyName }
